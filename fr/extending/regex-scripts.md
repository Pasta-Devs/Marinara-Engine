# Scripts regex

Un script regex est une règle de recherche et de remplacement qui réécrit automatiquement le texte du chat. Utilises-en un pour nettoyer une réponse de l'IA, remodeler ton propre message ou modifier le texte que reçoit le modèle. Aucune connaissance en programmation n'est nécessaire pour t'en servir.

Regex est l'abréviation de "regular expression" (expression régulière), un motif de recherche qui repère le texte correspondant à une règle. Tu définis le motif une seule fois, et il s'applique à chaque message correspondant.

Exemple : certains modèles entourent les actions d'astérisques.

```text
*She smiles* Hello there.
```

Copie ce motif à l'identique : `\*([^*]+)\*`. Remplace-le par `$1` pour supprimer les astérisques et garder le texte qu'ils encadrent :

```text
She smiles Hello there.
```

`$1` signifie "le texte capturé par la première paire de parenthèses". Autres usages courants : effacer les remarques hors personnage entre parenthèses, censurer un mot et corriger les manies de mise en forme d'un personnage.

## Créer un script regex

Tes scripts globaux se trouvent dans l'onglet **Regexes** (regex) du panneau **Presets**.

<a id="creating-a-regex-script"></a>

