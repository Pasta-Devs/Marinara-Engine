# Écrire des ensembles de règles Game mode

Un ensemble de règles explique à Game mode le fonctionnement d'un système sur table : les dés d'un test, le contenu de la fiche de personnage, les ressources dépensées et ce qu'un repos restaure. Écris-en un pour faire entrer ton propre système dans Game mode et le partager. Pour jouer avec un ensemble de règles créé par quelqu'un d'autre, consulte [Jouer avec un ensemble de règles](../game/rulesets.md).

Un ensemble de règles est un fichier JSON. Ce sont des données, pas du code : rien ne s'y exécute, et l'importer ne peut pas nuire à ton ordinateur. Lis le texte du Game Master avant d'importer le fichier de quelqu'un d'autre, car ce texte est envoyé au modèle dans toutes les parties qui utilisent cet ensemble de règles.

Cette page explique comment commencer, essayer et partager un ensemble de règles. Pour le concevoir d'abord (comment ses parties s'articulent, jusqu'où détailler les combats et ce qui a fonctionné pour d'autres systèmes), lis le [Guide de conception des ensembles de règles](ruleset-design-guide.md). Pour créer un petit ensemble de règles à partir d'un formulaire plutôt que d'un fichier JSON, utilise **Réglages du chat → Ensemble de règles → Nouvel ensemble de règles…** (voir [Créer ton propre ensemble de règles](../game/rulesets.md#make-your-own-ruleset)).

<a id="start-a-ruleset"></a>

## Commencer un ensemble de règles

1. Copie le fichier d'exemple qui correspond à la façon dont ton système lance les dés :
   - [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) est un petit système à 2d6 avec trois attributs. Il montre que rien dans le format ne suppose un d20 ou six caractéristiques.
   - [`gravewatch.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/gravewatch.json) est une petite réserve de dés à dix faces avec trois valeurs et six métiers.
   - Le [package officiel 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014), un exemple complet. Son `ruleset.json` et son dossier `catalogs/` sont ce qu'Agent organizer installe.
2. Remplace `id` par le tien. Un identifiant se compose de minuscules, de chiffres et de tirets simples, comme `ember-roads`.
3. Ouvre ta copie dans un éditeur de texte comme le Bloc-notes ou VS Code, et enregistre-la avec l'extension `.json`. Change d'abord `name`, puis les noms des attributs dans `sheet`, puis `rests` et le texte `gm`. [Parties du fichier](#parts-of-the-file) liste chaque clé, et [Pages de référence](#reference-pages) donne les liens vers les pages qui les expliquent.
4. Importe-le (voir [Essayer ton ensemble de règles](#try-your-ruleset)). L'importation vérifie tout le fichier avant d'enregistrer quoi que ce soit et indique les trois premiers problèmes avec leur emplacement dans le fichier.
5. Crée une nouvelle partie (voir [Game mode : premiers pas](../game/getting-started.md)), choisis ton ensemble de règles sous **Rules** (règles) et joue quelques tests.

Si ça n'a pas marché, consulte [Dépannage](#troubleshooting).

Pour obtenir de l'aide dans ton éditeur pendant la saisie, ajoute cette ligne en première position à l'intérieur des accolades extérieures du fichier. Elle indique le JSON Schema à l'éditeur :

```json
"$schema": "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Engine/staging/docs/extending/ruleset.schema.json",
```

Le schéma repère les clés mal écrites et les mauvais types. Il ne peut pas vérifier que les noms désignent des éléments qui existent, par exemple une compétence qui nomme un attribut. L'importation s'en charge. Tu peux ajouter une ligne `"$comment": "..."` à n'importe quel objet pour te laisser une note. Le moteur l'ignore.

<a id="what-a-ruleset-can-and-cannot-do"></a>

## Ce qu'un ensemble de règles peut et ne peut pas faire

Un ensemble de règles remplit les paramètres d'une mécanique que le moteur connaît déjà. Le moteur connaît cinq façons de résoudre un test, et ton fichier en choisit une avec `resolution.kind` :

- **`dice-sum`** : lancer des dés, ajouter des nombres de la fiche et atteindre ou dépasser une difficulté. Cela couvre les systèmes d20, ceux à 2d6 plus attribut et bien d'autres.
- **`dice-pool`** : lancer le nombre de dés propre au personnage et compter ceux qui atteignent une cible. Cela couvre les systèmes où une valeur représente une poignée de dés plutôt qu'un bonus.
- **`dice-highest`** : lancer une réserve et lire son plus haut dé, ou additionner ses quelques plus hauts. Cela couvre Blades in the Dark et Trophy Dark.
- **`roll-against`** : obtenir un résultat inférieur ou égal (ou supérieur ou égal) au nombre de la fiche. Cela couvre les compétences en pourcentage et les tests de GURPS.
- **`symbol-pool`** : constituer et améliorer des dés narratifs, puis annuler les symboles opposés. Cela couvre les tests et les combats de Genesys.

Les cinq sont décrits intégralement dans [Types de résolution](ruleset-checks.md#resolution-kinds). Le [Guide de conception des ensembles de règles](ruleset-design-guide.md#checks-dice-and-the-sheet) liste d'autres systèmes auxquels chaque type convient.

Une mécanique qui n'entre pas dans ces formes, comme les réserves opposées ou les réserves additionnées avec un dé libre (comme dans OpenD6), ne peut pas s'écrire dans un fichier d'ensemble de règles. Elle exige un nouveau type de résolution dans le moteur, c'est-à-dire une contribution de code avec des tests. Si ton système en a besoin, [ouvre une demande de fonctionnalité](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) sur le dépôt du moteur et décris la mécanique avec quelques jets détaillés. Ces jets deviennent les tests.

Il en va de même pour tout ce qui manque au moteur pour faire fonctionner ton ensemble de règles, que ce soit dans les tests, les fiches, les objets ou les combats : [ouvre une issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) sur le dépôt du moteur et explique ce dont tes règles ont besoin, plutôt que de les modifier pour les faire rentrer dans le cadre.

Game mode résout un combat soit avec le combat propre à Marinara, soit avec les règles de ton ensemble. Le bloc facultatif `battle` permet au combat de Marinara d'utiliser les nombres de tes fiches de personnage : consulte [Batailles](ruleset-combat.md#battles-lending-the-sheet-to-marinaras-combat). Le bloc facultatif `combat` définit comment l'ensemble de règles résout lui-même le combat : consulte [Combat](ruleset-combat.md#combat-a-fight-your-own-rules-resolve). Un bloc facultatif `cya` définit les combats comme quelques choix importants : consulte [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights). Le réglage **Préférence de combat** de la partie choisit la présentation **Turn-based**, un champ de bataille **Tactical** si l'ensemble de règles définit une distance, **Choose Your Action** s'il a un bloc `cya`, ou **Narrated** (raconté), où le GM raconte le combat dans l'histoire et où aucune règle ne le résout. Un ensemble de règles peut limiter ceux que ses parties utilisent avec `combat.styles`, où `classic` est l'identifiant de **Turn-based** (voir [Positions : un combat sur un plateau](ruleset-combat.md#positions-a-fight-on-a-board)). Pour savoir quels types conviennent à tes règles, consulte [Choisir les types de combat de ton ensemble de règles](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). La section [Combat](ruleset-design-guide.md#combat) du Guide de création d'ensembles de règles explique jusqu'où détailler les combats d'un ensemble de règles.

<a id="parts-of-the-file"></a>

## Parties du fichier

| Clé | Contenu |
| --- | --- |
| `schemaVersion` | Toujours `1`. |
| `id`, `version` | Le nom de ton ensemble de règles pour le moteur, et un entier que tu augmentes chaque fois que tu publies un changement. |
| `name` | Ce que les joueurs voient dans l'assistant de configuration. |
| `edition` | Facultatif. Une ligne sur l'édition ou le brouillon dont il s'agit. |
| `license` | Facultatif. Un identifiant SPDX et le texte d'attribution exigé par ta source. |
| `coverage` | Ce que couvre l'ensemble de règles, plus le résumé d'une ligne affiché dans l'assistant de configuration. |
| `resolution` | Comment se lance un test ou une sauvegarde. |
| `sheet` | Tout le contenu de la fiche de personnage. |
| `party`         | Facultatif. Une fiche d'équipe partagée, par exemple pour un équipage, un navire ou des points d'histoire partagés. |
| `clocks`        | Facultatif. Des horloges de progression que le Game Master crée et fait avancer, et les tailles qu'il peut utiliser. |
| `rests` | Ce que chaque type de repos restaure et efface. |
| `gm` | Le texte donné au modèle du Game Master, et les valeurs de fiche qu'il voit pour chaque personnage. |
| `gmReference`   | Facultatif. Des règles plus complètes pour le Game Master, jusqu'à 16 000 caractères. |
| `catalogs` | Facultatif. Des entrées toutes prêtes que propose l'éditeur de fiche, pour que les joueurs ne saisissent pas de longues listes à la main. |
| `items` | Facultatif. Les termes utilisés par tes objets : catégories, raretés, statistiques, emplacements, monnaie. |
| `battle` | Facultatif. Ce qu'une bataille peut lire dans la fiche, et ce qu'elle y réécrit ensuite. |
| `combat` | Facultatif. Comment tes propres règles résolvent un combat, et ce qu'affiche ensuite l'écran de bataille. |
| `cya` | Facultatif. Comment se déroule un combat en Choose Your Action. |
| `layers` | Facultatif. Des variantes de ton ensemble de règles qu'un joueur active à la création d'une partie. |

[Fiches des ensembles de règles](ruleset-sheets.md) explique `sheet`, `party`, `clocks`, `rests`, `gm` et `gmReference`. Les autres clés ont chacune leur page (voir [Pages de référence](#reference-pages)).

Le fichier peut atteindre 512 KB (256 KB avant Capability API 1.340). Le texte qui finit dans un prompt (noms, libellés, texte du Game Master) ne peut pas contenir de sauts de ligne, de crochets ni de doubles accolades.

Les identifiants de la fiche (attributs, compétences, champs, réserves, etc.) se composent de minuscules, de chiffres et de traits de soulignement, et commencent par une lettre, comme `grit_max`. Garde les identifiants stables après publication, car les personnages enregistrés, les autres ensembles de règles qui empruntent tes catalogues et les surcouches d'Experience y font tous référence.

<a id="reference-pages"></a>

## Pages de référence

Lis les pages sur les ensembles de règles dans cet ordre :

1. Écrire des ensembles de règles pour Game mode (cette page) : commencer, essayer et partager un ensemble de règles.
2. [Guide de conception des ensembles de règles](ruleset-design-guide.md) : concevoir un ensemble de règles, choisir jusqu'où il détaille les combats et apprendre des systèmes déjà convertis.
3. Les pages de référence ci-dessous, un sujet par page, dans l'ordre où tu en auras probablement besoin.
4. [Écrire des packs de créatures](writing-creature-packs.md) : des images pour ton bestiaire sur le plateau de combat.

Les pages de référence :

- [Tests des ensembles de règles](ruleset-checks.md) : les cinq types de résolution, les bandes de résultat, les tests qui se lancent à leur façon et les dépenses ou les charmes qui modifient un jet.
- [Fiches des ensembles de règles](ruleset-sheets.md) : attributs, compétences, champs et listes, états vivants, pistes de blessures, pénalités, repos, texte du Game Master, fiche d'équipe et décomptes de progression.
- [Catalogues des ensembles de règles](ruleset-catalogs.md) : les entrées toutes prêtes que l'éditeur de fiche propose dans un sélecteur.
- [Mécaniques des entrées des ensembles de règles](ruleset-mechanics.md) : le bloc `mechanics` d'une entrée de catalogue, lu par les tests, les repos et les combats.
- [Assistant de création de personnages des ensembles de règles](ruleset-character-builder.md) : créer un personnage par étapes, de la race et de la classe aux scores, aux maîtrises, aux sorts et à l'équipement.
- [Objets des ensembles de règles](ruleset-items.md) : catégories, armes, armures, munitions, butin, argent, équipement de départ et marchés.
- [Combat des ensembles de règles](ruleset-combat.md) : le bloc `battle` et le bloc `combat`, avec le bestiaire, le plateau, les réactions et les confrontations.
- [Couches, traductions et migrations des ensembles de règles](ruleset-layers-and-translations.md) : les variantes qu'un joueur active pour une partie, les traductions et le déplacement de valeurs vers de nouveaux identifiants quand une fiche change.

<a id="try-your-ruleset"></a>

## Essayer ton ensemble de règles

Avant de commencer, active **Allow custom agent imports** (autoriser l'importation d'agents personnalisés) dans **Settings → Advanced → Danger zone** (Paramètres → Avancé → Zone de danger). Les ensembles de règles importés utilisent le même interrupteur de sécurité que les agents importés : il reste désactivé tant que tu ne l'actives pas. L'importation exige aussi un accès localhost ou le secret d'administration (**Settings → Advanced → Server & updates → Admin access** (Paramètres → Avancé → Serveur et mises à jour → Accès administrateur)).

1. Ouvre le panneau **Agents** et choisis le bouton **Import agents** (importer des agents), l'icône de téléchargement dans la rangée de boutons en haut du panneau.
2. Choisis **Game mode ruleset** (ensemble de règles Game mode) et sélectionne ton fichier JSON, ou un fichier de package d'ensemble de règles qui se termine par `.ruleset.json` (voir [Partager ton ensemble de règles](#sharing-your-ruleset)).
3. Lis l'examen. Il montre le nom, la version, la licence, ce que couvre l'ensemble de règles et le texte du Game Master. Choisis **Import** (importer).

Ton ensemble de règles apparaît dans la section **Rules** du panneau et dans le choix **Rules** de l'assistant de configuration des nouvelles parties. Un ensemble de règles importé depuis un fichier est classé sous `local/<your id>`, pour ne jamais être confondu avec un ensemble officiel ou celui de quelqu'un d'autre.

<a id="change-a-ruleset-you-already-imported"></a>

### Modifier un ensemble de règles déjà importé

Une version importée n'est jamais réécrite. Si tu importes un fichier modifié avec la même `version`, l'importation est refusée et te demande d'augmenter le numéro. Une partie garde la version utilisée à sa création jusqu'à ce que le joueur choisisse **Mettre à jour cette partie** dans son Journal : une importation ne change donc jamais les calculs d'une campagne en cours.

Pendant la rédaction, le cycle est : modifier, augmenter `version`, importer, puis commencer une nouvelle partie ou mettre à jour celle qui te sert à tester. Les anciennes versions restent installées à côté de la nouvelle jusqu'à ce que tu retires l'ensemble de règles de la section **Rules**. Si tu retires un ensemble de règles qu'une partie utilise encore, cette partie signale que son ensemble de règles manque, jusqu'à ce que tu le réimportes.

Si tu changes la structure de la fiche (ajout, suppression ou renommage d'éléments), augmente aussi `sheet.version`. Les fiches existantes sont lues avec tolérance : les valeurs que la nouvelle fiche ne connaît pas sont conservées, et les valeurs manquantes prennent leur valeur par défaut.

<a id="sharing-your-ruleset"></a>

## Partager ton ensemble de règles

Il existe quatre façons de partager. Une Experience peut aussi ajouter du contenu d'aventure à ton ensemble de règles avec une surcouche (voir [Couches, surcouches et migrations](ruleset-design-guide.md#layers-overlays-and-migrations)).

### Sous forme de fichier

Envoie le fichier JSON à un ami. Il l'importe de la même façon que toi.

<a id="as-a-package-file"></a>

### Sous forme de fichier de package

Un ensemble de règles trop gros pour un seul fichier, avec des catalogues dans leurs propres fichiers, se partage sous la forme d'un simple fichier JSON nommé `<name>.ruleset.json`. Il contient le manifeste du package et les documents de l'ensemble de règles, chacun stocké en base64 (une façon d'écrire un fichier en texte brut) :

```json
{
  "format": "marinara-ruleset",
  "version": 1,
  "manifest": { "kind": ["ruleset"], "…": "the package manifest" },
  "files": {
    "ruleset.json": "<base64>",
    "catalogs/spells.json": "<base64>",
    "locales/ru.json": "<base64>"
  }
}
```

Le manifeste liste `ruleset.json`, chaque `catalogs/<id>.json` et chaque traduction dans `locales/<language>.json` dans `contributions.assets.paths` et dans `files`, avec la taille et le sha256 (une empreinte du fichier) de chacun. Un éditeur d'ensembles de règles comme Pixelforge en crée un. **Import agents** → **Game mode ruleset** prend le fichier et affiche le même examen que pour un fichier d'ensemble de règles, avec chaque catalogue et son nombre d'entrées. Un pack de langue (une traduction dans son propre fichier) se sélectionne avec son fichier `.ruleset.json` lors du même import. Seul le pack dans la langue actuelle de Marinara est utilisé, ou celui de sa langue de base (`pt` pour `pt-BR`).

Le fichier est lu comme des données et n'est jamais installé comme un package. Rien n'y est compressé : son contenu n'est donc jamais plus volumineux que le fichier lui-même. Limites :

- Il est classé sous `local/<its id>`, comme un fichier d'ensemble de règles.
- Il fait au plus 132 MB, avec au plus 12 fichiers de catalogue de 2 MB chacun et 40 traductions de 8 MB chacune (voir [Traductions](ruleset-layers-and-translations.md#translations)).
- Une version couvre à la fois l'ensemble de règles et ses catalogues : un catalogue modifié exige donc aussi une `version` plus élevée.
- Les packages d'ensembles de règles ne sont pas acceptés sous forme de zip.

Il est refusé, avec la raison, si :

- il contient une autre clé ou tout autre fichier, ou un document qui n'est pas du base64 strict ou pas du texte UTF-8
- son manifeste demande plus que ce dont un ensemble de règles a besoin (du code, des permissions ou d'autres contributions)
- un fichier n'est pas celui que liste le manifeste
- un `$comment` dépasse 2 000 caractères, ou `$schema` nomme autre chose que le propre schéma du moteur
- l'ensemble de règles ou un catalogue échoue à la validation

### Depuis un dépôt GitHub

Si tu conserves ton travail dans un dépôt GitHub public, place chaque ensemble de règles dans un dossier `rulesets` à la racine du dépôt, un fichier par ensemble de règles :

```text
your-repository/
  agents.json        (optional, only if you also share agents)
  rulesets/
    ember-roads.json
    another-system.json
```

Un utilisateur ajoute ton dépôt une seule fois, examine son contenu et le synchronise plus tard pour recevoir les nouvelles versions. La liste des dépôts personnalisés est une fonction avancée. La personne qui gère le serveur l'active avec `ENABLE_CUSTOM_AGENT_REPOS=true`, puis ouvre **Agents → Agent organizer → Custom sources** (Agents → organisateur d'agents → sources personnalisées). Les ensembles de règles d'un dépôt sont classés sous le nom du propriétaire du dépôt, comme `alice/ember-roads`, pour que deux auteurs puissent chacun publier un ensemble de règles nommé `v20` sans conflit.

Deux limites s'appliquent. Un dépôt peut contenir au maximum 32 fichiers JSON directement dans `rulesets`, et un dépôt qui en contient plus est refusé. Un compte nommé `local` ne peut pas publier d'ensembles de règles, car `local/` est réservé aux ensembles de règles importés depuis un fichier.

### Dans le catalogue officiel

Un système largement joué, dont la licence est claire, peut être proposé à tous via **Agent organizer**. Pour en proposer un, ouvre une pull request sur le dépôt [Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Consulte le package `ruleset-5e-2014` qui s'y trouve pour sa structure.

<a id="through-the-official-agents-catalog"></a>

Un ensemble de règles publié dans le catalogue est un fichier de package d'ensemble de règles ayant exactement cette forme, `<id>.ruleset.json`, jamais un package zip. Son manifeste déclare Capability API 1.374 ou plus récent, pour qu'un moteur plus ancien ne se le voie jamais proposer. Le moteur le lit avec le même lecteur et les mêmes vérifications qu'un fichier de package que tu importes, le vérifie par rapport au manifeste que liste le catalogue et l'installe comme tout package du catalogue. Un ensemble de règles du catalogue dont l'artefact est un zip est refusé avant tout téléchargement ; les ensembles de règles déjà installés continuent de fonctionner. Un ensemble de règles officiel conserve son identifiant seul, sans `local/` ni nom de propriétaire devant.

<a id="licensing"></a>

## Licences

Ne publie que du texte de règles que tu as le droit de partager. Beaucoup de systèmes publient un document de référence sous licence ouverte, et c'est ce document que tu peux copier. Place l'identifiant de licence (un identifiant SPDX, un nom standard court comme `CC-BY-4.0`) et le texte d'attribution exigé par la licence sous `license`. Ne copie pas le texte de livres de règles qui ne sont pas sous licence ouverte. Un ensemble de règles a surtout besoin de noms et de nombres. Rédige le texte du Game Master dans tes propres mots.

<a id="troubleshooting"></a>

## Dépannage

- **L'importation dit qu'un nom n'existe pas.** Quelque chose dans le fichier pointe vers un identifiant non déclaré, comme une compétence qui nomme un attribut que tu as supprimé. Le message donne le chemin vers la ligne.
- **L'importation dit qu'une version est déjà installée avec un contenu différent.** Augmente `version` et réimporte.
- **Mon ensemble de règles n'apparaît pas dans l'assistant de configuration.** Vérifie que **Allow custom agent imports** est activé. Tant qu'il est désactivé, les ensembles de règles importés sont exclus des nouvelles parties, et les parties qui en utilisent déjà un continuent de fonctionner.
- **Une partie dit que son ensemble de règles manque.** La version exacte que la partie utilise n'est pas installée. Réimporte cette version du fichier.
- **Mes règles ont besoin de quelque chose que le moteur ne peut pas faire.** Si aucune clé ni valeur des pages de référence ne couvre une règle dont ton système a besoin, [ouvre une issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) sur le dépôt du moteur. Explique ce que fait cette règle et donne un exemple détaillé en jeu.
