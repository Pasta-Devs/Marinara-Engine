# Outils personnalisés et appel de fonctions

Un outil personnalisé (aussi appelé fonction) permet à l'IA d'exécuter une petite action pendant un chat. L'action peut renvoyer un texte fixe, appeler une adresse web ou exécuter un court script sur le serveur. Utilises-en un quand tu veux que l'IA cherche une information ou fasse un calcul au lieu de deviner.

L'appel de fonctions, c'est quand l'IA demande à l'application d'exécuter une action, puis utilise le résultat dans sa réponse. Marinara fournit déjà des outils intégrés, comme les jets de dés, la recherche dans les lorebooks et la mise à jour de l'état du jeu. Tes outils personnalisés fonctionnent à côté d'eux. Un outil personnalisé n'est pas rattaché à une fiche de personnage. Tu l'actives pour un chat, ou tu le rattaches à un agent (une aide qui tourne en parallèle de ton chat).

> **Remarque :** les outils exigent une connexion qui les prend en charge. Les connexions par abonnement Claude et Grok ignorent les définitions d'outils : **Chat settings** (réglages du chat) affiche donc un avis et désactive les contrôles des outils pour elles. Les commandes textuelles et les balises de dés fonctionnent toujours.

## Créer un outil

Avant de commencer, ouvre le panneau **Presets** depuis la barre du haut. Les outils se trouvent dans son onglet **Tools** (outils). Si tu ouvres Marinara depuis un autre appareil, enregistre d'abord le secret d'administration dans **Settings → Advanced → Server & updates → Admin access** (Paramètres → Avancé → Serveur et mises à jour → Accès administrateur). Il doit correspondre au `ADMIN_SECRET` du serveur ; consulte la [Référence de configuration du serveur](../CONFIGURATION.md).

Pour un premier essai, choisis **Static result** (résultat fixe) : il n'a besoin de rien d'autre.

<a id="creating-a-tool"></a>