1. Ouvre **Presets → Regexes** depuis la barre du haut.
2. Clique sur **Add** (ajouter). L'éditeur complet s'ouvre.
3. Saisis un nom en haut. Un nouveau script s'appelle "New regex script".
4. Dans **Find pattern (regex)** (motif recherché), saisis `\*([^*]+)\*` (voir [Champs de l'éditeur](#editor-fields)).
5. Dans **Replace with** (texte de remplacement), saisis `$1`.
6. Dans **Apply to** (appliquer à), laisse **AI output** sélectionné. Le mode d'application par défaut, **Only display**, est le choix sûr (voir [Choisir où un script s'applique](#choose-where-a-script-runs)).
7. Colle `*She smiles* Hello there.` dans **Live test** (test en direct). **Result:** devrait afficher `She smiles Hello there.`
8. Clique sur **Save** (enregistrer). Une mention verte **Saved** apparaît un instant.
9. Vérifie dans un chat : quand une réponse de l'IA contient du texte entre astérisques, les astérisques ne s'affichent plus.

Si ça n'a pas marché :

- Une erreur rouge sous **Find pattern (regex)** bloque l'enregistrement. Elle indique ce qui ne va pas dans le motif, par exemple un crochet fermant manquant.
- Un script qui porte l'étiquette **Took too long** (trop lent) a été arrêté. Voir [Sécurité et performances](#safety-and-performance).

<a id="manage-your-scripts"></a>

### Gérer tes scripts

Chaque ligne affiche le nom du script, une étiquette **AI** ou **User** et le motif sous la forme `/pattern/flags`. Clique sur le nom ou sur **Edit regex** (modifier la regex) pour ouvrir l'éditeur. Utilise l'interrupteur du script pour choisir s'il s'exécute ou **Delete regex** (supprimer la regex) pour le retirer. Sans script ni dossier, l'onglet affiche "No regexes yet". Les scripts propres à un personnage restent avec lui. Voir [Limiter un script à un personnage](#limit-a-script-to-one-character).

Pour trouver un script, saisis du texte dans **Search regexes** (rechercher des regex). La recherche porte sur les noms et les motifs et ouvre les dossiers qui contiennent un résultat. Tu ne peux pas réorganiser les scripts par glisser-déposer pendant une recherche.

<a id="organize-scripts-in-folders"></a>

### Organiser les scripts en dossiers

1. Clique sur **New folder** (nouveau dossier) et nomme le dossier.
2. Clique sur l'icône de dossier dans la ligne d'un script pour ouvrir **Move to folder** (déplacer vers un dossier).
3. Choisis le dossier. Pour sortir un script d'un dossier, choisis **No folder (top level)** (aucun dossier, premier niveau).

Clique sur son nom pour le déplier ou le replier. Désactive son interrupteur pour mettre ses scripts en pause dans tous les chats. L'en-tête affiche **Paused** (en pause). Chaque script conserve la position enregistrée de son interrupteur. Un script activé dans un dossier en pause affiche un interrupteur grisé et la mention **Paused by folder** (mis en pause par le dossier). Un dossier rangé dans un dossier en pause est lui aussi en pause. Si tu supprimes le dossier, ses scripts passent dans son dossier parent, ou au premier niveau, et suivent leurs propres interrupteurs. Un dossier peut contenir d'autres dossiers : voir [Sous-dossiers](../characters/library-organization.md#folders-inside-folders).

Les dossiers regroupent les scripts sans changer leur ordre d'exécution. Clique sur **Execution order** (ordre d'exécution) pour voir la liste complète dans cet ordre. Fais glisser un script par sa poignée pour changer l'ordre. Sans dossier, la liste est déjà dans l'ordre d'exécution.

### Modifier plusieurs scripts à la fois

1. Ouvre **More actions** (plus d'actions, **…**) à côté du champ de recherche et choisis **Select regex scripts** (sélectionner les scripts regex).
2. Coche les scripts à modifier.
3. Clique sur **Enable** (activer), **Disable** (désactiver) ou **Move** (déplacer). Tu peux aussi exporter ou supprimer la sélection.

**Enable** change les interrupteurs individuels. Réactive un dossier en pause pour que ses scripts activés puissent de nouveau s'exécuter.

<a id="editor-fields"></a>

## Champs de l'éditeur

### Find pattern (regex)

Le motif de recherche. N'écris que le motif, sans barre oblique au début ni à la fin. Le texte indicatif montre un exemple : `\*([^*]+)\*`.

### Replace with

Le texte qui remplace chaque correspondance. Laisse-le vide pour supprimer la correspondance. Réutilise le texte capturé avec `$1`, `$2`, et ainsi de suite. `$0`, `$&` et `{{match}}` réinsèrent la correspondance entière, comme dans SillyTavern. Ces changements de casse fonctionnent devant une capture :

| Écris | Résultat |
| --- | --- |
| `\u$1` | Met la première lettre de la capture en majuscule |
| `\U$1\E` | Met toute la capture en majuscules |
| `\l$1` | Met la première lettre de la capture en minuscule |
| `\L$1\E` | Met toute la capture en minuscules |

Une barre oblique inverse littérale, comme dans un chemin Windows du type `C:\Users`, est conservée telle quelle.

### Regex flags

Des boutons à activer ou désactiver, qui changent la façon dont le motif trouve les correspondances. Un nouveau script démarre avec `g` et `i` activés.

| Drapeau | Signification |
| --- | --- |
| `g` | Global : remplace toutes les correspondances, pas seulement la première |
| `i` | Insensible à la casse |
| `m` | Multiline : `^` et `$` correspondent aux sauts de ligne |
| `s` | dotAll : `.` correspond aussi aux caractères de saut de ligne |
| `u`, `y`, `d` | Unicode, sticky et match indices, pour des cas particuliers |

### Trim strings

Une liste facultative de chaînes simples à retirer. Clique sur **Ajouter une chaîne à retirer** pour ajouter une ligne, et sur le bouton **X** pour en enlever une. Sers-t'en pour un texte fixe plus simple à taper qu'à décrire par un motif.

Dès qu'un script contient une chaîne à retirer, **Retirer de** détermine où les chaînes sont supprimées :

- **Résultat entier** : dans tout le message après le remplacement, même là où le motif ne correspond pas. C'est le réglage initial des nouveaux scripts.
- **Texte correspondant (comme dans SillyTavern)** : uniquement dans le texte correspondant réinséré par `$0`, `{{match}}` ou `$1`. Le texte que tu as saisi dans **Remplacer par** et le reste du message restent tels quels, et rien ne change là où le motif ne correspond pas.

Les scripts importés de SillyTavern utilisent **Texte correspondant**. Si un ancien script importé retire trop de texte, voir [Anciens scripts et messages](#older-scripts-and-messages).

### Live test

Colle un texte d'exemple : le résultat s'affiche sous **Result:**. **Live test** ne vérifie que la recherche, le remplacement et le retrait de chaînes. Essaie le script dans un chat pour vérifier le placement, la pause du dossier, les interrupteurs des scripts, la portée par personnage ou la profondeur. Tu peux utiliser des macros comme `{{user}}` et `{{char}}` dans le motif, le remplacement et les chaînes à retirer. Dans **Live test**, elles prennent des valeurs d'exemple. Voir [Macros](../prompts/macros.md).

<a id="choose-where-a-script-runs"></a>

## Choisir où un script s'applique

### Apply to

**Appliquer à** détermine de quel côté du chat le script s'exécute. Garde au moins une option sélectionnée. Tu peux choisir les deux.

- **AI output** : s'applique aux réponses de l'IA.
- **User input** : s'applique à tes propres messages.

### Apply mode

**Apply mode** (mode d'application) se trouve dans **Advanced options** (options avancées). Il détermine ce que la réécriture modifie. Un nouveau script démarre sur **Only display**.

- **Only display** : change ce que tu vois dans le chat. Le message enregistré et le contexte que le modèle reçoit ensuite restent les mêmes. C'est le plus sûr pour soigner l'apparence d'une réponse.
- **Only prompt** : change ce que reçoit le modèle, que montre aussi l'aperçu du prompt. L'affichage et le message enregistré restent les mêmes. Sers-t'en pour retirer quelque chose que le modèle n'arrête pas de recopier.
- **Both** : change l'affichage et le texte du prompt.

Les scripts **Saisie de l'utilisateur** fonctionnent comme sur les réponses de l'IA, comme dans SillyTavern. Un script **Affichage uniquement** change l'apparence de ton message dans le chat, et le message est enregistré tel que tu l'as saisi. **Les deux** change aussi ce que reçoit le modèle, et **Prompt uniquement** ne change que cela. Les messages importés de SillyTavern sont enregistrés tels qu'ils ont été saisis, donc les scripts s'y appliquent.

### Execution order et Depth range

Les deux se trouvent dans **Advanced options**.

- **Execution order** (ordre d'exécution) est un nombre. Les plus petits nombres passent en premier, ce qui compte quand plusieurs scripts peuvent correspondre au même texte. Un nouveau script démarre à 0, et l'application attribue le prochain nombre libre à l'enregistrement. Pour changer l'ordre depuis le panneau, voir [Organiser les scripts en dossiers](#organize-scripts-in-folders).
- **Depth range** (plage de profondeur) limite jusqu'où un script remonte, avec **Min** et **Max**. Le message le plus récent est à la profondeur 0, le précédent à la profondeur 1, et ainsi de suite. Laisse les deux vides pour agir à n'importe quelle profondeur. L'enregistrement est bloqué si **Min** est supérieur à **Max**.

### Chats de groupe

Ceci s'applique à **Only prompt** et **Both** dans un chat **Roleplay** en mode de groupe **Individual** (réponses individuelles).

- Le placement suit le personnage qui reçoit le prompt.
- Tes messages et ceux des autres personnages comptent comme **User input**.
- Les propres réponses du personnage qui répond comptent comme **AI output**, y compris ses réponses précédentes du même tour de groupe.
- Les limites par personnage décident toujours qui reçoit le prompt réécrit. Un narrateur exclu d'un script qui masque les pensées conserve les pensées d'origine.

## Afficher du HTML dans un message

Un script peut transformer une partie d'un message en HTML, par exemple en un panneau d'état avec des onglets. En Roleplay, ce HTML s'affiche dans les messages. Un nouveau script ne modifie que les réponses : pour tes propres messages, sélectionne aussi **User input** dans **Apply to**. Laisse **Apply mode** sur **Only display** pour que le modèle ne lise pas le HTML.

Ce texte de remplacement, à saisir dans **Replace with**, met le texte capturé dans un cadre avec un menu déroulant qui change les couleurs :

```html
<style>
.scene:has(option[value="night"]:checked) { background: #1b2340; color: #dfe6ff; }
</style>
<div class="scene"><select><option value="day">Jour</option><option value="night">Nuit</option></select> $1</div>
```

| Partie du message | HTML à écrire |
| --- | --- |
| Texte, listes, tableaux, images | Les balises habituelles, comme `<div>`, `<ul>`, `<table>` et `<img>` |
| Texte à déplier | `<details>` avec un `<summary>` |
| Cases à cocher et onglets | `<input type="checkbox">` ou `<input type="radio">`, chacun avec un `<label>` |
| Menus déroulants | `<select>` avec des lignes `<option>` |
| Fenêtres contextuelles et leurs boutons | Un élément avec `popover` et un `id`, et `<button popovertarget="the-id">` |
| Couleurs et mise en page | Un bloc `<style>` ou un attribut `style` |

Le CSS détermine ce que change une case à cocher, un onglet ou un menu déroulant, avec `:checked` et `:has()` comme dans l'exemple. Le CSS de fiche ne peut pas utiliser `:has()`, mais un message le peut.

Ces éléments sont retirés des messages :

- Le JavaScript et tout autre élément qui exécute du code, comme `onclick`.
- Les formulaires, les champs de texte, les curseurs et tous les autres types de `<input>`.
- `!important`, `position: fixed` et tout autre CSS qui pourrait recouvrir l'application.

Chaque message fonctionne indépendamment des autres. Un libellé ou un bouton n'agit que dans son propre message, même quand plusieurs messages utilisent les mêmes noms. Une fenêtre contextuelle ne s'ouvre que si tu cliques sur son bouton. Clique à côté ou appuie sur <kbd>Esc</kbd> pour la fermer.

Ce que tu coches ou choisis n'est pas enregistré. Après une actualisation ou sur un autre swipe (une réponse alternative), le message s'affiche de nouveau tel qu'il a été écrit.

<a id="limit-a-script-to-one-character"></a>

## Limiter un script à un personnage

Un script peut appartenir à des personnages précis au lieu de s'appliquer partout. Il y a deux façons de faire.

- Dans l'éditeur, active **Specific characters** (personnages précis) dans l'encadré **Apply to** et choisis un ou plusieurs personnages. Quand l'interrupteur est désactivé, le script "Applies to all characters". Quand il est activé, choisis au moins un personnage.
- Depuis le personnage : ouvre le personnage, va dans la section **Prompts et scripts** et repère **Scripts regex**. Elle ne liste que les scripts de ce personnage et dispose de ses propres boutons **Créer une regex**, d'import et d'export. Enregistre d'abord le personnage, sinon elle indique qu'elle ne peut pas encore ajouter de scripts.

Ouvrir l'éditeur complet depuis cet encadré fait quitter le Character editor (éditeur de personnage). Si le personnage comporte des modifications non enregistrées, l'application t'avertit d'abord.

<a id="the-per-chat-scoped-regex-scripts-setting"></a>

### Le réglage Scoped regex scripts, chat par chat

Les scripts limités à un personnage ne s'exécutent pas d'eux-mêmes dans tous les chats. Un réglage propre à chaque chat les commande. Ouvre **Chat settings** (réglages du chat). La section **Scoped regex scripts** (scripts regex à portée limitée) n'apparaît que si au moins un personnage de ce chat possède des scripts limités.

| Mode | Ce qui se passe |
| --- | --- |
| **Disabled** (par défaut) | Les scripts limités sont désactivés. Seuls les scripts globaux s'appliquent. |
| **Exclusive** | Chaque script limité ne modifie que les messages de son propre personnage. |
| **Chat** | Chaque script limité modifie tous les messages du chat. |

**Use preset default** (utiliser la valeur par défaut du preset) suit le réglage **Scoped regex default** (mode par défaut des regex à portée limitée) du preset de prompt. Choisir un mode prend le pas sur ce réglage pour ce chat. Pour démarrer les nouveaux chats avec un mode, utilise l'une de ces méthodes :

- Définis-le comme valeur par défaut du preset.
- Enregistre-le dans ton [profil de réglages par défaut](../chats/settings-profiles.md#choosing-the-default-profile).
- Choisis-le, puis clique sur l'étoile de disposition favorite près de **Reset view** (réinitialiser la vue). Voir [Choisir une disposition pour les nouveaux chats](../chats/windows-and-layouts.md#choose-a-layout-for-new-chats).

Sous les modes, le panneau liste les scripts limités de chaque personnage, avec un interrupteur pour chacun. Cet interrupteur appartient au script lui-même : il le modifie donc dans tous les chats. Le mode commande les scripts côté affichage. Les scripts côté prompt suivent toujours le personnage qui génère la réponse.

<a id="limit-a-script-to-prompt-presets"></a>

## Limiter un script à des presets de prompt

Un script peut aussi s'exécuter uniquement quand certains presets de prompt sont utilisés. Il y a deux façons de faire.

- Dans l'éditeur, active **Presets de prompt précis** dans l'encadré **Appliquer à** et choisis un ou plusieurs presets avec **Ajouter un preset de prompt…**. Le script ne s'exécute alors que lorsqu'un de ces presets est actif. Quand l'interrupteur est désactivé, le script indique "S'applique à tous les presets de prompt". Quand il est activé, choisis au moins un preset.
- Depuis le preset : ouvre le preset et va dans sa section **Regex**. Son encadré **Scripts regex** liste les scripts liés à ce preset. Clique sur **Créer une regex** pour créer un script lié dès le départ à ce preset, sur **Import** (importer) pour lier tous les scripts d'un fichier de regex, ou utilise **Ajouter un script existant** pour en lier un que tu possèdes déjà. Les scripts importés sont placés dans un dossier au nom du preset, dans **Presets → Regexes**.

Lier un script global à un preset l'empêche de s'exécuter avec les autres presets. La même section contient le réglage **Mode par défaut des regex à portée limitée** du preset ; voir [Presets](../prompts/presets.md).

<a id="import-and-replace-scripts"></a>

## Importer et remplacer des scripts

<a id="import-from-sillytavern"></a>

### Importer depuis SillyTavern

Marinara lit les scripts regex intégrés à une fiche de personnage SillyTavern. Quand tu importes une fiche, une section **Imported regex scripts** (scripts regex importés) propose deux choix :

- **Character only** (par défaut) : les scripts restent limités à ce personnage.
- **Global** : Les scripts vont dans **Presets → Regexes** et peuvent s'exécuter dans plusieurs chats.

Ce choix apparaît dans la fenêtre d'import d'un personnage seul et dans l'import groupé **Import from SillyTavern folder** (importer depuis un dossier SillyTavern). Marinara ignore les scripts dont le motif est vide ou invalide, ainsi que ceux qui ne s'appliquent qu'aux commandes slash, à World Info ou au raisonnement. Pour importer un simple fichier JSON de scripts, clique sur **Import / Export** (importer / exporter) dans **Regexes**, puis sur **Import**. Voir [Importer depuis SillyTavern](../data/importing-from-sillytavern.md).

Un preset SillyTavern peut aussi apporter ses propres scripts regex. Quand tu [importes le preset](../data/importing-from-sillytavern.md), ses scripts lui sont liés : ils ne s'exécutent donc que lorsque tu utilises ce preset. Chaque script reste activé ou désactivé, comme dans le fichier. Les scripts sont placés dans un dossier au nom du preset, dans **Presets → Regexes**. Utilise l'interrupteur du dossier pour les mettre en pause ou les réactiver tous ensemble.

**Export regexes to JSON**, dans **More actions** (**…**), enregistre tous les scripts globaux dans un seul fichier. Pour n'en enregistrer que certains, clique sur **Import / Export**, puis sur **Export** (exporter), ou utilise **Export** pendant la sélection. Un export de regex en JSON conserve les réglages de chaque script. Utilise **Export profile** avec **Marinara native** pour conserver aussi le classement par dossier et les réglages de pause. Voir [Exporter un profil](../data/backup-and-restore.md#export-a-profile). Les scripts que tu importes dans **Regexes** apparaissent au premier niveau. Déplace-les dans un dossier après l'import.

### Remplacer un ensemble de scripts regex

1. Dans **Presets → Regexes**, ouvre **More actions** (**…**) et choisis **Select regex scripts** (sélectionner des scripts regex).
2. Coche les entrées de l'ancien ensemble. **Select all** (tout sélectionner) sélectionne toute la bibliothèque, y compris les scripts dans les dossiers repliés.
3. Clique sur **Delete** (supprimer) dans la barre d'actions. Marinara demande une confirmation. Pour garder une copie, clique sur **Export** (exporter) avant de supprimer.
4. Importe l'ensemble à jour.
5. Si tu utilises un dossier pour l'ensemble, déplace les nouveaux scripts dans ce dossier.

Les suppressions qui échouent restent sélectionnées pour que tu puisses réessayer. Les scripts non sélectionnés restent en place. Pour exécuter les nouveaux scripts uniquement avec certains presets de prompt, voir [Limiter un script à des presets de prompt](#limit-a-script-to-prompt-presets).

<a id="safety-and-performance"></a>

## Sécurité et performances

Certains motifs sont rapides sur la plupart des textes, mais peuvent chercher pendant plusieurs minutes sur d'autres. Marinara reconnaît les plus courants à leur forme et les exécute avec une limite de durée, pour qu'ils ne figent pas l'application. Un motif lent qui n'est pas reconnu n'a pas de limite dans le chat. Pendant que tu modifies un motif soumis à cette limite, cette ligne s'affiche sous **Find pattern (regex)** :

```text
This regex can take long on some texts. Marinara then stops it and shows the text without it.
```

C'est une indication, pas une erreur. Tu peux enregistrer le script, et il s'exécute.

### Quand une regex prend trop de temps

- **Dans le chat** : Marinara arrête la regex au bout d'une seconde environ et affiche le message sans l'appliquer. Tes autres scripts modifient quand même ce message. La première fois, une courte notification nomme le script. Si cela se répète, le script reste inactif jusqu'à ce que tu recharges la page ou que tu changes son motif ou ses drapeaux.
- **Dans le texte que reçoit le modèle** : le script est ignoré uniquement pour le message concerné. Si un motif avec l'indication ci-dessus prend trop de temps à plusieurs reprises dans un même prompt, il est aussi ignoré pour les messages plus anciens.

Un script arrêté dans le chat porte l'étiquette grise **Took too long**. Tu la vois dans **Presets → Regexes**, dans la liste de scripts du personnage ou du preset, et sous le motif dans l'éditeur. L'étiquette disparaît quand tu recharges la page ou que tu changes le motif ou les drapeaux.

### Rendre une regex plus rapide

Ouvre le script et colle dans **Live test** le message qui prend trop de temps. Modifie le motif jusqu'à ce que **Result:** soit correct et que **Took too long** ne revienne plus. Ces formes causent la plupart des problèmes. Un joker est ici un élément comme `.*`, `\s*` ou `\w+`.

| Forme | Exemple | Ce qui aide |
| --- | --- | --- |
| Un groupe répété à l'intérieur d'un autre | `(a+)+` | Ne répète qu'une fois : `(a+)`. Garde les parenthèses si le remplacement utilise `$1` |
| Deux jokers à la suite | `\s*\w*` | Retires-en un |
| Trois jokers ou plus, même séparés par du texte | `<b>.*<i>.*<u>.*` | Écris `[^<]*` à la place de `.*`, pour que chaque partie s'arrête au prochain `<` |
| Plus de 1 000 caractères | | Répartis le motif en plusieurs scripts |

<a id="older-scripts-and-messages"></a>

## Anciens scripts et messages

- Scripts que Marinara jugeait dangereux : les anciennes versions conservaient certains scripts importés, mais ne les exécutaient jamais. Ils s'exécutent maintenant, avec la limite de durée décrite plus haut. Désactive ceux dont tu ne veux pas.
- **Retirer de** dans les anciens imports : les scripts importés avant l'ajout de **Retirer de** utilisent **Résultat entier**. Si l'un d'eux retire trop de texte, importe-le à nouveau ou passe-le sur **Texte correspondant**.
- Anciens messages que tu as envoyés : certains de tes anciens messages ont déjà les modifications des scripts **Affichage uniquement** et **Les deux** inscrites dans le texte enregistré. Ces messages s'affichent tels qu'ils ont été enregistrés, pour ne pas appliquer un script deux fois.

## Guides associés

- [Macros](../prompts/macros.md)
- [Créer et modifier des personnages](../characters/creating-and-editing-characters.md)
- [Importer depuis SillyTavern](../data/importing-from-sillytavern.md)
