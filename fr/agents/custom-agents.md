# Créer des agents personnalisés

Un agent personnalisé est un assistant que tu écris toi-même : tes propres instructions, le moment où il s'exécute et ce qu'il a le droit de modifier. Construis-en un quand aucun [agent téléchargeable](built-in-agents.md) ne fait ce que tu veux. Si un agent installé s'en approche, passe le pointeur sur sa carte dans le panneau **Agents** et clique sur **Copy agent** (copier l'agent) pour en obtenir une copie modifiable.

Avant de commencer : lis [Agents : des aides IA pour tes chats](agents-overview.md). Construire un agent ne le fait pas tourner. Tu l'ajoutes ensuite à un chat. Les agents personnalisés fonctionnent dans tous les modes de chat.

## Créer un agent personnalisé

1. Ouvre le panneau **Agents**.
2. Clique sur **Add** (ajouter), l'icône plus, près du haut. L'éditeur d'agent pleine page s'ouvre.
3. Saisis un nom dans le champ de titre, par exemple `Weather Reporter`.
4. Remplis **Description** et **Author** (auteur).
5. Choisis une **Pipeline phase** (phase du pipeline). Voir [Pipeline phase](#pipeline-phase).
6. Active les pouvoirs dont il a besoin sous **Custom agent abilities** (capacités des agents personnalisés).
7. Choisis un **Result type** (type de résultat) qui correspond à ce que l'agent produit. Dans le doute, choisis **Context injection**. Il ne demande aucune capacité ni aucun format de sortie strict.
8. Rédige ses instructions sous **Prompt template** (modèle de prompt).
9. Clique sur **Save** (enregistrer) dans la barre du haut. Un badge vert **Saved** apparaît.

L'agent apparaît maintenant dans la section **Custom agents** du panneau **Agents**. Pour t'en servir, ouvre un chat, va dans **Chat settings** (réglages du chat), active **Enable agents** (activer les agents) et ajoute l'agent depuis **Custom agents**.

## Pipeline phase

**Pipeline phase** détermine le moment où l'agent tourne.

- **Pre-generation** : avant la réponse. Il peut ajouter du contexte ou modifier le prompt.
- **Parallel** : en même temps que la réponse. Il ne voit pas la réponse terminée.
- **Post-processing** : après la réponse. Il peut lire la réponse et, pour certains types de résultat, la modifier.

Certains types de résultat imposent une phase. Avec **Text rewrite**, la phase bascule sur **Post-processing**. Avec **Prompt patch** et **Character activity**, elle bascule sur **Pre-generation**.

Les agents en Post-processing disposent aussi d'une section **Turn data access** (accès aux données du tour) avec deux interrupteurs, **Pre-generation injections** (injections de pré-génération) et **Parallel agent results** (résultats des agents parallèles). Active-les pour que l'agent puisse lire ce que les autres agents ont produit pendant le même tour.

## Custom agent abilities

Les capacités sont des pouvoirs que tu actives toi-même. Chacune reste bloquée tant que tu n'as pas activé son interrupteur.

- **Create lorebooks** (Créer des lorebooks) : créer un nouveau lorebook produit par l'agent quand sa sortie de lore n'a pas de cible.
- **Edit lorebooks** (Modifier les lorebooks) : écrire des entrées de lorebook ou renvoyer des résultats de mise à jour de lorebook.
- **Edit chat messages** (Modifier les messages du chat) : remplacer le texte du message généré, ou y ajouter des choix de continuation.
- **Edit trackers** (Modifier les trackers) : mettre à jour l'état des trackers de jeu, de personnage, de persona ou personnalisés.
- **Change frontend styling** (Modifier le style de l'interface) : appliquer un style visuel temporaire pendant la génération.
- **Change chat backgrounds** (Changer les arrière-plans du chat) : changer et enregistrer l'arrière-plan d'un chat.
- **Change character sprites** (Changer les sprites des personnages) : changer les expressions des personnages et des personas affichées dans le chat.
- **Control media playback** (Contrôler la lecture des médias) : piloter Spotify, YouTube ou la musique locale.
- **Control haptic devices** (Contrôler les appareils haptiques) : envoyer des commandes encadrées à un appareil haptique connecté.
- **Edit about me details** (Modifier les détails About me) : modifier le texte About me propre au chat. Les modifications de la fiche publique demandent toujours ton approbation.
- **Trigger image generation** (Déclencher la génération d'images) : envoyer un prompt d'image au générateur d'images.
- **Access vectors and embeddings** (Accéder aux vecteurs et aux embeddings) : utiliser un contexte vectoriel. Les vecteurs permettent à Marinara de rechercher du texte par le sens.
- **Edit the main prompt** (Modifier le prompt principal) : modifier le prompt envoyé au modèle principal.
- **Create character cards** (Créer des fiches de personnage) : proposer une nouvelle fiche de personnage. Elle n'est enregistrée qu'après que tu l'as examinée et acceptée.
- **Choose active chat characters** (Choisir les personnages actifs du chat) : choisir lesquels des personnages rattachés au chat sont activés pour la réponse en cours, en Conversation ou en Roleplay.

Si tu actives **Edit lorebooks**, une section **Lorebook writer** (rédacteur de lorebook) apparaît. Active **Allow lorebook entry writes** (autoriser l'écriture d'entrées de lorebook) et choisis un lorebook dans **Target lorebook** (lorebook cible). L'agent ne peut écrire que dans ce lorebook.

## Result type

**Result type** indique à Marinara comment lire la réponse de l'agent. La plupart des types attendent du JSON, un format de texte écrit avec des accolades et des guillemets. Un type reste grisé tant que tu n'as pas activé la capacité dont il a besoin.

Types qui ne demandent aucune capacité :

- **Context injection** : ajoute du texte avant la génération, ou enregistre une note après. Le plus simple pour commencer.

Types qui demandent **Edit chat messages** :

- **Text rewrite** : remplace le texte du message après la réponse.
- **Interactive choices** : ajoute des choix de continuation au message.

Types qui demandent **Edit trackers** (pour le format exact, voir [Ce qu'un agent tracker peut renvoyer](#what-a-tracker-agent-may-return)) :

- **Character Tracker** : met à jour les personnages présents.
- **Persona Stats** : met à jour les barres d'état et la ligne de statut de ton persona.
- **Custom Tracker** : met à jour les champs de ton tracker personnalisé, par leurs changements ou avec une nouvelle liste complète.
- **Inventory Tracker** : met à jour les monnaies, l'équipement porté et les objets transportés.
- **Game state** : met à jour les données de jeu de type état du monde.

Autres types, chacun avec sa propre capacité :

- **Lorebook update** (Edit lorebooks ou Create lorebooks) : crée ou met à jour des entrées de lorebook.
- **Image prompt** (Trigger image generation) : demande au générateur d'images de dessiner une scène.
- **Prompt patch** (Edit the main prompt) : ajoute, préfixe ou remplace des sections de prompt.
- **Frontend style** (Change frontend styling) : applique un effet de style temporaire.
- **Background change** (Change chat backgrounds) : choisit et enregistre un arrière-plan disponible.
- **Sprite change** (Change character sprites) : change les expressions affichées dans le chat.
- **Spotify control**, **YouTube control**, **Local music control** (Control media playback) : pilotent la lecture.
- **Haptic command** (Control haptic devices) : envoie une commande encadrée à un appareil haptique.
- **About me update** (Edit about me details) : met à jour le texte About me propre au chat et propose des modifications publiques.
- **Character card creation** (Create character cards) : propose une fiche de personnage modifiable, soumise à ton approbation.
- **Character activity** (Choose active chat characters) : sélectionne les fiches de personnage utilisées pour la réponse en cours. L'agent s'exécute alors avant la réponse et doit sélectionner au moins un personnage rattaché au chat.

<a id="what-a-tracker-agent-may-return"></a>

### Ce qu'un agent tracker peut renvoyer

Un agent qui modifie un tracker peut renvoyer seulement ce qui a changé, ou une nouvelle liste complète. Renvoyer les changements est plus court, et l'agent ne peut pas supprimer un champ en l'omettant. Les exemples concernent **Custom Tracker**. Ils partent de trois champs : `Coins` vaut 12, `Torches` vaut 3 et `Reputation` est neutre.

Pour renvoyer des changements, mets les champs modifiés et les nouveaux sous `updates`, et les noms à supprimer sous `removed`. Tu peux utiliser l'un sans l'autre. Cette réponse modifie `Coins`, ajoute `Rations`, supprime `Torches` et laisse `Reputation` tel quel :

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

La forme courte omet `fields` et fait la même chose :

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

Pour remplacer tous les champs, renvoie une liste. Après cette réponse, il ne reste que `Coins` et `Rations`. Une liste vide supprime tous les champs :

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

Quand rien n'a changé, l'agent peut renvoyer `{}`.

- **Noms** : Marinara retrouve un champ par son nom. Les majuscules et les espaces en trop ne comptent pas. Un champ sans nom est ignoré. Une liste complète enregistre chaque nom tel que l'agent l'a écrit, sauf pour un champ qui a un verrou : demande donc les noms exacts.
- **Valeurs** : écris le texte entre guillemets. Un nombre fonctionne avec ou sans : Marinara enregistre `10` comme le texte `"10"`.
- **Verrous** : une valeur [verrouillée](../roleplay/hud-and-trackers.md#lock-mode) reste telle quelle. Ni `removed` ni une liste sans le champ ne la suppriment. C'est pareil pour tous les types de résultat de tracker.
- **Phase** : choisis **Parallel** ou **Post-processing**. Marinara n'enregistre pas le résultat de tracker d'un agent en **Pre-generation**, et l'éditeur affiche une note quand tu combines les deux.
- **Où ça s'affiche** : en Roleplay, ce que l'agent enregistre s'affiche dans le [HUD](../roleplay/hud-and-trackers.md#the-hud-widgets) et entre dans le prompt principal. Tu n'as pas besoin du tracker téléchargeable correspondant. Tu peux y modifier et verrouiller les valeurs. Pour **Persona Stats**, les interrupteurs **Persona fields** de l'agent lui-même décident de ce qui s'affiche tant que l'agent téléchargeable **Persona Stats** est désactivé.

Les autres types fonctionnent de la même façon, avec ces différences :

- **Character Tracker** : la clé est `presentCharacters`. Marinara retrouve un personnage par `characterId`, ou par `name` quand l'agent ne donne pas d'identifiant. Les détails absents de `updates` sont conservés. Une liste complète retire les personnages qu'elle omet. Pour les autres, elle ne garde que les détails qu'elle donne, plus les champs personnalisés et les statistiques. Une liste vide ne change rien.
- **Persona Stats** : les clés sont `stats` pour les barres d'état et `status` pour la ligne de statut. L'agent ne peut changer que la valeur des barres que ton persona possède. Une liste agit comme `updates` : les barres omises restent. Les nouvelles barres et `removed` sont ignorés. Une valeur supérieure au maximum de la barre est ramenée à ce maximum, et une valeur inférieure à son minimum (0, sauf si la fiche du persona en fixe un autre) est relevée à ce minimum. `pools`, `outfit` et `customFields` fonctionnent quand leurs interrupteurs sont activés sous **Persona fields** (champs du persona).
- **Inventory Tracker** : les clés sont `currencies`, `equipped` et `inventory`. Chacune accepte des changements ou une liste complète, et une clé omise garde ses objets. Un objet ajouté à `equipped` quitte `inventory`. La forme courte ne marche que pour les objets déjà suivis. Un seul objet sans nom, ou avec un `qty` inférieur à 1, et Marinara refuse toute la réponse.
- **Game state** : les clés sont `date`, `time`, `location`, `weather`, `temperature` et `worldCustomFields`. Une clé omise ou `null` reste telle quelle. Dans `worldCustomFields`, une liste garde les champs qu'elle omet : seul `removed` en supprime un. La forme courte ne fait rien ici.

### Laisser un agent tracker lire les valeurs actuelles

Un nouvel agent personnalisé ne voit pas les trackers. Sous **Context sources** (sources de contexte), règle **Tracker data** (données des trackers) sur **All** (tous), ou sur **Pick** (choisir) et choisis des sections comme **Custom fields** (champs personnalisés). L'agent reçoit alors les valeurs d'avant la réponse, en JSON dans `<current_game_state>`. Avec **Custom fields** choisi, voici ce que ça donne :

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks` liste les valeurs verrouillées. Tu peux utiliser ces noms dans ton **Prompt template**, par exemple : "Mets à jour les champs de `customTrackerFields` qui ont changé. Utilise leurs noms exacts."

### Contrôles des agents d'image dans un chat

Un agent doté de la capacité **Trigger image generation** reçoit deux contrôles supplémentaires dans **Chat settings → Agents → Custom agents** (réglages du chat → Agents → agents personnalisés).

- **Image model** (modèle d'image) : remplace la connexion d'image de cet agent, dans ce chat uniquement. Laisse-le sur **Agent default** (valeur par défaut de l'agent) pour garder le réglage propre à l'agent. Le réglage **Image style** (style d'image) du chat s'applique aussi aux images des agents personnalisés.
- **Camera button** (bouton appareil photo) : crée une image tout de suite, sans attendre les mots-clés d'activation. Si le modèle de prompt de l'agent renonce à écrire un prompt, tu reçois une notification d'erreur au lieu d'une image.

## Activation keywords

Par défaut, un agent tourne à sa cadence normale (la fréquence à laquelle il s'exécute). **Activation keywords** (mots-clés d'activation) permet de sauter l'agent tant que la scène ne s'y prête pas, ce qui économise des tokens.

1. Dans **Activation keywords**, saisis un mot-clé ou une expression par ligne, par exemple `tavern` ou `secret door`.
2. Règle **Scan depth** (profondeur d'analyse) sur le nombre de messages récents à parcourir. La valeur par défaut est 5 et le maximum est 200.

L'agent ne tourne alors que si un mot-clé apparaît dans ces messages. Laisse le champ vide pour désactiver le filtre. La cadence et toute question d'activation continuent de s'appliquer.

Les agents téléchargeables ont la même section. Voir [Mots-clés et questions d'activation](built-in-agents.md#activation-keywords-and-questions).

## Attacher des outils

Un agent peut appeler des outils : des fonctions que l'IA exécute pour récupérer ou modifier quelque chose, avant d'en relire le résultat. On parle aussi de function calling.

1. Dans l'éditeur d'agent, ouvre **Tools / Function calling** (outils / appel de fonctions) et active chaque outil voulu. La liste contient les outils intégrés et les tiens. Pour en construire un, consulte [Outils personnalisés](../extending/custom-tools.md).
2. Dans **Chat settings**, ouvre **Function calling** et active **Enable tool use** (autoriser l'usage des outils). Sans cela, les outils de l'agent restent désactivés.

Les agents importés n'obtiennent jamais d'accès aux outils. Examine un agent importé, puis sélectionne toi-même ses outils.

Un agent dispose d'au plus 16 tours d'appels d'outils par exécution (moins si le `MAX_TOOL_ROUNDS` du serveur est plus bas), puis répond avec ce qu'il a. Un modèle qui appelle un outil à la fois consomme un tour par appel : un agent qui enregistre de nombreuses entrées devrait donc faire plusieurs appels dans une même réponse. Une exécution de rattrapage de lorebook a droit à 64 tours au plus.

## Options de prompt nommées

Un agent peut avoir plusieurs variantes de prompt, pour que chaque chat en choisisse une sans modifier l'agent.

1. Sous **Prompt template**, repère **Named prompt options** (options de prompt nommées).
2. Clique sur **Add option** (ajouter une option).
3. Donne-lui un nom et une courte description, puis rédige son prompt complet.

Quand quelqu'un ajoute l'agent à un chat, un menu déroulant **Prompt mode** (mode de prompt) liste tes options. Si tu n'ajoutes aucune option, seul le prompt par défaut est disponible.

<a id="other-settings"></a>

## Autres réglages

- **Model override** (modèle de remplacement) : utilise un autre modèle pour cet agent, par exemple un modèle moins cher. Laisse-le vide pour utiliser le modèle de la tâche **Agents** ou, s'il n'y en a pas, le modèle du chat. L'agent envoie les paramètres de génération enregistrés sur cette connexion. Voir [Paramètres des agents](../prompts/generation-parameters.md#parameters-for-agents).
- **Agent budget** (budget de l'agent) : **Context size** (taille du contexte) est le nombre de messages récents que l'agent lit (5 par défaut). Il lit chaque message en entier. Si tous ne tiennent pas dans le contexte du modèle, les plus anciens sont écartés en premier. **Max output tokens** (nombre maximal de tokens en sortie) est le nombre de tokens réservés pour la réponse de l'agent (4 096 par défaut, de 128 à 32 768).
- **Add as prompt section** (ajouter comme section du prompt) : rend la dernière sortie de l'agent disponible sous forme de section que tu peux placer dans un preset de prompt.
- **Context sources** (sources de contexte) : ce que l'agent lit en plus de ses instructions. **Characters** (personnages) et **Persona** ont chacun trois choix : **Off** (désactivé), **Full card** (fiche complète) ou **Public face** (image publique). **Public face** envoie uniquement le nom et le champ **Public face** de la fiche. Si ce champ est vide, seul le nom est envoyé. Pour le remplir, voir [Personnalité et histoire](../characters/creating-and-editing-characters.md#personality--story). Quand plusieurs agents partagent une requête, chaque source utilise le choix le plus large parmi eux : **Full card**, puis **Public face**, puis **Off**.
- **Sortie précédente** (sous **Sources de contexte**) : l'agent lit sa dernière sortie réussie. Avec **Sortie de contexte en JSON**, renvoie `{"text":"main prompt content","agent-context":"private continuation context"}`. Seul `text` entre dans le prompt principal. **Masquer la sortie comme spoiler** garde les sorties enregistrées repliées. Les régénérations excluent le tour remplacé, et les messages supprimés ou les swipes inactifs ne peuvent pas fournir de contexte.

Les macros comme `{{user}}` et `{{char}}` fonctionnent dans **Prompt template**. Voir [Macros](../prompts/macros.md).

## Exemple complet

Cet agent réécrit chaque réponse en anglais britannique.

1. Nomme-le `British English Editor`.
2. Sous **Custom agent abilities**, active **Edit chat messages**.
3. Sous **Result type**, choisis **Text rewrite**. La phase bascule sur **Post-processing**.
4. Colle ceci dans **Prompt template** :

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. Clique sur **Save**.
6. Ouvre un chat Roleplay, active **Enable agents** dans **Chat settings** et ajoute l'agent depuis **Custom agents**.

Après chaque réponse, l'agent renvoie un JSON de ce genre :

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinara remplace la réponse par `editedText`. Les notes de `changes` s'affichent sous forme d'un court résumé.

<a id="import-and-export-agents"></a>

## Importer et exporter des agents

Pour exporter un agent, clique sur **Export agent** (exporter l'agent), l'icône de téléversement, dans la barre du haut de l'éditeur. Le fichier contient le prompt et les réglages de l'agent, jamais les définitions d'outils personnalisés. Pour en exporter plusieurs, utilise **Select agents** (sélectionner des agents) dans le menu **⋯** du panneau **Agents**, choisis-les et exporte-les.

Les imports externes sont verrouillés par défaut.

1. Ouvre **Settings → Advanced → Danger zone** (Paramètres → Avancé → Zone de danger) et active **Allow custom agent imports** (autoriser l'import d'agents personnalisés). Aucune modification du fichier `.env` n'est nécessaire.
2. Dans le panneau **Agents**, clique sur **Import / Export** (importer / exporter), puis sur **Import** (importer), et choisis des fichiers d'agent ou un dossier. Pour synchroniser plutôt les agents depuis un dépôt, voir [Ajouter un dépôt d'agents personnalisé](agent-repositories.md#add-a-custom-agent-repository).
3. Examine la liste des permissions que Marinara affiche. N'approuve que ce dont l'agent a besoin. Les capacités non cochées restent bloquées.

Ce verrou ne concerne que les agents issus de fichiers, de dossiers ou de dépôts personnalisés. Les agents que tu crées et les agents officiels d'**Agent organizer** (organisateur d'agents) fonctionnent normalement. Chaque fichier importé reçoit une nouvelle identité personnalisée : il ne peut donc pas remplacer un agent officiel.

Par sécurité, Marinara ignore les fonctions embarquées, efface les sélections d'outils, nettoie le CSS temporaire et vérifie les capacités approuvées avant qu'un agent importé puisse modifier les messages, les trackers, les lorebooks, les arrière-plans, les sprites, les médias, les appareils haptiques, les données About me, les prompts ou les images. Importe à part les fonctions de confiance, examine-les et attache-les toi-même à l'agent. Désactiver l'interrupteur de la **Danger zone** empêche les agents importés de tourner.

<a id="activation-questions"></a>

## Questions d'activation

Une question d'activation demande si la scène récente a besoin de ton agent. Elle reconnaît des reformulations que les mots-clés manquent. Elle nécessite un **Decision model** (modèle de décision), un petit modèle qui répond par oui ou par non à des questions. Choisis-en un dans le panneau Connections. Voir [Modèles de décision](../connections/decision-models.md). Avec **Decision model** sur **None** (aucun), le choix par défaut, les champs de la question restent désactivés, et un agent qui a une question s'exécute comme s'il n'en avait pas.

1. Ouvre l'agent personnalisé.
2. Saisis une **Question** (question) de 500 caractères au maximum. Les macros `{{user}}` et `{{char}}` y fonctionnent.
3. Règle **Exécuter quand la probabilité est d'au moins** sur le seuil de cet agent. L'agent s'exécute quand la probabilité de "oui" atteint le seuil : une valeur plus élevée évite donc davantage d'exécutions. L'éditeur affiche une valeur recommandée pour ton modèle : 0,5 pour les modèles de chat locaux et les comptes Decision, 0,3 ou 0,5 pour la plupart des modèles de décision intégrés, ou 0,1 pour les modèles Open-Jev intégrés. Vérifie-la sur tes propres chats après un changement de modèle. Voir [Seuils](../connections/decision-models.md#thresholds).
4. Facultatif : sous **Montrer au modèle de décision**, choisis les **Images** (les 1 à 3 dernières) ou les **Clips** à examiner pour répondre à la question, et règle **Demander uniquement si une image ou un clip figure dans** les quelques derniers messages. Il faut un modèle de décision intégré qui les lit (Liquid d1, Valen ou Winnow, et la version complète de Valen pour les clips) ; sinon, le réglage est grisé. Avec une fenêtre définie, l'agent ne s'exécute pas aux tours sans image ni clip dans cette fenêtre. Chaque image ou clip ralentit la réponse à la question. Voir [Images et clips](../connections/decision-models.md#pictures-and-clips).
5. Facultatif : règle **Ignorer la question après ce nombre de messages sans exécution réussie**. Après ce nombre de messages, la question est ignorée : un modèle qui répond sans cesse "non" ne peut donc pas empêcher définitivement l'agent de s'exécuter. Les mots-clés et la cadence s'appliquent toujours.

Rédige la question comme une affirmation sur le dernier message, par exemple `The latest message moves the scene to a new place.` Un petit modèle y répondait de façon plus fiable qu'à `Did the scene change?` Voir [Rédiger les énoncés](../prompts/conditional-prompts.md#writing-statements).

Déroulement :

- Les mots-clés et la cadence sont vérifiés d'abord : un agent écarté ne coûte donc aucune requête de décision. Les questions qui ont la même profondeur d'analyse sont regroupées par phase.
- **Scan depth** définit les messages utilisés à la fois par les mots-clés et par la question.
- Les agents de pré-génération et parallèles utilisent le chat tel qu'il était avant la réponse. Les agents de post-traitement voient aussi la réponse terminée.
- Un délai dépassé, un modèle indisponible ou une réponse invalide laisse l'agent s'exécuter normalement. Le délai dépend du type de modèle et du fait que le modèle doive raisonner d'abord ou non. Voir [Délais](../connections/decision-models.md#time-limits).
- Les agents importés qui ont une question d'activation ou des énoncés de décision affichent un avis avec un lien vers le guide des modèles de décision. Sans Decision model, l'agent s'exécute dès que les mots-clés et **Trigger cadence** (cadence d'activation) le permettent, et les énoncés de décision dans les prompts sont traités comme "non".

Les questions d'activation fonctionnent de la même façon pour les agents téléchargeables, sauf ceux cités dans [Mots-clés et questions d'activation](built-in-agents.md#activation-keywords-and-questions).

<a id="decision-statements-in-the-agents-prompt"></a>

## Énoncés de décision dans le prompt de l'agent

Une question d'activation décide si l'agent s'exécute. Un énoncé de décision dans **Prompt template** détermine les instructions que reçoit un agent en cours d'exécution. La syntaxe se trouve dans [Prompts conditionnels](../prompts/conditional-prompts.md#asking-the-decision-model) :

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

Sers-t'en pour envoyer un prompt plus court aux tours calmes. Un tracker peut mettre à jour le lieu seulement quand il a changé. Un agent d'images peut décrire une nouvelle image seulement quand la scène a changé. Un agent musical peut changer de morceau seulement quand l'ambiance a changé. Pour choisir un jeu d'instructions parmi plusieurs, utilise `{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`, puis `{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}`, et ainsi de suite. Voir [Prompts conditionnels](../prompts/conditional-prompts.md#asking-the-decision-model).

- Les agents de pré-génération et parallèles lisent le chat avant la réponse et partagent les réponses de décision avec le prompt principal. Les agents de post-traitement lisent la réponse terminée, et leurs énoncés sont posés de nouveau avec elle.
- Relancer un agent réutilise les réponses réussies encore en cache pour le même tour, le même modèle et les mêmes énoncés. Voir [Réutilisation des réponses](../prompts/conditional-prompts.md#answer-reuse).
- Dans le prompt d'un agent, `{{char}}` est remplacé par les noms de tous les personnages du chat : dans un groupe, `{{char}} is angry` devient "Kaelen, Alyssa is angry". Nomme le personnage, ou écris "a character".
- Sans réponse, un énoncé est traité comme "non". Fais en sorte que la branche `{{else}}` reste sensée, car beaucoup d'utilisateurs n'ont pas de Decision model.

Les agents installés depuis Marinara-Agents traitent leurs prompts de la même façon.

## Guides associés

- [Agents : des aides IA pour tes chats](agents-overview.md)
- [Dépôts d'agents et extensions externes](agent-repositories.md)
- [Modèles de décision](../connections/decision-models.md)
- [Référence des agents téléchargeables](built-in-agents.md)
- [Outils personnalisés](../extending/custom-tools.md)
- [Macros](../prompts/macros.md)
