# Dépôts d'agents et extensions externes

Marinara installe ses agents officiels depuis un catalogue de confiance. Ce guide couvre les autres sources : fichiers d'agents d'autres personnes, dépôts GitHub d'agents et d'ensembles de règles de Game mode, et extensions tierces. Toutes sont désactivées tant que tu ne les autorises pas, car elle exécute des prompts ou du code que personne n'a vérifiés.

<a id="how-installed-agent-packages-are-kept"></a>

## Comment les packages d'agents installés sont conservés

Installe les agents officiels facultatifs dans l'application : **Agents → Agent organizer**. Marinara choisit le catalogue [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) qui correspond à sa version majeure.

- **Mises à jour :** Marinara te demande ton accord avant de télécharger une nouvelle version d'un package installé. **Pas maintenant** conserve la version actuelle et tu peux toujours cliquer sur **Mettre à jour** plus tard dans Agent organizer. Une nouvelle installation n'a aucun package.
- **Emplacement des packages :** `DATA_DIR/capability-packages`. Les volumes Docker, les dossiers de données personnalisés, les sauvegardes et les mises à jour ordinaires les conservent. Cela vaut sur ordinateur, Docker et Termux. Un navigateur sur un autre appareil, comme Safari sur un iPhone, utilise les packages du Marinara qu'il ouvre. Quand l'[application pour iPhone et iPad](../installation/iphone-app.md) fait tourner Marinara elle-même, elle n'exécute que les packages qu'elle a téléchargés depuis le catalogue officiel sur cet appareil.
- **Espace disque :** Marinara garde la version actuelle et la version précédente de chaque package, et supprime les versions plus anciennes ainsi que les copies temporaires dans `DATA_DIR/capability-runtime-snapshots`. Les données des packages ne sont jamais supprimées.
- **Hors ligne :** Les packages installés continuent de fonctionner dans leur version quand GitHub est inaccessible, qu'une mise à jour est refusée ou que la vérification échoue.

Avant d'installer un agent, vérifie les packs obligatoires dans **Content packs** (Packs de contenu) et la taille totale du téléchargement dans **Size** (Taille). Pour ajouter un pack facultatif plus tard, clique sur **Download pack** (Télécharger le pack) sur la page de l'agent. Si le téléchargement s'interrompt, réessaie. Marinara réutilise les fichiers déjà vérifiés. **Remove pack** (Retirer le pack) retire le pack pour toutes les personnes qui utilisent ce moteur et conserve tes sauvegardes.

<a id="allow-custom-agent-imports"></a>

## Autoriser l'import d'agents personnalisés

Les fichiers, dossiers et dépôts d'agents externes sont verrouillés. Pour les autoriser, active **Autoriser l'import d'agents personnalisés** dans **Paramètres → Avancé → Zone de danger**. Aucune variable d'environnement n'est nécessaire. Les commandes d'import restent grisées tant que tu ne l'as pas fait.

Chaque import affiche d'abord les capacités demandées par l'agent, et chaque permission nécessite ton accord. Désactiver l'interrupteur arrête les agents importés. Les agents créés dans Marinara et les packages officiels ne sont pas concernés. Pour les étapes d'import et ce que Marinara retire d'un agent importé, voir [Importer et exporter des agents](custom-agents.md#import-and-export-agents).

<a id="add-a-custom-agent-repository"></a>

## Ajouter un dépôt d'agents personnalisé

Les dépôts sont désactivés par défaut, car leurs prompts et leurs outils n'ont pas été vérifiés.

1. Sur l'ordinateur qui exécute Marinara, définis `ENABLE_CUSTOM_AGENT_REPOS=true` dans `.env`. Voir [Modifier le fichier .env](../CONFIGURATION.md#edit-the-env-file).
2. Active **Autoriser l'import d'agents personnalisés** dans **Paramètres → Avancé → Zone de danger**.
3. Ouvre **Agents → Agent organizer → Sources personnalisées** et saisis l'adresse d'un dépôt GitHub public. Seules les URL GitHub qui pointent vers la racine du dépôt sont acceptées.
4. Vérifie l'aperçu et confirme pour ajouter la source.

La synchronisation est manuelle. Marinara ne clone jamais les dépôts et ne les interroge jamais en arrière-plan. Appliquer les changements ultérieurs d'une source demande aussi ta confirmation.

### Ce qu'un dépôt peut contenir

Un dépôt peut contenir des agents, des ensembles de règles de Game mode ou les deux. À la racine :

- `agents.json` est un tableau au format des agents téléchargeables :

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets` contient un ensemble de règles par fichier `.json`, jusqu'à 32 fichiers de 512 Ko. Seuls les fichiers directement dans ce dossier sont lus. L'aperçu indique le nom, la version et la couverture de chaque ensemble de règles. Le texte Game Master (maître du jeu) d'un ensemble de règles est envoyé au modèle dans chaque partie qui l'utilise : n'installe donc que des ensembles de règles provenant de personnes de confiance.

Les ensembles de règles importés portent le nom du propriétaire du dépôt, comme `alice/my-5e`, pour ne jamais prendre un nom officiel. Chaque version est conservée, et une partie utilise la version exacte avec laquelle elle a commencé. Si la même version arrive avec un contenu différent, Marinara conserve celle qui est installée et te demande de dire à l'auteur d'augmenter le numéro de version. Un fichier que Marinara ne peut pas lire est signalé avec la raison, puis ignoré.

### Ce qu'une synchronisation change

Lors de la synchronisation, les valeurs distantes des prompts, des réglages et des outils remplacent les valeurs gérées par le dépôt et affichées dans l'aperçu. Tes choix de compte et d'illustrations restent locaux. Si un agent disparaît du dépôt d'origine, il reste comme agent local ordinaire et perd seulement son lien au dépôt. Retirer une source a le même effet sur ses agents, et ses ensembles de règles restent installés.

## Permettre à un agent de lire sa dernière sortie

Les agents personnalisés peuvent activer **Sortie précédente** sous **Sources de contexte** pour lire leur dernière sortie réussie, y compris un champ de contexte JSON privé. Voir [Autres réglages](custom-agents.md#other-settings).

<a id="allow-external-extensions"></a>

## Autoriser les extensions externes

Les imports d'extensions tierces demandent deux accords : `ENABLE_EXTERNAL_EXTENSIONS=true` dans `.env` (la permission de la personne qui exploite le serveur) et **Autoriser l'import d'extensions tierces** sous **Paramètres → Avancé → Zone de danger** (ton acceptation). La section **Extensions externes** apparaît alors sous **Paramètres → Modules**. Pour les étapes, les formats de fichiers et les risques de l'**Accès complet à la page**, voir [Autoriser les imports tiers](../extending/personal-extensions.md#allow-third-party-imports).

## Guides associés

- [Agents : des aides IA pour tes chats](agents-overview.md)
- [Créer des agents personnalisés](custom-agents.md)
- [Extensions personnelles](../extending/personal-extensions.md)
- [Référence de configuration du serveur](../CONFIGURATION.md#privileged-apis-admin_secret)
