# Importer et exporter des lorebooks

Importe des lorebooks pour ajouter des faits sur ton univers depuis des fichiers, et exporte-les pour les partager ou les sauvegarder. Ce guide couvre un fichier à la fois, plusieurs fichiers d'un coup et les quatre formats d'export. Un lorebook est un ensemble de notes déclenchées par des mots-clés, que Marinara ajoute au prompt (le texte que Marinara envoie à l'IA) quand un mot correspondant apparaît. D'autres outils appellent cette fonctionnalité World Info.

## Ce que tu peux importer

Marinara détecte le type de fichier à ta place, et tu n'as besoin ni de compte ni de clé API.

| Fichier | Description |
| --- | --- |
| `.json` | Un lorebook exporté depuis Marinara, qui conserve tous les champs et dossiers, ou un fichier World Info d'un autre outil, comme SillyTavern World Info ou le format "character-book" des fiches de personnage V2. Marinara fait correspondre les champs aux siens. |
| `.md` ou `.csv` | Un fichier Markdown ou CSV au format exporté par Marinara. Chaque fichier devient un nouveau lorebook portant son nom. Voir [Importer des entrées depuis Markdown ou CSV](#import-entries-from-markdown-or-csv) pour le format. |
| `.zip` | Plusieurs des fichiers ci-dessus dans un zip, par exemple un export groupé. Marinara le décompresse et importe chaque fichier. |

## Importer un lorebook

1. Ouvre le panneau **Lorebooks**.
2. Clique sur l'icône de flèche de téléchargement dans la rangée du haut, celle du milieu parmi les trois icônes. Son infobulle indique **Import** (importer). L'icône plus est **New** (nouveau) et l'icône coche est **Select** (sélectionner).
3. Dans la fenêtre **Importer un lorebook**, touche ou clique sur la zone **Dépose un ou plusieurs fichiers de lorebook ici ou clique pour parcourir**, puis choisis tes fichiers. Sur ordinateur, tu peux aussi déposer les fichiers sur la zone. Tu peux en choisir plusieurs à la fois et mélanger les types de fichiers.
4. Attends que la fenêtre se ferme toute seule. Un message donne le nom du lorebook, ou le nombre de lorebooks importés. Les nouveaux lorebooks se trouvent dans le panneau **Lorebooks**.
5. Si la fenêtre reste ouverte, lis la note à côté de chaque fichier, puis clique sur **Close** (fermer). Cela arrive quand un fichier a échoué (une marque rouge avec une erreur) ou quand Marinara a déplacé des entrées à un autre endroit du prompt, comme celles que SillyTavern place à côté des notes de l'auteur.

Marinara conserve la date propre au fichier comme date de création.

Si ça n'a pas marché : lis l'erreur à côté du fichier. Un fichier qui n'est pas un lorebook, ou qui est endommagé, échoue seul, et les autres fichiers sont quand même importés.

<a id="download-a-lorebook-from-chub"></a>

## Télécharger un lorebook depuis Chub

Tu peux importer des lorebooks partagés sur [Chub](https://chub.ai/lorebooks) sans enregistrer de fichier au préalable. Quand l'application mobile fait tourner Marinara sur le téléphone lui-même, **Download** est grisé et tu importes un fichier de lorebook à la place.

1. Ouvre le panneau **Lorebooks**.
2. Clique sur **Download** (télécharger) en haut. Le Card Browser s'ouvre avec le titre **Browse lorebooks online** (parcourir les lorebooks en ligne).
3. Recherche, trie ou filtre par tags, puis clique sur un lorebook. Sa page affiche la description et les 30 premières entrées. Clique sur une entrée pour la lire.
4. Dans **Imported tags** (tags importés), choisis **All tags** (tous les tags), **No tags** (aucun tag) ou **Existing only** (seulement les tags que tes lorebooks utilisent déjà).
5. Clique sur **Import** (importer). Le lorebook, toutes ses entrées, son image et les tags choisis apparaissent dans le panneau **Lorebooks**.

Chub ne peut pas filtrer les lorebooks pour adultes, donc ils restent toujours visibles. Si les tags d'un lorebook mentionnent NSFW, il affiche un badge **NSFW** et son image reste floutée tant que la case **NSFW** est décochée. Coche-la pour voir ces images. Les lorebooks sans ce tag restent nets, quel que soit leur contenu.

## Après l'import

Un lorebook importé fonctionne tout de suite avec les mots-clés. Si tu utilises la recherche sémantique, reconstruis ses vecteurs. Voir [Recherche sémantique pour les lorebooks](semantic-search.md).

## Exporter un lorebook

1. Dans le panneau **Lorebooks**, clique sur un lorebook pour l'ouvrir.
2. Clique sur **…** (**Plus d'actions**) dans l'en-tête de l'éditeur, puis sur **Exporter le lorebook**.
3. Dans la fenêtre **Export Lorebook**, choisis un format. Ton navigateur télécharge le fichier.

| Format | Ce que tu obtiens | À utiliser pour |
| --- | --- | --- |
| **Marinara Native** | Tous les champs des entrées et tous les dossiers. Le nom du fichier se termine par `.marinara.json`. | Transférer un lorebook vers une autre installation Marinara. |
| **Compatible JSON** | Un fichier World Info sans dossiers, dont le nom se termine par `.json`. Certains détails propres à Marinara sont abandonnés. | Les autres outils de roleplay. |
| **Markdown** | Un titre `## Name` par entrée, avec une ligne `Keys:`. | La lecture et la modification dans un éditeur de texte. |
| **CSV** | Une feuille de calcul avec les colonnes name, keys, content, folder, enabled, constant et probability. | La modification de nombreuses entrées dans un tableur. |

## Exporter plusieurs lorebooks d'un coup

1. Dans le panneau **Lorebooks**, clique sur l'icône coche (**Select**).
2. Coche chaque lorebook voulu.
3. Clique sur **Export** dans la barre du bas. La fenêtre **Exporter le lorebook** s'ouvre.
4. Choisis un format. Ton navigateur télécharge un zip avec un fichier par lorebook dans ce format, par exemple `marinara-lorebooks.zip`.

Avec un seul lorebook sélectionné, tu obtiens directement son fichier, sans zip. Pour reprendre un zip, importe-le dans la fenêtre **Importer un lorebook**. Utilise **Marinara Native** pour retrouver tous les champs et dossiers.

<a id="import-entries-from-markdown-or-csv"></a>

## Importer des entrées depuis Markdown ou CSV

Tu peux ajouter des entrées à un lorebook depuis un fichier texte Markdown ou CSV, par exemple un fichier que tu as modifié après l'export.

1. Ouvre le lorebook, clique sur **…** (**Plus d'actions**) dans l'en-tête de l'éditeur, puis sur **Importer des entrées depuis Markdown ou CSV**.
2. Dans la fenêtre **Import entries** (importer des entrées), clique sur **Choose file** (choisir un fichier), ou colle du texte dans la zone.
3. Vérifie le champ **Format**. Marinara le devine d'après le texte.
4. Lis l'aperçu. En Markdown, mets un titre `## Name` par entrée, une ligne `Keys: a, b` facultative, puis le texte. En CSV, mets une ligne d'en-tête avec name, keys et content, plus les colonnes facultatives folder, enabled, constant et probability. L'aperçu indique combien d'entrées sont prêtes et liste les erreurs et les avertissements par ligne.
5. Sous **Import into** (importer dans), choisis **This lorebook** (ce lorebook) ou **New lorebook** (nouveau lorebook). Pour un nouveau lorebook, saisis un nom sous **New lorebook name** (nom du nouveau lorebook).
6. Sous **When an entry name already exists** (quand un nom d'entrée existe déjà), choisis **Skip the imported entry** (ignorer l'entrée importée), **Import as a renamed copy** (importer comme copie renommée) ou **Overwrite the existing entry** (écraser l'entrée existante).
7. Clique sur le bouton **Import**, qui affiche le nombre d'entrées.

Une notification t'indique combien d'entrées ont été ajoutées, écrasées et ignorées.

Si ça n'a pas marché : le bouton reste désactivé quand le fichier a une erreur qui touche tout le fichier, comme des colonnes obligatoires manquantes, ou quand aucune entrée n'est valide. Corrige les lignes que l'aperçu liste.

## Importer un dossier SillyTavern complet

Pour importer depuis un dossier SillyTavern complet, avec les personnages, les chats et les presets, voir [Importer depuis SillyTavern](../data/importing-from-sillytavern.md).

## Guides associés

- [Vue d'ensemble des lorebooks](overview.md)
- [Lier des lorebooks à des personnages et à des personas](linking-to-characters.md)
- [Recherche sémantique pour les lorebooks](semantic-search.md)
- [Importer depuis SillyTavern](../data/importing-from-sillytavern.md)
