# Importer et exporter des fiches de personnage

Une fiche de personnage est un fichier unique qui contient un personnage : son nom, sa description, sa personnalité, ses salutations et, souvent, un avatar. Importe des fiches pour ajouter des personnages venus d'autres applications et d'autres sites. Exporte tes propres personnages pour les sauvegarder ou les partager.

<a id="importing-a-character"></a>

## Importer un personnage

Avant de commencer : il te faut un fichier de fiche de personnage sur ton appareil. Pour trouver plutôt des fiches en ligne, voir [Card browser](bot-browser.md).

1. Clique sur **Characters** (personnages) dans la barre de navigation du haut. Si tu ne le vois pas, ouvre d'abord **More** (plus).
2. Clique sur **Import / Export** (importer / exporter) dans la barre d'outils, puis sur **Import** (importer). La fenêtre **Import character** (importer un personnage) s'ouvre.
3. Règle les options d'import décrites plus bas. Elles s'appliquent à tous les fichiers de ce lot.
4. Dépose tes fichiers sur la fenêtre, ou touche-la ou clique dessus pour ouvrir le sélecteur de fichiers de ton appareil. Tu peux choisir plusieurs fichiers, et leurs types peuvent être mélangés.
5. Attends que la fenêtre se ferme toute seule. Un message indique `Imported "Name"`, ou le nombre de personnages importés.
6. Retrouve le nouveau personnage dans **Characters**.

La fenêtre reste ouverte avec une liste de résultats quand quelque chose demande ton attention : un fichier a échoué (une marque rouge avec une erreur), tu as ignoré une fiche, un lorebook intégré n'a pas pu être créé, ou **Split description into fields** a déplacé du texte.

Marinara accepte les types de fichiers suivants :

| Type de fichier | De quoi il s'agit |
| --- | --- |
| **.json** | Une fiche enregistrée sous forme de texte. Les exports Marinara (`.marinara.json`) sont aussi des fichiers .json. |
| **.png** | Une image de fiche, avec les données de la fiche dissimulées dans l'image. |
| **.charx** | Un paquet de fiche, enregistré sous forme de fichier zip. |
| **.marinara** | Un fichier d'export Marinara. |
| **.zip** | Plusieurs fichiers de fiches dans un zip, par exemple un export groupé. Marinara le décompresse et importe chaque fiche. |

Un export Marinara conserve le plus de détails. Les autres types viennent de SillyTavern, Chub, Risu et d'outils similaires.

Si ça n'a pas marché : lis le message rouge à côté du fichier. Les autres fichiers du lot sont tout de même importés.

<a id="import-options"></a>

### Options d'import

| Option | Choix |
| --- | --- |
| **Imported card tags** (tags des fiches importées) | **All tags** (par défaut) : garde tous les tags. |
| | **No tags** : ignore-les. |
| | **Existing only** : garde les tags déjà présents dans ta bibliothèque. |
| **Imported regex scripts** (scripts regex importés) | **Character only** (par défaut) : les règles s'exécutent pour ce personnage. |
| | **Global** : les règles vont dans **Presets → Regexes** (presets → regex) et peuvent s'exécuter dans plusieurs chats. |
| **Split description into fields** (répartir la description en champs) | Désactivée par défaut. Coche-la pour sortir de **Description** les passages de personnalité, d'apparence et autres annoncés par un intitulé, et placer chacun dans son propre champ. |

Les scripts regex sont de petites règles de remplacement de texte. Garde **Character only**, sauf si tu veux ces règles partout. La répartition ne touche pas aux fiches de narrateur, d'univers ou à plusieurs personnages.

<a id="cards-with-a-built-in-lorebook"></a>

### Fiches avec un lorebook intégré

Un lorebook est un recueil de faits de contexte que l'IA consulte pendant un chat. Si une fiche en contient un, l'import s'interrompt et affiche **Embedded lorebook found**. Chaque fichier y est listé avec son nombre d'entrées. Choisis une option pour tout le lot :

- **Importer un lorebook** crée aussi un lorebook Marinara autonome, lié au personnage.
- **Ne pas importer** garde le lorebook uniquement à l'intérieur de la fiche.

### Importer un dossier SillyTavern complet

