# Connexions par abonnement Claude, ChatGPT et Grok

Trois services te permettent de discuter avec un forfait que tu paies déjà, au lieu d'une clé API : **Claude (Subscription)**, **OpenAI (ChatGPT)** et **Grok CLI (Subscription)**. Tu installes un petit outil en ligne de commande (CLI) et tu te connectes une fois. Marinara Engine réutilise ensuite cette identification. Rien n'est collé dans Marinara.

Le forfait qu'il te faut :

- **Claude (Subscription)** : Anthropic Pro ou Max, ou un autre forfait accepté par Claude Code.
- **OpenAI (ChatGPT)** : un compte ChatGPT. Les limites d'utilisation dépendent du forfait.
- **Grok CLI (Subscription)** : SuperGrok ou X Premium+.

## Ajouter un compte par abonnement

Avant de commencer, sache que le CLI doit être installé et connecté sur l'ordinateur qui fait tourner le serveur Marinara. Ce n'est pas le téléphone ni le navigateur depuis lequel tu consultes Marinara. Si Marinara tourne sur un autre ordinateur ou dans Docker, fais les étapes 1 et 2 là-bas. Dans l'application de bureau, tu peux sauter ces deux étapes pour Claude : clique plutôt sur **Sign in** (s'identifier) à l'étape 5. Les commandes `npm` ont besoin de Node.js, que tu as déjà si tu as installé Marinara depuis le code source. Voir [Installation](../INSTALLATION.md).

1. Ouvre un terminal sur l'ordinateur qui fait tourner Marinara. Un terminal est la fenêtre dans laquelle tu tapes des commandes. Sous Windows, ouvre PowerShell. Sous macOS, ouvre Terminal.
2. Lance la commande d'installation de ton service, puis sa commande de connexion. L'outil affiche ses propres étapes de connexion, en général une page web sur laquelle tu te connectes.

| Service | Installation | Connexion |
| --- | --- | --- |
| Claude | `npm i -g @anthropic-ai/claude-code` | `claude login` |
| ChatGPT | `npm i -g @openai/codex` | `codex login` |
| Grok | voir ci-dessous | `grok login` |

Pour Grok, l'application affiche cette commande d'installation. Si elle ne fonctionne pas sur ton système, suis les instructions de x.ai pour le CLI Grok.

```bash
curl -fsSL https://x.ai/cli/install.sh | bash
```

