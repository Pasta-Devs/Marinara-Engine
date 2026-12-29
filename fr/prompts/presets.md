# Éditeur de presets et gestionnaire de prompts

Un preset est un plan enregistré du prompt, le texte que Marinara envoie au modèle pour chaque réponse. Il décide de ce qui y entre, et dans quel ordre : tes instructions, la fiche de personnage, ton persona, l'historique du chat, les entrées de lorebook et plus encore. Sers-toi du **Preset Editor** (éditeur de presets) pour en construire un, puis attribue-le à un chat.

Les presets construisent le prompt dans les chats **Roleplay**. Les chats **Conversation** et **Game** utilisent plutôt un seul champ de prompt (voir [Les chats Conversation et Game](#conversation-and-game-chats)). Les presets ne demandent aucune clé API (un code secret, un peu comme un mot de passe), mais il te faut quand même un compte opérationnel pour envoyer le prompt. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

## Attribuer un preset à un chat

Un preset ne fait rien tant qu'un chat ne l'utilise pas. Dans un chat **Roleplay**, tu peux attribuer un preset à l'un des deux endroits suivants. Pour créer le tien, voir [Créer un preset](#create-a-preset).

Depuis le panneau **Presets** :

1. Ouvre le chat.
2. Dans le panneau **Presets**, repère une ligne de preset. Sur un ordinateur, passe le pointeur sur la ligne pour afficher ses boutons.
3. Clique sur le bouton de chat avec un plus (**Add … to the active chat**, ajouter au chat actif). Une coche indique que le preset est utilisé. Clique sur la coche pour annuler l'attribution.

Depuis **Chat Settings** (réglages du chat) :

1. Ouvre le chat, puis **Chat Settings**.
2. Repère **Prompt Preset** (preset de prompt) et choisis un preset dans le menu déroulant.

Si le preset a des variables, la fenêtre **Configure Preset Variables** (configurer les variables de preset) s'ouvre. Voir [Variables de preset](preset-variables.md). Passer à un autre preset efface les choix de variables faits auparavant.

<a id="create-a-preset"></a>

## Créer un preset

1. Ouvre le panneau **Presets** depuis la barre du haut.
2. Clique sur **Add** (ajouter, l'icône plus). La fenêtre **Créer un preset** s'ouvre.
3. Saisis un **Name** (nom). Ce champ est obligatoire. Ajoute une **Description** si tu veux.
4. Clique sur **Create** (créer). Le preset s'ouvre dans le **Preset Editor**.
5. Construis le prompt dans l'onglet **Sections**.
6. Si tu as modifié quelque chose dans les autres onglets, clique sur **Save** (enregistrer) en haut à droite.

L'onglet **Sections** s'enregistre tout seul : les sections, les groupes et les variables sont enregistrés à mesure que tu les modifies. Dans les autres onglets, clique sur **Save** après une modification. **Revert** (annuler) revient au dernier enregistrement. Si tu quittes l'éditeur avec des modifications non enregistrées, Marinara les enregistre.

Pour exporter un preset, clique sur **More** (plus, les trois points) dans la barre du haut, puis sur **Export preset** (exporter le preset). Marinara te demande d'abord d'enregistrer si des modifications sont en attente. Pour le supprimer, clique sur **More**, puis sur **Delete preset** (supprimer le preset).

## Le panneau Presets

Le panneau comporte quatre onglets : **Prompts**, **Regexes**, **Tools** (outils) et **Profiles** (profils). Chaque onglet présente la même rangée de boutons en haut et un champ de recherche. Dans **Prompts**, utilise **Add** pour créer un preset, ou **Import / Export** (importer / exporter) pour charger un fichier `.json` ou `.zip` ou enregistrer des presets sous forme de fichiers. Pour en déplacer, en exporter ou en supprimer plusieurs à la fois, clique sur **More actions** (plus d'actions, les trois points à côté du champ de recherche), puis sur **Select presets** (sélectionner des presets). **Select all** (tout sélectionner) coche tous les presets affichés par la recherche. L'onglet **Regexes** contient tes scripts regex. Voir [Scripts regex](../extending/regex-scripts.md#manage-your-scripts). L'onglet **Tools** contient tes outils personnalisés. Voir [Outils personnalisés](../extending/custom-tools.md). L'onglet **Profiles** contient tes profils de réglages de chat. Voir [Profils de réglages](../chats/settings-profiles.md#the-profiles-tab).

- **Search presets** filtre la liste.
- Le menu de tri propose **Ordre manuel**, **A-Z**, **Z-A**, **Plus récents**, **Plus anciens**, **Le plus de tokens** et **Le moins de tokens**. La taille ne compte que le texte des sections activées, c'est-à-dire ce que le preset envoie toujours. Les sections à marqueur, comme le personnage, le lorebook et l'historique du chat, sont remplies pour chaque chat et ne sont pas comptées. Chaque ligne affiche l'estimation. Avec **Ordre manuel**, fais glisser une ligne, ou appuie sur <kbd>Alt</kbd>+<kbd>Up</kbd> ou <kbd>Alt</kbd>+<kbd>Down</kbd> sur une ligne sélectionnée. Sur un écran tactile, appuie longuement sur une ligne pour la saisir.
- **New Folder** regroupe des presets. Fais glisser un preset sur un dossier, et double-clique ou double-tape sur un dossier pour le renommer. Un dossier peut contenir d'autres dossiers : voir [Sous-dossiers](../characters/library-organization.md#folders-inside-folders).

Chaque ligne affiche le nom, le format d'encapsulation, le nombre de sections et l'auteur. Un badge **DEFAULT** signale le preset par défaut, marqué d'une étoile. Clique sur une ligne pour l'ouvrir.

### Faire flotter le panneau Presets (ordinateur)

Clique sur **Float Presets** (faire flotter Presets) dans l'en-tête du panneau (le bouton image dans l'image), ou tire fermement sur l'en-tête, pour ouvrir le panneau dans sa propre fenêtre à côté de ton travail. Quand la fenêtre est large, elle affiche les lignes de la liste de chaque onglet sur deux colonnes, et sur trois dans une fenêtre très large. Le déplacement, l'ancrage et la fermeture fonctionnent comme pour Settings : voir [Faire flotter un panneau à côté de ton travail](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Les onglets du Preset Editor

| Onglet | Ce qu'il contient |
| --- | --- |
| **Overview** (vue d'ensemble) | Le nom, l'auteur, la description, l'image et le format d'encapsulation. |
| **Parameters** (paramètres) | Les réglages de génération de départ. Voir [Paramètres de génération](generation-parameters.md). |
| **Sections** | La structure du prompt, bâtie à partir de blocs et de marqueurs. |
| **Prompts** | Les prompts de mode des chats Conversation et Game. |
| **Regex** | Les scripts regex liés à ce preset et le réglage **Scoped regex default** (mode par défaut des regex à portée limitée). Voir [Scripts regex](../extending/regex-scripts.md). |

### Onglet Overview

- **Name** est le titre affiché dans le panneau **Presets**.
- **Description** est un court résumé.
- **Wrap Format** (format d'encapsulation) règle la mise en forme des sections (voir [Formats d'encapsulation](#wrap-formats)).
- **Author** (auteur) est un nom de créateur facultatif, utile quand tu partages un preset.

Deux cartes en lecture seule affichent le nombre de **Sections** et de **Groups** (groupes).

### Onglet Prompts

- **Conversation Mode** est un champ de texte pour le prompt Conversation de ce preset. Laisse-le vide pour utiliser le prompt intégré.
- **Roleplay Mode** n'est pas modifiable ici. Le Roleplay utilise le prompt assemblé à partir de tes **Sections**.
- **Game Mode** est un champ de texte pour le prompt Game de ce preset. Laisse-le vide pour utiliser le prompt intégré.

<a id="game-story-settings"></a>

#### Réglages d'histoire du jeu

Un preset peut apporter un style d'histoire, un niveau de violence et des limites de contenu au Game Mode, pour t'éviter de les définir à chaque partie. Voir [Style de l'histoire, violence et limites de contenu](../game/story-settings.md#story-style-violence-and-content-boundaries).

1. Dans l'onglet **Prompts**, sous **Game story settings** (réglages d'histoire du jeu), active **Bring story settings to games that use this preset** (appliquer les réglages d'histoire aux parties qui utilisent ce preset).
2. Choisis un **Story style** (style de l'histoire) et un niveau de **Violence**. **Follow rating** (suivre la classification) conserve pour chaque partie le niveau de violence par défaut de sa classification.
3. Facultatif : saisis des **Content boundaries** (limites de contenu), une par ligne.
4. Clique sur **Save**.

Quand tu choisis ce preset pour une partie, dans l'assistant de configuration ou dans **Chat Settings → Prompt Preset** (réglages du chat → preset de prompt), la partie adopte le style d'histoire et la violence du preset. Les limites du preset s'ajoutent à celles que la partie a déjà, sans supprimer aucune de ses propres limites. Les modifications ultérieures du preset ne changent pas les parties qui l'ont déjà choisi. Le réglage est conservé lorsque tu dupliques, exportes ou importes le preset.

<a id="edit-marinaras-universal-preset"></a>

## Modifier le Marinara's Universal Preset

Le **Marinara's Universal Preset** est le preset intégré, signalé par la mention **Built-in** dans le panneau **Presets**. Ouvre-le et modifie-le comme n'importe quel autre preset. Tes modifications sont conservées quand tu mets Marinara à jour.

Pour annuler tes modifications, rétablis la version intégrée :

1. Ouvre le preset et clique sur **More** (les trois points) dans la barre du haut. Dès que le preset diffère de la version intégrée, le menu contient **Restore defaults** (rétablir les valeurs par défaut).
2. Clique sur **Restore defaults**, puis une nouvelle fois sur **Restore defaults** pour confirmer. Tes modifications du preset, enregistrées ou non, sont remplacées.

Supprimer le preset depuis le panneau **Presets** rétablit aussi ses valeurs par défaut au lieu de le retirer, si bien que les chats qui l'utilisent le gardent.

Quand une mise à jour apporte une nouvelle version du preset, Marinara ne l'applique que si tu n'as pas modifié le preset. Si tu l'as modifié, tes modifications sont conservées, et **Rétablir les valeurs par défaut** remplace ton preset par la nouvelle version.

Le preset fournit le texte du prompt, mais aucun paramètre de génération, si bien que son onglet **Parameters** n'a aucun réglage. Ses anciens réglages enregistrés d'échantillonnage, de raisonnement, de mise en forme et de tokens sont ignorés : ce sont les réglages de ton modèle, les remplacements du chat et les valeurs par défaut de l'application qui s'appliquent.

<a id="sections-and-markers"></a>

## Sections et marqueurs

L'onglet **Sections** est l'endroit où tu construis le prompt. Les sections s'assemblent de haut en bas.

1. Clique sur **Add Section** (ajouter une section).
2. Choisis **Prompt Block** (bloc de prompt), un marqueur ou une section d'agent. La liste est regroupée selon ce qu'une section insère, et le champ de recherche en trouve une par son nom ou sa description. **In preset** (dans le preset) montre ce que le preset contient déjà.

Un **Prompt Block** est un texte que tu écris : instructions système, règles de ton, tout ce que tu veux voir dans chaque prompt. Un marqueur n'a pas de texte propre. Marinara le remplit avec le contenu réel du chat au moment d'envoyer le prompt.

| Marqueur | Ce qu'il insère |
| --- | --- |
| **Character Info** | Les détails de la fiche de personnage active. |
| **Persona** | Les détails de ton persona actif. |
| **Chat History** | Les messages du chat. |
| **Recent History** (historique récent) | Les messages les plus récents du chat, tirés de **Chat History**. Voir [Scinder l'historique avec Recent History](#split-the-history-with-recent-history). |
| **Chat Summary** | Le résumé compilé du chat. |
| **Older Summaries** (résumés plus anciens) | Les résumés plus anciens que **Semantic retrieval** rappelle pour une réponse, tirés de **Chat Summary**. Voir [Déplacer les résumés rappelés avec Older Summaries](#move-recalled-summaries-with-older-summaries). |
| **Dialogue Examples** | Les exemples de dialogue du personnage. |
| **Lorebook Marker (All)** | Toutes les entrées de lorebook actives. |
| **Lorebook Marker (Before)** | Les entrées de lorebook réglées pour s'insérer avant. |
| **Lorebook Marker (After)** | Les entrées de lorebook réglées pour s'insérer après. |
| **Memory Recall** | Les souvenirs que [Memory Recall](../agents/memory.md) retrouve pour chaque réponse. Sans ce marqueur, ils sont placés juste avant l'historique du chat. |

Une ligne de marqueur affiche un badge **MARKER**. Tu ne peux pas écrire dans la plupart des marqueurs. Utilise **Lorebook Marker (All)**, sauf si tu veux répartir les entrées de lorebook entre avant et après.

Cinq marqueurs plus rares :

- **Current Scene Summary** (résumé de la scène en cours) et **Recalled Scenes** (scènes rappelées) placent les résumés produits par Advanced Memory Recall. Sans marqueur **Recalled Scenes**, ils apparaissent avant l'historique du chat. Voir [Advanced Memory Recall](../agents/advanced-memory.md#preset-placement).
- Le marqueur **Profils publics des autres** place les images publiques des autres personnages dans un chat de groupe Individual en Roleplay où **Profils publics des autres** est activé. Mets-le à côté de **Character Info** ou **Persona** pour garder les descriptions des personnages ensemble. Sans ce marqueur, ou s'il est masqué, elles viennent juste après le premier message système. Voir [Chats de groupe et conversations de groupe](../chats/group-chats.md).
- **Current Wardrobe** (garde-robe actuelle) place la note qui indique ce que chaque personnage porte dans ce chat. Sans ce marqueur, elle vient juste après l'historique du chat. Masque le marqueur pour omettre la note. Voir [Créer et modifier des personnages](../characters/creating-and-editing-characters.md).
- Le marqueur **Fiches par macro d'ID** place les fiches de personnage que tu ajoutes à un prompt en tapant l'identifiant de fiche d'un personnage entre doubles accolades. Sans ce marqueur, elles vont à l'emplacement par défaut. Voir [Macros de prompt](macros.md).

Sans marqueur **Dialogue Examples** activé, les exemples de dialogue non vides sont ajoutés à **Character Info**, après le scénario, dans le format d'encapsulation du preset. Ajoute le marqueur pour choisir leur emplacement. Marinara ne les inclut jamais deux fois.

Si ton chat a des lorebooks actifs mais que le preset n'a aucun marqueur de lorebook, un avertissement indique : "Add a lorebook marker when this preset should receive active lorebook entries." Ajoutes-en un pour que les entrées parviennent au modèle. Voir [Vue d'ensemble des lorebooks](../lorebooks/overview.md).

Si tu as des agents personnalisés avec l'option "inject as section" activée, le menu d'ajout affiche **Agent Sections** (sections d'agent). Chacune insère la dernière sortie de son agent, et tu peux ajouter tes propres instructions autour.

### Modifier une section

1. Clique sur le nom ou sur la flèche d'une section pour la déplier.
2. Change son **Name** ou son rôle (**System**, **User** ou **Assistant**).
3. Pour un **Prompt Block**, modifie le texte. Il accepte les [macros](macros.md), des espaces réservés que Marinara remplace par du vrai texte.

Chaque modification s'enregistre toute seule.

Les contrôles de la ligne :

- **Duplicate** (dupliquer) copie la section.
- L'icône en forme d'œil l'active ou la désactive.
- **Delete** (supprimer) la supprime.
- Pour réordonner, fais glisser la poignée, utilise les flèches haut et bas, ou fais un appui long sur un écran tactile.

### Groupes

Un groupe réunit plusieurs sections dans un même conteneur.

1. Dans l'onglet **Sections**, clique sur **Groups**, puis sur **New Group** (nouveau groupe).
2. Clique sur le nom du groupe pour le renommer.
3. Déplie une section et choisis le groupe dans son menu déroulant **Group**.

Avec **XML**, un groupe devient une seule balise parente. Avec **Markdown**, il devient un seul titre. Les sections d'un même groupe qui ne sont pas côte à côte reçoivent chacune leur propre balise ou titre. Supprimer un groupe ne supprime pas ses sections. Les sections restent, mais elles n'appartiennent plus à un groupe.

### Position et profondeur

Chaque section a un réglage **Position** dans son éditeur.

- **Ordered (in sequence)** place la section là où elle se trouve dans la liste. C'est le choix habituel.
- **Depth (from end of chat)** la place un certain nombre de messages avant la fin du chat, selon le nombre **Depth** (profondeur). Une profondeur de 0 la place après le dernier message. Sers-t'en pour les rappels que le modèle doit voir près des messages les plus récents.

<a id="wrap-formats"></a>

## Formats d'encapsulation

Le réglage **Wrap Format** de l'onglet **Overview** détermine la façon dont chaque section est encapsulée.

| Format | Résultat |
| --- | --- |
| **XML** | Chaque section est entourée de balises. Les groupes deviennent des balises parentes. C'est la valeur par défaut. |
| **Markdown** | Chaque section reçoit un titre. Les groupes deviennent des titres de niveau supérieur. |
| **None** | Aucune encapsulation. Le contenu part tel qu'il est écrit. |

XML convient à la plupart des modèles. N'essaie les autres que si un modèle répond mieux sans balises.

Pour envoyer un seul **Bloc de prompt** sans sa balise ni son titre, déplie-le et active **Envoyer sans encadrement**. La balise d'un groupe peut quand même l'entourer : retire aussi le bloc de son groupe pour l'envoyer sans aucune balise ni aucun titre. Les marqueurs gardent toujours leur encapsulation, et l'interrupteur est masqué quand le format est **None**.

<a id="conversation-and-game-chats"></a>

## Les chats Conversation et Game

Ces chats ne construisent pas de prompt à partir des Sections. Ils utilisent un seul prompt de mode. Dans **Chat Settings**, la section **Prompt Preset** a un menu déroulant **Prompt source** (source du prompt) qui liste tes presets. Il démarre sur **Default conversation prompt** ou **Default game prompt**, ou indique **No presets available** quand tu n'en as aucun. Quand un chat Conversation est ouvert, le panneau **Presets** n'a pas de bouton pour ajouter un preset au chat.

Sous le menu déroulant, un badge indique d'où vient le prompt.

| Badge | Signification |
| --- | --- |
| **Default** | Le prompt intégré. |
| **Preset** | Le prompt du preset choisi. |
| **Style** | Le prompt du style de prompt du GM (le maître du jeu) sélectionné. Chats Game uniquement. |
| **Personnalisé** | Une modification locale, pour ce chat uniquement. Elle l'emporte sur toutes les autres. |

Le champ de texte montre le prompt utilisé. Modifie-le pour créer une copie locale au chat. Si ton texte correspond exactement au preset ou au prompt par défaut, Marinara considère qu'il n'est pas personnalisé. Tant qu'une modification personnalisée existe, une icône de réinitialisation apparaît (infobulle **Reset to default prompt**).

Les chats Game ajoutent d'autres contrôles. **Style de l'histoire**, **Violence**, **Limites de contenu** et **Règles de classification** définissent ce que l'histoire de la partie peut contenir. Voir [Les modifier pendant une partie](../game/story-settings.md#change-them-during-a-game). Deux autres contrôles façonnent le prompt. **Style de prompt du GM** ne remplace que le prompt Game, et une modification locale au chat l'emporte toujours. Le champ **Instructions supplémentaires** ajoute du texte au prompt Game, jusqu'à 2 000 caractères, par exemple "Écris dans le style de Terry Pratchett."

<a id="order-sections-for-prompt-caching"></a>

## Ordonner les sections pour la mise en cache des prompts

La mise en cache du prompt permet à un service de réutiliser le début d'un prompt qu'il a déjà lu, pour que les longs chats coûtent moins cher et répondent plus vite. Le service ne réutilise le prompt que jusqu'au premier texte qui a changé depuis le dernier message. Garde donc les textes stables vers le début et place les textes qui changent souvent vers la fin du prompt. La facturation et la longueur minimale mise en cache dépendent du fournisseur et du modèle.

Textes qui changent souvent d'un message à l'autre :

- **Souvenirs rappelés.** Par défaut, ils sont placés avant l'historique du chat : quand ils changent, le service ne peut donc pas réutiliser l'historique en cache. Pour choisir leur emplacement, ajoute un marqueur **Memory Recall** au preset. Fais-le glisser sous **Historique du chat**, ou règle sa **Position** sur **Profondeur (depuis la fin du chat)** pour le placer dans l'historique. Les souvenirs lus avant l'histoire orientent davantage les réponses vers leur contenu : leur emplacement par défaut reste donc avant l'historique.
- **Résumés rappelés.** Les résumés que **Semantic retrieval** rappelle changent de la même façon. Un marqueur **Older Summaries** les déplace sous l'historique. Voir [Déplacer les résumés rappelés avec Older Summaries](#move-recalled-summaries-with-older-summaries).
- **Détails qui changent pendant l'histoire**, comme les entrées de lorebook ou les sections d'agents. Place-les entre **Historique du chat** et **Recent History**. Voir [Séparer l'historique avec Recent History](#split-the-history-with-recent-history).
- **Blocs de décision et variables de preset.** Un changement de branche de décision, ou de valeur d'une variable modifiée par une décision, interrompt la réutilisation à partir de cet endroit. Une partie antérieure inchangée reste réutilisable. Voir [Blocs de décision et mise en cache du prompt](#decision-blocks-and-prompt-caching).
- **Historique du chat tronqué.** Quand **Limiter les messages du contexte** supprime le plus ancien message à chaque tour, le début de l'historique change à chaque tour. Voir [Retirer les anciens messages par étapes](generation-parameters.md#drop-old-messages-in-steps).

Sur un compte Anthropic direct avec **Activer la mise en cache du prompt** activé, Marinara marque la fin du prompt système et un message du chat situé à **Profondeur du cache** messages du plus récent (5 par défaut). Un changement avant l'historique peut invalider la limite du système et l'historique qui suit. Un changement après la limite marquée dans l'historique peut préserver la partie en cache. Voir les guides actuels des fournisseurs : [mise en cache du prompt Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) ou [mise en cache du prompt OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching).

<a id="decision-blocks-and-prompt-caching"></a>

### Blocs de décision et cache de prompts

Une section peut contenir un bloc de décision, `{{#if decision:"..."}}`, pour que cette partie ne soit envoyée que si un énoncé sur le chat est vrai. Voir [Interroger le modèle de décision](conditional-prompts.md#asking-the-decision-model).

Place les blocs de décision qui changent souvent vers la fin du prompt, par exemple dans les instructions après l'historique ou dans une note de l'auteur à faible profondeur. Ne garde une décision vers le début que si sa réponse change rarement. Les options des variables de preset fonctionnent de la même façon, car leur texte est inséré là où se trouve `{{name}}`. Le cache de réponses propre à Marinara, qui réutilise les réponses aux décisions lors d'une régénération, est distinct du cache de prompt du fournisseur. Voir [Réutilisation des réponses](conditional-prompts.md#answer-reuse).

Les énoncés des sections et des groupes désactivés ne sont jamais interrogés et ne comptent pas dans **Decision statements per turn** (énoncés de décision par tour).

## Vérifier ce que l'IA a reçu

**Peek Prompt** montre le prompt entièrement assemblé pour un message. C'est le moyen le plus rapide de comprendre une réponse étrange. Voir [Peek Prompt : voir ce que l'IA a reçu](../chats/peek-prompt.md).

<a id="split-the-history-with-recent-history"></a>

## Scinder l'historique avec Recent History

**Historique récent** insère les messages les plus récents du chat à sa position dans la liste, et **Historique du chat** insère les plus anciens. Les sections que tu places entre les deux marqueurs s'insèrent entre les anciens messages et les plus récents. Sers-t'en pour les détails qui changent au fil de l'histoire, comme le lieu de la scène ou les personnes présentes. Les détails qui ne changent jamais restent au-dessus de **Historique du chat**.

1. Dans l'onglet **Sections**, clique sur **Add Section**, puis sur **Recent History**. Le marqueur est placé juste après **Chat History**.
2. Déplie-le et règle **Recent messages** (messages récents). La valeur par défaut est 4.
3. Fais glisser les sections qui changent, comme un **Lorebook Marker** ou une section d'agent, entre **Chat History** et **Recent History**.

Cela aide de deux façons. Le modèle lit les détails qui changent près des messages les plus récents, ce qui l'aide à les garder en tête. Les anciens messages restent identiques d'un message à l'autre, ce qui permet à un service avec mise en cache des prompts de les réutiliser. Avec Claude et la mise en cache activée, le point de cache de l'historique se place à la fin des anciens messages.

- **Max messages** (nombre maximal de messages) dans **Chat History** compte les deux parties ensemble. Laisse ce champ vide pour envoyer tous les messages.
- S'il y a moins de messages que la valeur de **Recent messages**, ils vont tous dans **Recent History**.
- Une section avec **Profondeur (depuis la fin du chat)** compte uniquement les messages du chat. Une profondeur supérieure à **Recent messages** place la section parmi les anciens messages et empêche le cache de les réutiliser.
- Sans **Chat History**, **Recent History** envoie tout l'historique. Un marqueur **Recent History** au-dessus de **Chat History**, ou un deuxième marqueur de ce type, n'envoie rien. La ligne affiche un avertissement dans chaque cas.
- Avec **XML**, les anciens messages sont encapsulés dans `<chat_history>`, les plus récents dans `<recent_history>`, et le dernier message dans `<last_message>`.
- Les anciennes versions de Marinara ne connaissent pas **Recent History** et peuvent refuser un preset qui en contient un lors de l'import.

<a id="move-recalled-summaries-with-older-summaries"></a>

## Déplacer les résumés rappelés avec Older Summaries

Dans un long chat Roleplay avec le réglage **Récupération sémantique** activé, une réponse reçoit les résumés les plus récents, ainsi que des résumés plus anciens qui correspondent à ce qui se passe maintenant. Sans ce marqueur, **Résumé du chat** contient les deux. Avec lui, **Résumé du chat** garde les résumés récents et le marqueur **Résumés plus anciens** insère les résumés rappelés à sa position. Voir [Semantic retrieval](../agents/memory.md#semantic-retrieval).

Cet ordre fonctionne bien :

1. **Résumé du chat** : les résumés récents, juste avant les messages qui les suivent.
2. **Chat History** : les anciens messages.
3. **Résumés plus anciens** : les résumés plus anciens qui correspondent à ce qui se passe maintenant.
4. Les marqueurs de lorebook et les autres sections qui changent.
5. **Recent History** : les messages les plus récents.

Les résumés rappelés peuvent changer à chaque message. Sous **Chat History**, ils n'empêchent plus de mettre l'historique en cache.

Pour l'ajouter, clique sur **Add Section**, puis sur **Older Summaries**. Le marqueur est placé juste avant **Recent History**. Sans **Recent History**, il se place juste après **Chat Summary**, et tu peux le faire glisser plus bas.

- Le nombre de résumés récents et rappelés vient des curseurs sous **Semantic retrieval** dans le panneau **Chat Summary** du chat.
- Avec **Semantic retrieval** désactivé, ou sans source d'embeddings, tous les résumés restent dans **Chat Summary** et le marqueur n'envoie rien.
- Avec le marqueur masqué, les résumés rappelés retournent dans **Chat Summary**.
- Avec Advanced Memory activé, le marqueur n'envoie rien, car Advanced Memory place lui-même les résumés.
- Seul le premier marqueur **Older Summaries** d'un preset est utilisé.
- **Peek Prompt** montre où est allé chaque résumé, avec le badge **Exact Text Model Request**. Son **Live Preview** ne rappelle rien : tous les résumés y sont donc dans **Chat Summary**.
- Les anciennes versions de Marinara ne connaissent pas **Older Summaries** et peuvent refuser un preset qui en contient un lors de l'import.

## Guides associés

- [Variables de preset](preset-variables.md)
- [Macros de prompt](macros.md)
- [Paramètres de génération](generation-parameters.md)
- [Profils de réglages](../chats/settings-profiles.md)
- [Vue d'ensemble des Chat Settings](../chats/chat-settings.md)
- [Peek Prompt : voir ce que l'IA a reçu](../chats/peek-prompt.md)