Pour déplacer une installation SillyTavern entière, utilise l'outil d'import groupé dans **Paramètres → Données**. Il reprend les personnages, les chats, les presets et les lorebooks ensemble. Voir [Importer depuis SillyTavern](../data/importing-from-sillytavern.md).

<a id="update-a-character-you-already-have"></a>

## Mettre à jour un personnage que tu as déjà

Quand l'auteur d'une fiche publie une nouvelle version, tu peux mettre à jour ta copie sur place au lieu d'en ajouter une deuxième. Le personnage conserve son **Title / comment** (titre / commentaire), ses chats, ses souvenirs, sa galerie, ses sprites, son dossier, son étoile de favori, ses couleurs et tes propres tags. Sa fiche actuelle est d'abord enregistrée dans **Historique des versions** (même si l'enregistrement automatique des versions est désactivé), pour que tu puisses revenir en arrière.

### Depuis la fenêtre d'import

1. Importe le nouveau fichier de fiche comme d'habitude (étapes ci-dessus).
2. S'il ressemble à un personnage que tu as déjà, l'import s'interrompt sur **Déjà dans ta bibliothèque**. Marinara reconnaît une fiche téléchargée depuis la même page du Card browser, ou portant le même nom et le même créateur. La raison s'affiche sous chaque choix.
3. Pour chaque fiche, choisis une option :
   - **Mettre à jour "Nom"** : mettre à jour ce personnage sur place (par défaut).
   - **Mettre à jour un autre personnage…** : choisir n'importe quel personnage dans une liste. Utilise cette option pour une fiche arrivée par un autre chemin, par exemple d'un site web à SillyTavern puis à Marinara, et dont le nom ou le créateur ne correspond donc plus.
   - **Ajouter comme nouveau personnage** : garder les deux.
   - **Passer cette fiche** : l'ignorer.
4. Choisis si tu veux **Utiliser l'image de la nouvelle fiche**, et ce qu'il faut faire des **Notes du créateur** (voir ci-dessous).
5. Clique sur **Continuer**. Si la fiche contient un lorebook intégré, l'étape suivante te demande quoi en faire comme d'habitude. Le lorebook lié au personnage mis à jour reçoit les nouvelles entrées, sans être copié une deuxième fois.
6. La fenêtre se ferme et un message indique `Updated "Name". Its old card is in Version history.` Si tu as ignoré une fiche, la fenêtre reste ouverte et affiche les résultats.

### Depuis l'éditeur de personnage

1. Ouvre le personnage et enregistre d'abord les modifications éventuelles.
2. Clique sur **…** (**Plus d'actions**) à côté de **Save** et choisis **Update from card file…**.
3. Choisis la fiche plus récente (.png, .json ou .charx), vérifie les choix et clique sur **Mettre à jour**.

Pour un personnage téléchargé depuis le [Card browser](bot-browser.md), le même menu propose **Rechercher une mise à jour**. Il ouvre la page de cette fiche dans le Card browser, où tu peux comparer et importer la nouvelle version.

### Notes du créateur

Les notes du créateur sont les notes de l'auteur sur la fiche, et certaines personnes y conservent du CSS personnalisé. Choisis une option :

| Choix | Ce qui se passe |
| --- | --- |
| **Fusionner : garder mes notes et ajouter les changements de l'auteur** (par défaut) | Ton texte et ton CSS restent. Les lignes ajoutées par l'auteur sont insérées avant ton premier bloc de style, et celles qu'il a retirées sont supprimées si tu ne les avais pas modifiées. Si tu n'as jamais modifié les notes, elles deviennent simplement celles de la nouvelle fiche. |
| **Utiliser les notes de la fiche** | Tes notes sont remplacées par celles de la fiche. |
| **Garder mes notes** | Tes notes restent exactement telles quelles. |

Quand Marinara n'a pas de copie des notes d'origine de la fiche, la première fusion n'ajoute que les lignes que tu n'as pas encore.

### Annuler une mise à jour

Ouvre le personnage, repère **Historique des versions** dans la section **Détails de la fiche** et restaure la version d'avant la mise à jour. Voir [Historique des versions](creating-and-editing-characters.md#version-history).

## Exporter un personnage

1. Ouvre le personnage dans l'éditeur.
2. Clique sur **…**, puis sur **Export character** (exporter le personnage) dans l'en-tête. La fenêtre **Export character** s'ouvre.
3. Choisis un format. Marinara télécharge le fichier.

| Format | Ce que tu obtiens | Idéal pour |
| --- | --- | --- |
| **Marinara native** | Un fichier `.marinara.json` avec les métadonnées Marinara, les sprites, les images de la galerie et les lorebooks attachés. | Déplacer un personnage d'une installation Marinara à une autre en gardant tous les détails. |
| **Compatible JSON** | Un fichier de fiche simple que les autres applications savent lire. Il abandonne les éléments propres à Marinara, comme les sprites et les images de la galerie. | Les autres applications qui lisent les fiches JSON. |
| **Compatible PNG card** | Une image de fiche avec les données intégrées à l'image. Elle inclut tes sprites, mais pas les images de la galerie. | Les applications et les sites qui attendent une fiche PNG, comme SillyTavern, Chub et Risu. |

Les deux formats **Compatible** ajoutent les champs **Backstory** (histoire du personnage) et **Appearance** (apparence) non vides à la **Description** standard, pour que les autres applications conservent ces informations. Ta fiche enregistrée ne change pas.

Les trois formats conservent le **Title / comment** du personnage, la courte note sous son nom. Si tu importes le fichier dans Marinara comme nouveau personnage, ou si quelqu'un avec qui tu partages la fiche le fait, ce personnage a la même note. Les autres applications l'ignorent.

Le [Player setup](interactive-onboarding.md) d'une fiche est conservé par **Marinara native** et **Compatible PNG card** : la fiche pose donc toujours ses questions quand quelqu'un l'importe dans Marinara. **Compatible JSON** le laisse de côté.

<a id="export-many-characters-at-once"></a>

## Exporter plusieurs personnages d'un coup

1. Clique sur **Characters** dans la barre de navigation du haut (ou d'abord sur **More**, s'il n'apparaît pas).
2. Clique sur **Import / Export** dans la barre d'outils, puis sur **Export** (exporter), et coche les personnages voulus.
3. Clique sur **Export (N)**. La fenêtre **Export character** (exporter le personnage) s'ouvre.
4. Choisis un format. Marinara télécharge un zip avec un fichier par personnage dans ce format : `marinara-characters.zip`, `compatible-characters.zip` ou `compatible-png-characters.zip`.

Avec un seul personnage sélectionné, tu obtiens directement son fichier, sans zip. Pour d'autres façons de sélectionner des personnages, voir [Organiser ta bibliothèque de personnages](library-organization.md#export-or-delete-many-characters).

<a id="import-and-export-personas"></a>

## Importer et exporter des personas

Les personas utilisent le même outil d'import et les mêmes formats d'export que les personnages.

- **Importer** : clique sur **Import / Export** dans le panneau **Personas**, puis sur **Import**. La fenêtre **Import persona** (importer un persona) accepte les mêmes types de fichiers et options que **Import character**, et ajoute chaque fiche à tes personas.
- **Exporter un persona** : ouvre-le, clique sur **…** (**Plus d'actions**), puis sur **Exporter le persona**. La fenêtre **Exporter le persona** propose **Marinara native**, **Compatible JSON** et **Compatible PNG card**. **Marinara native** conserve tous les détails du persona propres à Marinara, les sprites, les images de la galerie et les lorebooks joints.
- **Exporter plusieurs personas** : dans le panneau **Personas**, clique sur **Import / Export**, puis sur **Export**. Coche les personas et clique sur **Export (N)**. Tu obtiens un zip avec un fichier par persona dans le format choisi.

Pour utiliser une fiche de personnage comme persona, ou l'inverse, voir [Déplacer une fiche entre Personnages et Personas](personas.md#move-a-card-between-characters-and-personas).

## Guides associés

- [Créer et modifier des personnages](creating-and-editing-characters.md)
- [Card browser : trouver et importer des personnages](bot-browser.md)
- [Personas](personas.md)
- [Importer depuis SillyTavern](../data/importing-from-sillytavern.md)