1. Ouvre **Presets → Tools** depuis la barre du haut.
2. Clique sur **Add** (ajouter). Un éditeur d'outil vierge s'ouvre.
3. Saisis un nom en minuscules et en snake_case, comme `check_weather`. C'est exactement ce nom que l'IA appelle. Il commence par une lettre minuscule, puis n'emploie que des lettres minuscules, des chiffres et des tirets bas.
4. Remplis **Description** (description). Rédige-la comme une consigne adressée à l'IA, car c'est ce texte qu'elle lit pour décider quand appeler l'outil. Exemple : `Get the current weather for a city the user names.`
5. Ajoute les paramètres dont l'outil a besoin (voir [Ajouter des paramètres](#add-parameters)).
6. Choisis un **Execution type** (type d'exécution) : **Static result**, **Webhook** ou **Script**.
7. Remplis le champ correspondant à ce type (voir [Choisir un type d'exécution](#choose-an-execution-type)).
8. Clique sur **Save** (enregistrer). Un **Saved** vert s'affiche brièvement près du bouton.

Règles pour les noms et les descriptions :

- Le nom compte de 1 à 100 caractères. La description compte de 1 à 500 caractères.
- Deux outils ne peuvent pas porter le même nom, et un outil ne peut pas utiliser un nom intégré comme `roll_dice`, `update_game_state`, `set_expression`, `trigger_event`, `search_lorebook`, `web_search`, `web_fetch` ou `update_about_me`. Un conflit affiche un message comme `"your_name" is a reserved built-in tool name.`
- Si tu quittes l'éditeur avec des modifications non enregistrées, une bannière propose **Keep editing** (continuer à modifier), **Discard** (abandonner) ou **Save & close** (enregistrer et fermer).

### Gérer tes outils

Les boutons en haut de l'onglet **Tools** sont :

- **Add**, qui crée un outil
- **Import / Export** (importer / exporter), qui ouvre la fenêtre **Import / Export tools** (importer / exporter des outils)

En dessous, **Search tools** (chercher des outils) recherche dans le nom et la description des outils. **More actions** (plus d'actions, **…**), juste à côté, contient **Select tools** (sélectionner des outils) et **Export tools to ZIP** (exporter les outils vers un ZIP), grisé tant que tu n'as aucun outil.

Chaque outil de la liste affiche :

- son nom, son type, son nombre de paramètres et sa description
- un interrupteur marche/arrêt
- **Edit tool** (modifier l'outil) et **Delete tool** (supprimer l'outil)

Fais glisser un outil par sa poignée pour réorganiser la liste. Cet ordre ne sert qu'à l'affichage. Tu ne peux pas réorganiser les outils par glisser-déposer pendant une recherche. Tant que tu n'as aucun outil, la liste indique **No tools yet** (aucun outil pour le moment).

### Organiser les outils dans des dossiers

1. Clique sur **New folder** (nouveau dossier) et nomme le dossier.
2. Clique sur l'icône de dossier sur la ligne d'un outil pour ouvrir **Move to folder** (déplacer vers un dossier).
3. Choisis le dossier. Pour sortir un outil de son dossier, choisis **No folder (top level)** (aucun dossier, premier niveau).

Clique sur le nom d'un dossier pour le déplier ou le replier. Désactive son interrupteur pour mettre ses outils en pause. Ils ne sont alors proposés à l'IA dans aucun chat et tu ne peux les sélectionner dans la liste d'outils d'aucun chat ni agent. L'en-tête affiche **En pause**. Chaque outil conserve la position de son interrupteur. Un outil activé dans un dossier en pause affiche un interrupteur grisé et la mention **En pause via le dossier**. Quand tu réactives le dossier, ses outils activés sont à nouveau proposés et ses outils désactivés le restent. Un dossier rangé dans un dossier en pause est lui aussi en pause. Si tu supprimes le dossier, ses outils passent dans son dossier parent, ou au premier niveau, et suivent leurs propres interrupteurs. Un dossier peut contenir d'autres dossiers : voir [Sous-dossiers](../characters/library-organization.md#folders-inside-folders).

Les outils sont rangés par dossier. Clique sur **Manual order** (ordre manuel) pour voir la liste complète et faire glisser les outils par leur poignée.

### Modifier plusieurs outils d'un coup

1. Ouvre **More actions** (**…**) et choisis **Select tools**.
2. Coche les outils à modifier ou coche **Select all** (tout sélectionner).
3. Clique sur **Enable** (activer), **Disable** (désactiver) ou **Move** (déplacer). Tu peux aussi exporter ou supprimer la sélection.

**Enable** agit sur les interrupteurs individuels. Réactive un dossier en pause pour que ses outils soient à nouveau proposés.

<a id="add-parameters"></a>

## Ajouter des paramètres

Les paramètres sont les valeurs d'entrée que l'IA envoie quand elle appelle ton outil. Chacun a un nom, un type, un indicateur d'obligation et une description.

1. Dans le groupe **Parameters** (paramètres), clique sur **Add parameter** (ajouter un paramètre).
2. Saisis un nom, comme `city`.
3. Choisis un type : `string`, `number`, `boolean`, `array` ou `object`.
4. Active **Required** (obligatoire) si l'IA doit toujours envoyer cette valeur.
5. Rédige une description qui indique à l'IA ce que représente la valeur, comme `The city name to look up, such as Tokyo.`
6. Facultatif : pour un paramètre `string` ou `number`, indique dans **Allowed values** (valeurs autorisées) les valeurs que l'IA peut envoyer. Saisis-les en les séparant par des virgules, comme `celsius, fahrenheit`, et appuie sur Enter. Laisse le champ vide pour accepter n'importe quelle valeur.

L'IA voit la liste quand elle appelle l'outil. Si elle envoie une autre valeur, Marinara refuse l'appel et lui indique les valeurs autorisées, pour qu'elle puisse réessayer. Les majuscules comptent : `Celsius` n'est pas `celsius`. Pour retirer une valeur, clique sur le **×** à côté d'elle. Changer le type vide la liste.

> **Remarque :** les modèles Gemini ne savent pas lire une liste de nombres. Écris aussi les nombres dans la description, pour que l'IA les connaisse avant son premier appel.

Ajoute d'autres lignes avec **Add parameter**, ou supprime une ligne avec son bouton moins. Une ligne dont le nom est vide est écartée à l'enregistrement.

Si l'IA ne semble jamais appeler un outil importé, ses paramètres sont peut-être invalides : l'application ignore alors l'outil sans te prévenir. Supprime les paramètres et ajoute-les de nouveau à la main.

<a id="choose-an-execution-type"></a>

## Choisir un type d'exécution

### Static result

Un outil **Static result** renvoie le même texte à chaque fois. Il n'a besoin d'aucun service extérieur. Sa carte indique **Returns a fixed string when called.**

Le seul champ est **Static result**, une zone de texte multiligne. Si tu le laisses vide, l'outil renvoie `OK`.

Exemple : un outil nommé `store_hours`, sans paramètre, avec ce **Static result** :

```text
We are open Monday to Friday, 9am to 5pm. We are closed on weekends.
```

Quand l'IA appelle `store_hours`, elle reçoit ce texte avec le nom de l'outil et les arguments qu'elle a envoyés, et peut annoncer tes horaires à l'utilisateur.

### Webhook

Un outil **Webhook** envoie l'appel à une adresse web et renvoie la réponse de ce service à l'IA. Un webhook est une adresse qui accepte des données et en renvoie. Sa carte indique **Sends a POST request to an external URL.**

Le seul champ est **Webhook URL** (URL du webhook). L'application envoie une requête POST, une façon d'envoyer des données à un service web. Le corps est du JSON, un format texte pour les données structurées, de cette forme :

```json
{ "tool": "your_tool_name", "arguments": { ... } }
```

Si tu actives **Include hidden chat context** (inclure le contexte caché du chat), le corps contient aussi une valeur `context`. Le service répond en JSON ou en texte brut, et cette réponse est transmise à l'IA.

Une adresse de webhook contient souvent un jeton secret : après l'enregistrement, **URL du webhook** affiche donc des points à la place de l'adresse. Laisse les points pour garder l'adresse enregistrée, ou remplace-les par une nouvelle.

Exemple : un outil nommé `check_weather` avec un paramètre obligatoire de type chaîne, `city`, et cette **Webhook URL** :

```text
https://api.example.com/weather
```

Quand l'IA l'appelle avec `city` réglé sur Tokyo, ton service consulte la météo et répond, et l'IA utilise la réponse dans son message.

Limites :

- La réponse est plafonnée à 512 Ko.
- Chaque appel a un délai maximal. Par défaut, 60 secondes (`CUSTOM_TOOL_TIMEOUT_MS`).
- Par défaut, seules les adresses en `https://` sont autorisées. Les adresses privées et locales, comme `localhost` ou une adresse de réseau domestique, sont bloquées tant qu'un administrateur du serveur ne les autorise pas. Consulte la [Référence de configuration du serveur](../CONFIGURATION.md).
- Si l'appel échoue ou expire, l'IA reçoit un résultat d'erreur et le chat continue.

Si ça n'a pas marché : vérifie que l'adresse commence par `https://` et qu'elle est joignable. Une adresse locale reste bloquée tant que l'administrateur ne l'autorise pas. Un service lent peut atteindre la limite de 60 secondes.

### Script

Un outil **Script** exécute un court morceau de JavaScript sur le serveur et en renvoie le résultat. JavaScript est un langage de programmation courant. Sa carte indique **Runs a JavaScript expression server-side.**

Les outils de type script sont désactivés par défaut. Si ton serveur ne les a pas activés, la carte **Script** est grisée et une note en dessous indique **Script tools are disabled on this server.** (Les outils Script sont désactivés sur ce serveur.) Pour les activer, l'administrateur du serveur ajoute cette ligne dans le fichier `.env` du serveur. Elle s'applique en un instant, sans redémarrage :

```text
CUSTOM_TOOL_SCRIPT_ENABLED=true
```

Quand l'application mobile fait tourner Marinara sur le téléphone lui-même, active plutôt **Run custom script tools** (exécuter les outils de script personnalisés) dans **Settings → Advanced → Custom script tools** (Paramètres → Avancé → Outils de script personnalisés). C'est pris en compte immédiatement.

Le seul champ est **Script body** (corps du script). Le script lit `args` (les valeurs envoyées par l'IA) et doit faire un `return` d'un résultat. `JSON`, `Math` et `Date` sont disponibles.

Exemple : un outil nommé `add_numbers` avec deux paramètres numériques obligatoires, `x` et `y`, et ce **Script body** :

```js
const result = args.x + args.y;
return { sum: result };
```

Quand l'IA l'appelle avec `x` réglé sur 2 et `y` sur 3, l'outil renvoie une somme de 5. Si le script lève une erreur, l'IA reçoit un résultat d'erreur.

Pour suivre ce que fait un script, écris dans sa console avec `console.log`, `console.info`, `console.debug`, `console.warn` ou `console.error` :

```js
console.log("Adding", args);
```

L'IA ne voit jamais cette sortie. Tu la trouves à deux endroits :

- Dans le log du serveur, avec le nom de l'outil. `console.warn` et `console.error` produisent un avertissement, que le log affiche par défaut. Les trois autres n'apparaissent qu'au niveau `debug`. Voir [Niveaux de log](../CONFIGURATION.md#logging-levels).
- Avec l'erreur, dans **Recent failures** (échecs récents) de l'outil, si l'appel a échoué. Consulte [Voir comment un outil se comporte dans tes chats](#see-how-a-tool-does-in-your-chats).

Marinara garde les 20 premiers messages de console de chaque appel et jusqu'à 512 caractères de chaque message, même quand le script lève une erreur ou atteint son délai maximal. `args` et `context` peuvent contenir du texte de ton chat : relis donc le log avant de le partager.

Un script exécute du vrai code sur ton serveur, dans un bac à sable (un espace cloisonné qui limite ce que le code peut faire) :

- Aucun accès réseau et aucun accès aux fichiers.
- Aucun accès aux variables d'environnement ni aux secrets du serveur.
- Un délai maximal. Par défaut, 60 secondes.

Le bac à sable n'est pas une isolation complète au niveau du système d'exploitation. Quelqu'un qui peut créer des outils reste capable d'écrire un script qui gaspille le processeur ou la mémoire. N'active les outils de type script que sur des serveurs de confiance, et sois prudent avec les scripts écrits par d'autres personnes.

Si ça n'a pas marché : quand la carte **Script** est grisée, demande à l'administrateur de définir `CUSTOM_TOOL_SCRIPT_ENABLED=true`. Quand Marinara tourne sur ton téléphone, active plutôt **Run custom script tools**.

### Inclure le contexte caché du chat

Les outils **Webhook** et **Script** peuvent recevoir des données de chat supplémentaires que l'IA ne voit pas comme des entrées d'outil. Active **Include hidden chat context** dans l'éditeur d'outil (désactivé par défaut). Ton outil reçoit alors une valeur `context` qui peut contenir :

- le mode du chat
- le nom du persona actif et les noms des personnages
- les variables de chat enregistrées
- en Game mode, l'état du jeu

Un outil peut ainsi personnaliser son résultat sans que l'IA ait à transmettre toutes ces données.

## Activer les outils dans un chat

Créer un outil ne suffit pas à ce que l'IA s'en serve. Tu dois aussi activer l'usage des outils pour le chat.

1. Ouvre un chat, puis **Chat settings**.
2. Ouvre la section **Function calling** (appel de fonctions, icône de clé à molette).
3. Active **Enable tool use** (autoriser l'usage des outils). Sa description indique **Allow AI to call functions (dice rolls, game state, etc.)**. Il est désactivé par défaut dans un nouveau chat.
4. Vérifie que ça marche : pose à l'IA une question à laquelle ton outil répond, comme "What are your store hours?" pour l'exemple `store_hours`. La réponse devrait utiliser le texte de l'outil.

Quand **Enable tool use** est activé et qu'aucun outil n'est ajouté en dessous, le chat peut utiliser tous les outils activés globalement qu'il prend en charge : les outils intégrés, plus chaque outil personnalisé dont l'interrupteur est activé dans l'onglet **Tools** et dont le dossier est actif. Les chats Game exigent aussi **Let the GM search lore** (laisser le GM rechercher dans le lore) pour `search_lorebook`.

> **Note :** Quelques outils intégrés restent désactivés tant que tu ne les coches pas, même quand **Enable tool use** est activé. C'est le cas de `web_fetch`, qui laisse l'IA choisir l'adresse web à lire. Les outils Spotify fonctionnent de la même façon.

Pour limiter un chat à une sélection :

1. Clique sur **Add functions** (ajouter des fonctions). Un sélecteur s'ouvre, avec un champ de recherche qui ne compare que les noms d'outils.
2. Coche les outils voulus. La liste mélange outils intégrés et outils personnalisés. Chaque coche s'applique aussitôt.

Dès que tu ajoutes des outils, seuls ces outils fonctionnent dans ce chat. **New custom function** (nouvelle fonction personnalisée), à côté de **Add functions**, ouvre l'éditeur d'outil.

Les chats Game peuvent utiliser une connexion séparée pour planifier les outils. Consulte [Planification facultative des outils et recherches dans le lore](../game/getting-started.md#optional-tool-planning-and-lore-searches) pour connaître son coût et son fonctionnement.

Si ça n'a pas marché : vérifie que **Enable tool use** est activé, que l'outil figure dans la liste du chat si tu as ajouté des outils précis, et que l'interrupteur de l'outil est activé dans l'onglet **Tools** et que son dossier est actif. Une **Description** plus claire et des descriptions de paramètres plus claires aident l'IA à décider quand l'appeler.

## Rattacher des outils à un agent

Tu peux aussi confier un outil à un agent plutôt qu'à un chat.

1. Ouvre le panneau **Agents** et ouvre un agent.
2. Ouvre son groupe **Tools / Function calling** (outils / appel de fonctions).
3. Active les outils que cet agent peut utiliser.

Tu dois quand même activer **Enable tool use** dans la section **Function calling** du chat. Le pied de page de l'éditeur d'agent te le rappelle. Pour les agents en général, consulte [Créer des agents personnalisés](../agents/custom-agents.md).

<a id="see-how-a-tool-does-in-your-chats"></a>

## Voir comment un outil se comporte dans tes chats

Marinara peut compter le nombre de fois où l'IA appelle chaque outil personnalisé et le nombre d'appels qui échouent. Tu peux ainsi savoir si l'IA envoie de mauvaises valeurs ou si c'est l'outil lui-même qui ne marche pas.

1. Va dans **Settings → Advanced → Features** (Paramètres → Avancé → Fonctionnalités) et active **Lorebook and tool stats** (statistiques des lorebooks et des outils). Ce réglage est désactivé par défaut, et seuls les appels faits pendant qu'il est activé sont comptés.
2. Utilise l'outil dans un chat ou par l'intermédiaire d'un agent.
3. Ouvre **Presets → Tools** et clique sur l'outil. Le groupe **Usage** (utilisation), en bas de l'éditeur, affiche **Calls** (appels), **Failed calls** (appels en échec) et **Last call** (dernier appel).

**Recent failures** liste les cinq dernières erreurs, de la plus récente à la plus ancienne. Chacune indique son heure et les arguments, c'est-à-dire les valeurs envoyées par l'IA. Les arguments longs sont coupés. Si un script a écrit dans sa console avant d'échouer, clique sur **Console output** (sortie de la console) pour lire ce texte. Dans la liste des outils, une marque rouge apparaît à côté de chaque outil qui a des appels en échec.

Une erreur qui commence par `Invalid arguments` signifie que l'IA a envoyé de mauvaises valeurs et que l'outil ne s'est donc pas exécuté. Décris les paramètres plus clairement, ou désactive **Required** pour une valeur dont l'outil peut se passer. Clique ensuite sur **Clear stats** (effacer les statistiques) pour remettre les compteurs à zéro.

Supprimer un outil supprime ses statistiques. Un outil exporté ne les contient pas.

Le log du serveur reçoit aussi un avertissement pour chaque appel en échec, même quand l'interrupteur est désactivé. L'avertissement indique l'outil, son type et l'erreur, mais jamais l'adresse d'un webhook. Les arguments n'apparaissent dans le log qu'au niveau `debug`. Voir [Niveaux de log](../CONFIGURATION.md#logging-levels).

## Exporter et importer des outils

- Pour exporter un seul outil, ouvre-le et clique sur **Export tool** (exporter l'outil). Un fichier `.json` est enregistré.
- Pour exporter quelques outils, clique sur **Import / Export**, puis sur **Export** (exporter), et coche les outils. Pour exporter tous les outils, ouvre **More actions** (**…**) et choisis **Export tools to ZIP**.
- Pour importer, clique sur **Import / Export**, puis sur **Import** (importer), et choisis un fichier `.json` ou `.zip`. Un message indique combien d'outils ont été importés.

Un export laisse de côté chaque **Webhook URL** enregistrée. Après avoir importé un outil webhook, saisis à nouveau son adresse.

Les outils de type webhook et script importés sont toujours enregistrés désactivés, avec **Include hidden chat context** désactivé, même si le fichier demande l'un ou l'autre. Marinara affiche ensuite le type, l'adresse du webhook et les permissions demandées par le fichier. Ouvre chaque outil importé, examine-le, et ne l'active que si tu lui fais confiance. Les outils statiques conservent l'état marche/arrêt qu'ils avaient à l'import.

Un import ignore tout outil dont le nom entre en conflit avec un outil existant ou intégré. Les packages d'agents n'embarquent pas les outils personnalisés : exporte-les et examine-les séparément, puis rattache-les après avoir importé l'agent.

## Guides associés

- [Créer des agents personnalisés](../agents/custom-agents.md)
- [Intégration Home Assistant](../integrations/home-assistant.md)
- [Référence de configuration du serveur](../CONFIGURATION.md)