3. Dans Marinara, clique sur **Connections** (Connexions) dans la barre du haut, puis sur **Add** (ajouter).
4. Clique sur ton service. Saisis son nom dans **Rechercher des fournisseurs**, ou clique sur la pastille **Texte**. Ces services portent l'étiquette **Sign in**.
5. La fenêtre affiche **Sign in first** et indique la commande à lancer. Il n'y a pas de champ de clé. Clique sur **Connect** (connecter). Marinara teste l'identification. **Connected** veut dire qu'elle fonctionne.
6. Sous **Found in … — use it for:**, coche **Main** (principal) pour que le modèle trouvé par Marinara écrive les réponses de tes chats, puis clique sur **Done** (terminé). Ou clique sur **Skip** (passer) pour garder le compte sans lui donner de tâche. Pour ajouter un autre modèle, clique sur **⋯** sur le compte et choisis **Add model** (ajouter un modèle). Pour Grok CLI, la liste y commence par **Default** (par défaut), qui utilise le modèle par défaut du CLI (voir [Grok CLI (Subscription)](#grok-cli-subscription)).

Envoie un message dans un chat pour confirmer. Une réponse veut dire que ça fonctionne.

Si ça n'a pas marché :

- **Marinara could not use the login on this computer.** veut dire que le CLI n'est pas installé ou pas connecté sur l'ordinateur de Marinara. Lance la commande de connexion sur cet ordinateur, puis clique sur **Try again** (réessayer).

## Claude (Subscription)

Ce service utilise ton forfait Claude via Claude Code. Marinara utilise le Claude Code de ton ordinateur quand il est au moins aussi récent que la version dont Marinara a besoin, sauf si `CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI` vaut `false`. Sinon, Marinara utilise sa propre copie de Claude Code.

Marinara lance Claude Code en désactivant ses statistiques d'utilisation, ses rapports d'erreur et sa recherche de mises à jour. Pour les réactiver, ajoute la ligne `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=`, sans rien après le `=`, au [fichier `.env`](../CONFIGURATION.md#edit-the-env-file) de l'ordinateur qui fait tourner Marinara.

L'éditeur de modèle, **Edit model** (modifier le modèle), propose trois contrôles supplémentaires pour ce service : le cache de prompts, **Fast mode** (mode rapide) et **Diagnose model routing** (diagnostiquer le routage du modèle). Ils sont décrits plus bas. Tu n'en as pas besoin pour discuter.

<a id="when-marinara-downloads-claude-code"></a>

### Quand Marinara télécharge Claude Code

Marinara installé depuis le code source sur un ordinateur, ou dans Docker, inclut sa propre copie de Claude Code. L'application de bureau ne l'inclut pas, ce qui la rend environ 400 Mo plus légère. Si l'application de bureau ne trouve pas de Claude Code assez récent sur ton ordinateur, elle télécharge sa copie la première fois que tu testes le compte ou que tu envoies un message avec. Sur Android, il n'y a pas de copie à télécharger : Marinara utilise le Claude Code installé dans Termux.

- Le téléchargement pèse environ 190 Mo et occupe environ 400 Mo d'espace disque dans le dossier de données.
- Il vient du registre npm, en passant par ton [proxy sortant](../CONFIGURATION.md#outbound-http-proxy) si tu en as configuré un. Marinara vérifie le fichier avant de l'utiliser.
- D'ici là, la fenêtre où tu ajoutes le compte et **Provider tests** (tests de connexion) dans l'éditeur de modèle indiquent que Marinara va télécharger Claude Code, avec sa taille. Pendant le téléchargement, ils affichent sa progression. Un message que tu envoies attend la fin du téléchargement.
- Tu dois quand même te connecter une fois : avec le bouton **Sign in** de la fenêtre où tu ajoutes le compte, ou avec `claude login`, comme à l'étape 2 de l'ajout du compte. Le bouton ne s'affiche que dans la fenêtre de l'application de bureau, pas dans un navigateur.

Si le téléchargement échoue, l'éditeur de modèle affiche la cause de l'échec. Clique sur **Try again** (réessayer), ou installe toi-même Claude Code avec `npm i -g @anthropic-ai/claude-code` et teste à nouveau le compte. Marinara utilise cette installation, sauf si `CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI` vaut `false`. Pour désactiver le téléchargement, mets `CLAUDE_SUBSCRIPTION_DOWNLOAD_CLI=false` (voir [Intégrations et extras](../CONFIGURATION.md#integrations-and-extras)).

### Cache de tokens étendu

Le cache de prompts permet à Claude de réutiliser le début de ton prompt (le texte que Marinara envoie à l'IA), pour que les requêtes répétées consomment moins de ta limite. **Prompt caching → Extended token caching (1 hour)** (cache de prompts → cache de tokens étendu, 1 heure) demande un cache d'une heure, utile quand tu fais des pauses entre les messages. Il faut Claude Code 2.1.242 ou une version ultérieure. Marinara envoie ce réglage avec la requête et ne modifie pas tes réglages Claude enregistrés.

Quand il est désactivé, Claude applique sa propre valeur par défaut pour ton compte. Consulte [le cache de prompts de Claude Code](https://code.claude.com/docs/en/prompt-caching).

### Fast mode

**Fast mode → Use Claude Code fast-mode routing** (mode rapide → utiliser le routage rapide de Claude Code) est désactivé par défaut. Laisse-le désactivé. Il demande à Claude Code des réponses plus rapides du même modèle. Tous les modèles n'ont pas de mode rapide, et il peut coûter un supplément en plus de ton abonnement. Les réponses n'en sont pas meilleures. Si tu essaies de l'activer, une boîte de dialogue intitulée **Turn on fast mode?** apparaît. Clique sur **Keep it off** (le laisser désactivé).

### Diagnose model routing

Utilise **Diagnose model routing** quand tu as demandé un gros modèle comme Opus mais que tu soupçonnes d'en avoir reçu un plus petit.

1. Choisis un modèle. Le bouton reste désactivé tant qu'aucun modèle n'est défini.
2. Clique sur **Diagnose model routing**. Marinara enregistre d'abord les modifications non enregistrées.
3. Lis le résultat. Marinara envoie un vrai prompt via ton identification Claude Code et indique quel modèle a été facturé à ton compte.

## OpenAI (ChatGPT)

Ce service utilise ton compte ChatGPT via le CLI Codex. Marinara lit le fichier d'identification local de Codex et rafraîchit la session quand c'est possible. Chaque requête d'un chat porte la même clé de cache : le service peut ainsi réutiliser le début inchangé de ton prompt, ce qui consomme moins de ton forfait.

Pour régler le temps de réflexion de Codex avant qu'il réponde, ouvre **Edit model**, active **Use custom defaults for this model** (utiliser des valeurs par défaut propres à ce modèle) et choisis un niveau dans **Reasoning Effort** (effort de raisonnement). Il démarre sur **Default**, qui garde le niveau propre à Codex pour le modèle. Un chat peut choisir son propre niveau dans **Advanced Parameters** (paramètres avancés). Le niveau défini dans un preset, un modèle de prompt enregistré, ne le change pas. Un modèle Codex utilisé comme modèle de secours ne suit que son propre niveau, et les agents qui utilisent ce modèle suivent le niveau du modèle. Les niveaux proposés correspondent à ceux qui sont disponibles pour le modèle choisi.

## Grok CLI (Subscription)

Ce service fait tourner le CLI Grok sur l'ordinateur de Marinara. Deux choses le distinguent des autres services :

- Il ne fait pas de streaming. Une réponse apparaît d'un seul coup au lieu de s'écrire mot à mot.
- Sa fenêtre de contexte est fixée par défaut à 32 000 tokens. Les tokens sont de petits morceaux de texte que les modèles comptent. Les gros prompts peuvent atteindre la limite de tour propre au CLI, donc la valeur par défaut reste basse. Tu peux définir une valeur **Max context window** (fenêtre de contexte maximale) plus grande sur le modèle.

Dans l'éditeur de modèle, **Use the Grok CLI default** (utiliser le modèle par défaut du CLI Grok) laisse le modèle vide pour que le CLI choisisse le sien. L'éditeur présente `grok-composer-2.5-fast` comme le modèle en général le plus sûr pour le roleplay, car Marinara lance le CLI sans interface (headless), avec les outils, la mémoire, la recherche web, les plans et les sous-agents propres à Grok désactivés.

Marinara empêche aussi le CLI de charger les fichiers et réglages de programmation de ton dossier personnel : règles de Claude Code et Cursor, fichiers `CLAUDE.md`, compétences, hooks et serveurs MCP. Tes requêtes de chat à xAI ne les contiennent pas, et chaque requête est plus petite. Les nombres de tokens des réponses de Grok viennent du CLI lui-même, y compris les tokens lus par xAI dans son cache.

## Consommation du forfait

Les comptes Claude (Subscription) et OpenAI (ChatGPT) peuvent afficher la part des limites de ton forfait que tu as déjà utilisée.

1. Clique sur **⋯** sur la ligne du compte, choisis **Edit account** (modifier le compte) et ouvre **Usage and balance** (utilisation et solde).
2. Si les lectures externes sont désactivées, clique sur **Turn on** (activer).
3. Active **Show the usage meter on the card** (afficher l'indicateur de consommation sur la carte), puis enregistre.

Chaque fenêtre de limite reçoit une barre avec le pourcentage utilisé et le moment de sa réinitialisation, par exemple `58% · resets in 2h`. Les mêmes barres apparaissent dans le sélecteur de connexion d'un chat et dans les réglages **Connection** (connexion) du chat tant que ce compte est actif. Elles n'apparaissent pas pour **Shuffle** (mélange).

- Les barres comptent toute l'utilisation de ton forfait, pas seulement celle de Marinara. Pour Claude, cela inclut Claude Code et claude.ai. Pour ChatGPT, cela inclut toute l'utilisation de Codex, comme le CLI Codex. Les chats sur chatgpt.com ont leurs propres limites et ne sont pas inclus.
- Les services indiquent un pourcentage pour chaque fenêtre, sans aucun nombre de tokens.
- Une lecture demande au CLI de l'ordinateur de Marinara les mêmes données que celles qu'affiche sa propre commande de consommation. Elle n'envoie aucun message à un modèle et ne consomme rien de ton forfait. Le bouton d'actualisation relance la lecture.
- Un forfait qui n'a qu'une seule fenêtre affiche une seule barre.
- Claude Code marque ses données de consommation comme expérimentales. Si une nouvelle version les modifie, les barres affichent une erreur et un bouton pour réessayer au lieu d'un chiffre faux.

## Limites de ces services

- Ils demandent un forfait payant (ou un forfait ChatGPT éligible) et le CLI connecté sur l'ordinateur de Marinara.
- Aucun d'eux ne propose d'embeddings (des représentations numériques du texte). La recherche sémantique dans les lorebooks et le rappel de mémoire ont besoin d'un compte séparé pour les embeddings.
- **Send test message** (envoyer un message de test) exige de choisir d'abord un modèle, sauf pour Grok CLI.

## Guides associés

- [Se connecter à un fournisseur d'IA](connecting-to-a-provider.md)
- [Fournisseurs d'IA pris en charge](providers-reference.md)
