# Référence de configuration du serveur

Ce guide liste les réglages du serveur que tu peux modifier avec des variables d'environnement, c'est-à-dire des réglages que le serveur lit dans un fichier texte simple nommé `.env`. Marinara fonctionne sans aucune configuration. La plupart des gens n'en ont besoin que pour laisser d'autres appareils se connecter, protéger un serveur partagé, déplacer le dossier de données, rendre le log – le journal du serveur – plus détaillé ou laisser plus de temps aux tâches lentes.

Tes comptes d'IA, tes personnages et tes options de chat se règlent dans l'application. Pour ajouter un compte d'IA, consulte [Se connecter à un fournisseur d'IA](connections/connecting-to-a-provider.md).

<a id="edit-the-env-file"></a>

## Modifier le fichier .env

Marinara crée un fichier `.env` vide au premier démarrage. Chaque ligne a la forme `KEY=value`. Les lignes qui commencent par `#` sont des commentaires.

| Installation | Où se trouve `.env` |
| --- | --- |
| Application de bureau | Le [dossier de données](installation/desktop-app.md#find-your-data-and-settings) de l'application |
| Installation depuis les sources, avec l'installateur Windows ou dans Termux | Le dossier racine du projet |
| Image Docker ou Podman officielle | `/app/data/.env`, dans le même volume que tes données |
| Application Android et application pour iPhone et iPad | Nulle part. Un téléphone n'a pas de fichier de ce genre à modifier. |

1. Ouvre `.env.example` dans le dossier racine du projet. Il liste la plupart des réglages avec leur valeur par défaut. Avec l'application de bureau ou un conteneur, lis [`.env.example` sur GitHub](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/.env.example).
2. Copie la ligne voulue dans `.env`.
3. Change la valeur après `=` et enregistre le fichier.

```text
PORT=8080
BASIC_AUTH_USER=alice
BASIC_AUTH_PASS=correct-horse-battery-staple
```

`.env` contient des données, ce n'est pas un script shell. Marinara n'exécute ni `$`, ni `$(...)`, ni aucune autre syntaxe shell dans une valeur. Au démarrage du serveur, une valeur déjà définie dans l'environnement du lanceur ou de l'application de bureau l'emporte sur la même entrée de `.env`. Si tu enregistres `.env` pendant que le serveur tourne, chaque entrée du fichier s'applique, même face à une telle valeur. Les réglages [lus uniquement au démarrage](#restart-or-hot-reload) gardent la valeur de l'environnement.

Le serveur lit `.env` quelle que soit la façon dont tu le démarres. Les lanceurs (`start.bat`, `start.sh`, `start-termux.sh`) définissent aussi `HOST=0.0.0.0` pour que les autres appareils puissent se connecter, et ouvrent ton navigateur une fois le serveur prêt. `AUTO_OPEN_BROWSER=false` empêche cette ouverture. Avec `pnpm start` seul et dans l'application de bureau, le serveur n'écoute que sur cet ordinateur, sauf si tu définis `HOST`.

L'application de bureau définit elle-même son dossier de données et son fichier `.env`, et ignore `DATA_DIR` et `MARINARA_ENV_FILE` dans ce `.env`. Pour déplacer les données, voir [Déplacer le dossier de données](installation/desktop-app.md#move-the-data-folder). Un chemin relatif dans le `.env` de l'application part du dossier qui contient ce `.env`.

<a id="restart-or-hot-reload"></a>

## Redémarrage ou rechargement à chaud

Marinara surveille `.env` pendant son exécution. La plupart des réglages s'appliquent presque aussitôt, sans redémarrage. Avec `LOG_LEVEL=info` ou `debug`, le log affiche une ligne `[env-watcher]` à chaque changement. Si la surveillance ne peut pas démarrer, le serveur vérifie le fichier toutes les 30 secondes et l'indique dans le log.

Si tes modifications ne sont pas prises en compte, par exemple quand tu modifies le fichier depuis une autre machine ou dans un montage lié (bind mount) de conteneur, définis `MARINARA_ENV_WATCH=poll`. Pour désactiver la surveillance, définis `MARINARA_ENV_WATCH=0`. Ce sont deux options avancées.

Ces réglages ne sont lus qu'au démarrage. En changer un demande un redémarrage, et le log te prévient :

- `PORT`, `HOST`, `SSL_CERT` et `SSL_KEY`
- `DATA_DIR`, `FILE_STORAGE_DIR`, `ENCRYPTION_KEY` et `MARINARA_EAGER_STORAGE`
- `MARINARA_ENV_FILE`, `MARINARA_ENV_WATCH` et `TZ`
- `AUTO_OPEN_BROWSER` et `AUTO_CREATE_DEFAULT_CONNECTION`
- `LOG_DISABLE_REQUEST_LOGGING` et `LOG_FORMAT`
- `STORAGE_CACHE_WINDOWS_BOOT_ID`, `SHUTDOWN_WINDOWS_CONSOLE_SIGNALS` et `SHUTDOWN_FORCE_EXIT_ON_REPEAT`
- Les délais d'expiration et les réglages d'interrogation pour l'image, la vidéo, les sprites et ComfyUI : `IMAGE_GEN_TIMEOUT_MS`, `IMAGE_GEN_MAX_RESPONSE_BYTES`, `VIDEO_GEN_TIMEOUT_MS`, `VIDEO_GEN_MAX_RESPONSE_BYTES`, `SPRITE_GENERATION_TIMEOUT_MS`, `SPRITE_ANIMATED_FFMPEG_TIMEOUT_MS`, `COMFYUI_GEN_TIMEOUT` et les cinq réglages `*_VIDEO_POLL_INTERVAL_MS`

Les lanceurs lisent `AUTO_UPDATE_ENABLED` avant le démarrage du serveur. Une modification s'applique donc à partir du lancement suivant, et le log ne te prévient pas.

Les réglages de contrôle d'accès et les secrets (`BASIC_AUTH_USER`, `BASIC_AUTH_PASS`, `IP_ALLOWLIST`, `ADMIN_SECRET`, `CSRF_TRUSTED_ORIGINS`) n'ont pas besoin de redémarrage.

<a id="access-control"></a>

## Contrôle d'accès

Le contrôle d'accès décide qui peut joindre un serveur en cours d'exécution. Pour une marche à suivre et des exemples, consulte [Accès à distance : connexion et liste d'autorisation d'IP](REMOTE_ACCESS.md).

Tu peux aussi définir la connexion sans `.env` : utilise **Paramètres → Avancé → Accès** dans un navigateur déjà connecté, ou le code de configuration à usage unique affiché dans le log du serveur. Le serveur n'affiche ce code que tant qu'aucune connexion n'est définie et qu'il écoute au-delà du loopback. La connexion est enregistrée dans `DATA_DIR/.remote-login.json`. `node scripts/reset-login.mjs` (à lancer dans le dossier de Marinara) la supprime et déconnecte chaque navigateur. Une connexion définie dans `.env` l'emporte. Pour modifier ou supprimer la connexion, il faut le mot de passe actuel. Pour les proxys de connexion, consulte [Proxys de connexion (forward auth)](REMOTE_ACCESS.md#login-proxies-forward-auth).

Termes employés ci-dessous :

- **Loopback** : l'ordinateur sur lequel tourne le serveur, à l'adresse `127.0.0.1` ou `localhost`.
- **Plage CIDR** : une façon abrégée d'écrire un bloc d'adresses IP, comme `192.168.1.0/24`.
- **Basic Auth** : un nom d'utilisateur et un mot de passe envoyés avec chaque requête. Les scripts et les clients d'API l'utilisent, et les navigateurs utilisent la page `/login`. Ces identifiants sont encodés, pas chiffrés : utilise donc le HTTPS sur un serveur public.

Sans connexion définie, le serveur n'accepte que les sources de confiance : le loopback, les adresses de `IP_ALLOWLIST`, Tailscale et le trafic du pont Docker sur le même hôte. Tous les autres, y compris ton réseau domestique, reçoivent `403 Forbidden`. Pour que d'autres appareils puissent tout simplement se connecter, le serveur doit écouter sur une adresse joignable : définis `HOST=0.0.0.0`.

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `BASIC_AUTH_USER` | vide | Nom d'utilisateur de connexion. À définir avec `BASIC_AUTH_PASS`. |
| `BASIC_AUTH_PASS` | vide | Mot de passe de connexion. Laisse l'un des deux vide pour désactiver la connexion. |
| `BASIC_AUTH_REALM` | `Marinara Engine` | Nom du realm dans le défi Basic Auth. |
| `IP_ALLOWLIST` | vide | Adresses IP ou plages CIDR séparées par des virgules, toujours autorisées. Le loopback direct est toujours autorisé. Un reverse proxy sur la même machine ne l'est pas. |
| `IP_ALLOWLIST_ENABLED` | `true` | `false` garde la liste mais cesse de l'appliquer. |
| `ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK` | `false` | Autorise l'accès sans mot de passe depuis les réseaux privés quand aucune connexion n'est définie. Exclut `100.64.0.0/10`, que les fournisseurs d'accès partagent entre leurs clients. Ajoute cette plage à `TRUSTED_PRIVATE_NETWORKS` seulement si tu lui fais confiance. |
| `ALLOW_UNAUTHENTICATED_REMOTE` | `false` | Autorise l'accès sans mot de passe depuis n'importe quelle adresse, y compris internet. Déconseillé. |
| `TRUSTED_PRIVATE_NETWORKS` | plages intégrées | Remplace les plages privées par défaut. Pense à y inclure les plages par défaut que tu veux garder. |
| `BYPASS_AUTH_TAILSCALE` | automatique | Vide : un appareil ne saute la connexion que s'il se connecte directement à l'adresse Tailscale de cet ordinateur. Tailscale Serve, Funnel ou un autre proxy exigent toujours une connexion. `true` : ancien contournement de toute la plage `100.64.0.0/10`. `false` : contrôle d'accès normal. |
| `BYPASS_AUTH_DOCKER` | automatique | Vide : ne fait confiance qu'à une interface de conteneur détectée et à sa passerelle, et seulement tant qu'aucune connexion, aucun `IP_ALLOWLIST` ni aucun `TRUSTED_AUTH_PROXY` n'est défini. `true` : réseaux anciens ou personnalisés. `false` : contrôle d'accès normal. |
| `REQUIRE_AUTH_FOR_DOCKER_PROXY` | `true` | Exige la connexion ou la liste d'autorisation pour le trafic Docker qu'un proxy relaie. Ne mets `false` que si le proxy lui-même fait connecter chaque visiteur. |
| `REQUIRE_AUTH_FOR_LOOPBACK_PROXY` | `true` | Traite comme distantes les requêtes transmises par un proxy ou un tunnel sur la même machine. Le proxy doit ajouter un en-tête de transmission comme `X-Forwarded-For` ; voir [Ajouter un en-tête de transmission](REMOTE_ACCESS.md#add-a-forwarding-header). Ne mets `false` que si le proxy lui-même fait connecter chaque visiteur. |
| `TRUSTED_AUTH_PROXY` | vide | IP ou plages CIDR d'un proxy forward auth (tinyauth, Authelia, Authentik, oauth2-proxy) qui fait connecter chaque visiteur. Ses requêtes passent outre la connexion et `IP_ALLOWLIST`. Il doit protéger chaque chemin, et Marinara ne doit pas être joignable en le contournant. |
| `TRUSTED_HOSTS` | vide | Noms d'hôte publics ou de proxy supplémentaires auxquels Marinara répond, comme `chat.example.com`. Les IP directes, `localhost`, `.local`, `.home.arpa` et les noms LAN à étiquette unique fonctionnent sans. Les noms présents dans `CSRF_TRUSTED_ORIGINS` ou `CORS_ORIGINS` sont aussi acceptés. Un appareil présent dans `IP_ALLOWLIST`, sur Tailscale ou admis par `ALLOW_UNAUTHENTICATED_PRIVATE_NETWORK` ou `ALLOW_UNAUTHENTICATED_REMOTE`, qui utilise un nom en `.local`, en `.home.arpa` ou à étiquette unique autre que le nom propre de cet ordinateur, a besoin de la connexion, sauf si ce nom figure ici. Dans Docker, indique le nom LAN que tu utilises. |
| `SSL_CERT` | vide | Chemin vers un certificat TLS. À définir avec `SSL_KEY` pour servir directement en HTTPS. |
| `SSL_KEY` | vide | Chemin vers la clé privée TLS. |
| `CSRF_TRUSTED_ORIGINS` | vide | Origines de navigateur supplémentaires autorisées à enregistrer des modifications, pour un domaine public ou un port inhabituel. La valeur littérale `null` est ignorée, y compris pour l'APK Android. |

> **Avertissement :** une large plage publique dans `IP_ALLOWLIST`, comme `0.0.0.0/0`, peut laisser entrer des clients d'internet sans connexion. N'indique que des adresses de confiance.

<a id="storage"></a>

## Stockage

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `DATA_DIR` | `packages/server/data` | Dossier racine de toutes les données utilisateur. Les images Docker utilisent `/app/data`. L'application de bureau a [son propre dossier](data/where-data-is-stored.md#find-the-data-folder) et ignore cette ligne dans son `.env`. |
| `FILE_STORAGE_DIR` | `storage` dans `DATA_DIR` | Remplace le dossier de stockage des fichiers. |
| `ENCRYPTION_KEY` | vide | Clé qui chiffre les clés API enregistrées. |
| `MARINARA_MAX_RESIDENT_CHATS` | `32` ; `8` sur SteamOS et Termux | Nombre maximal de chats gardés en mémoire en même temps. Au-delà de cette limite, le chat le moins récemment utilisé qui n'a aucune modification non enregistrée est retiré de la mémoire (jamais du disque) peu après. Une sauvegarde ou une recherche dans tous les chats charge toute la bibliothèque, qui est de nouveau retirée de la mémoire après cinq minutes d'inactivité. Un texte invalide revient à la valeur par défaut de la plateforme. Les valeurs positives inférieures à `2` deviennent `2`. `0` désactive ce retrait de la mémoire et garde tout chargé jusqu'au redémarrage. |
| `MARINARA_NODE_HEAP_MB` | la moitié de la RAM, au plus `4096`, uniquement si la limite par défaut de Node est inférieure à cette valeur ; sinon, limite de Node conservée | Limite de mémoire du serveur en Mio, lue par les lanceurs dans les variables d'environnement ou dans `.env`. Un `--max-old-space-size` explicitement défini dans `NODE_OPTIONS` est prioritaire. Si le serveur manque encore de mémoire, le lanceur le signale en termes simples et le redémarre, sauf si ce manque de mémoire est survenu dans la minute suivant le démarrage ou si le serveur a déjà redémarré trois fois dans l'heure ; dans ce cas, redémarre-le toi-même. |
| `MARINARA_EAGER_STORAGE` | désactivé | `1` charge tous les chats au démarrage. Consomme beaucoup plus de mémoire sur les gros profils. Demande un redémarrage. |

Génère une clé de chiffrement et colle-la dans `ENCRYPTION_KEY` :

```bash
openssl rand -hex 32
```

Marinara conserve tes données sous forme de simples fichiers JSON : tu peux donc copier et lire tes sauvegardes. Pour savoir ce que contient chaque dossier, consulte [Où Marinara enregistre tes données](data/where-data-is-stored.md).

Pour garder tes données sur un partage réseau, fais pointer `DATA_DIR` vers un dossier de ce partage et vérifie que le partage est connecté avant le démarrage de Marinara. Voir [Impossible d'accéder à un dossier réseau ou externe](TROUBLESHOOTING.md#cannot-access-a-network-or-external-folder).

<a id="logging-levels"></a>

## Niveaux de log

`LOG_LEVEL` définit la quantité d'informations que le serveur affiche. Il masque tout ce qui se situe sous le niveau choisi.

| Niveau | Ce que ça affiche |
| --- | --- |
| `error` | Uniquement les échecs graves. |
| `warn` | Les erreurs et les avertissements. C'est la valeur par défaut. |
| `info` | Ajoute les logs de démarrage et de chaque requête. |
| `debug` | Tout, y compris les prompts complets – les textes que Marinara envoie à l'IA – et les réponses du modèle. Produit beaucoup de texte. |

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `LOG_LEVEL` | `warn` | Le niveau ci-dessus. |
| `LOG_PRESET` | `default` | `prompt-connections` affiche le même détail de prompt et de modèle que `debug`, mais masque les lignes de requête de routine comme `GET /api/chats`. |
| `LOG_DISABLE_REQUEST_LOGGING` | `false` | `true` masque les lignes de requête de routine et garde ton niveau. Demande un redémarrage. |
| `LOG_INLINE_MEDIA` | `short` | `short` affiche les images et les autres fichiers en base64 dans la sortie de débogage sous forme d'un marqueur court indiquant leur type et leur taille. `full` les affiche en entier, ce qui peut représenter plusieurs Mo par prompt. |
| `LOG_FORMAT` | automatique | `pretty` affiche des lignes lisibles partout, par exemple pour lire les prompts affichés par **Debug mode** (mode débogage) dans `docker logs`. `json` affiche un objet JSON par ligne. Demande un redémarrage. |

Dans un terminal, le serveur affiche des lignes lisibles. Ailleurs, par exemple dans les logs Docker, un serveur de production affiche des lignes JSON. Le lanceur Termux demande des lignes lisibles. Le log du navigateur est séparé et ne dépend pas de `LOG_LEVEL`.

<a id="timeouts"></a>

## Délais d'expiration

Un délai d'expiration est la durée maximale pendant laquelle le serveur attend une tâche lente. Ouvre **Settings → Advanced → Request timeouts** (Paramètres → Avancé → Délais des requêtes) pour modifier, en secondes, les limites du texte, des agents, des prompts d'images Game, des images, des vidéos, de ComfyUI et des embeddings (des représentations numériques du texte). Des limites plus élevées aident les backends locaux lents. Elles ne peuvent pas contourner une limite fixée par le service. L'enregistrement demande l'accès d'administration du serveur.

Ces réglages s'appliquent à tous les profils et sont enregistrés à côté du `.env` actif, sous le nom `.env.timeouts.json` (ou `<custom-env-path>.timeouts.json`). Ils remplacent les variables correspondantes sans modifier `.env`. Les changements pour le texte, les agents, les prompts d'images Game et les embeddings s'appliquent aux nouvelles requêtes. Les changements pour les médias et les packages d'agents installés demandent un redémarrage. Pour revenir aux variables, supprime ce fichier et redémarre.

Les valeurs sont en millisecondes, sauf si le nom indique autre chose. Pour les délais validés du chat, des agents et des prompts d'images Game, une valeur invalide, nulle, négative ou hors plage déclenche un avertissement dans le log, et la valeur par défaut est utilisée. Pour en savoir plus sur les tâches vidéo, consulte [Vidéo de scène](media/scene-video.md).

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `CHAT_GENERATION_TIMEOUT_MS` | `300000` (5 min) | Temps jusqu'au premier token et intervalle entre deux fragments pour les réponses Conversation, Roleplay et Game. Un token est un petit morceau de texte. C'est aussi le budget des tâches d'arrière-plan qui n'ont pas de délai propre (Professor Mari, actualisation de Noodle, réponses de Slurp). Plage : `10000`-`3600000`. Ne change pas les délais des agents, des médias, des embeddings ni des outils. |
| `FALLBACK_FIRST_OUTPUT_TIMEOUT_MS` | `90000` (90 s) | Uniquement pour un modèle qui a un modèle **En cas d'échec** : combien de temps il peut rester silencieux avant ses premiers mots. Ensuite, le modèle **En cas d'échec** répond à sa place. Le raisonnement qu'un modèle envoie en streaming compte comme des mots. Seules les réponses en streaming ont cette échéance ; une réponse sans streaming garde les délais habituels. Plage : `10000`-`3600000`. Les modèles sans modèle **En cas d'échec** gardent `CHAT_GENERATION_TIMEOUT_MS`. |
| `AGENT_CALL_TIMEOUT_MS` | `300000` (5 min) | Durée maximale sans données avant ou pendant un appel de modèle d'agent, y compris les agents téléchargeables. Chaque réception de données remet le compteur à zéro. Plage : `10000`-`3600000`. Illustrator bénéficie toujours d'un délai d'inactivité d'au moins 30 minutes, sa valeur intégrée. |
| `GAME_DYNAMIC_IMAGE_PROMPT_TIMEOUT_MS` | `45000` (45 s) | Durée totale maximale de l'appel au modèle qui transforme une scène de Game en prompt d'image. Plage : `10000`-`3600000`. |
| `EMBEDDING_TIMEOUT_MS` | `300000` (5 min) | Temps accordé à une requête d'embedding. |
| `IMAGE_GEN_TIMEOUT_MS` | `1800000` (30 min) | Temps accordé à une requête de génération d'image. |
| `IMAGE_GEN_MAX_RESPONSE_BYTES` | `31457280` (30 Mio) | Taille maximale de réponse d'image acceptée. Augmente-la quand un ComfyUI local intègre de volumineuses métadonnées. |
| `VIDEO_GEN_TIMEOUT_MS` | `1800000` (30 min) | Temps accordé à une requête de vidéo de scène, y compris les workflows vidéo ComfyUI. |
| `VIDEO_GEN_MAX_RESPONSE_BYTES` | `167772160` (160 Mio) | Taille maximale de téléchargement de vidéo de scène acceptée. |
| `COMFYUI_GEN_TIMEOUT` | `2400` (40 min, en secondes) | Temps accordé à un workflow d'image ComfyUI une fois mis en file d'attente. |
| `SPRITE_GENERATION_TIMEOUT_MS` | `IMAGE_GEN_TIMEOUT_MS` | Temps accordé à une tâche de sprite par l'IA. |
| `CUSTOM_TOOL_TIMEOUT_MS` | `60000` (1 min) | Temps accordé à un appel d'outil personnalisé. |
| `MAX_TOOL_ROUNDS` | `100` | Nombre maximal de tours d'appel d'outils avant que le modèle doive répondre. Un tour de Game en a au plus 4, un agent 16 et un rattrapage de lorebook 64, ou cette valeur si elle est plus basse. |

Quand tu enregistres dans la galerie une image 4K provenant de l'API native Gemini, Marinara écrit l'image sur le disque au fur et à mesure de sa réception. Les limites sont fixes : 128 Mio par réponse, 80 Mio par fichier image et 20 mégapixels par image.

<a id="privileged-apis-admin_secret"></a>

## API privilégiées (ADMIN_SECRET)

Les actions destructrices ou risquées, comme les sauvegardes, l'effacement des données, l'application des mises à jour et l'installation de thèmes, demandent un secret supplémentaire en plus des contrôles d'accès habituels. Tu peux en créer un dans **Settings → Advanced → Server & updates → Admin access** (Paramètres → Avancé → Serveur et mises à jour → Accès administrateur) sur l'ordinateur du serveur lui-même (voir [Admin access](REMOTE_ACCESS.md#admin-access-and-privileged-actions)), ou définir une valeur longue et aléatoire sur le serveur :

```text
ADMIN_SECRET=replace-this-with-a-long-random-secret
```

Sur l'ordinateur du serveur lui-même, ces actions fonctionnent en général sans le secret. Une requête transmise par un proxy ou un tunnel sur cet ordinateur compte comme distante, sauf avec `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false`. Les requêtes directes depuis un autre appareil demandent le secret. Enregistre cette valeur dans **Paramètres → Avancé → Serveur et mises à jour → Accès administrateur** pour mémoriser l'accès administrateur dans ton navigateur. `ADMIN_SECRET` dans `.env` l'emporte sur un secret créé dans l'application. Sans secret d'administration, les actions privilégiées échouent depuis tout appareil autre que l'ordinateur du serveur, et le message d'erreur t'indique d'en définir un. Les agents installés fonctionnent depuis tout appareil connecté avec la connexion ; les installer, les mettre à jour et les supprimer demande le secret.

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `ADMIN_SECRET` | vide | Secret pour les actions privilégiées depuis des appareils distants. |
| `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK` | `false` | `true` exige aussi le secret sur l'ordinateur du serveur. Définis-le quand un reverse proxy ou un tunnel sur cet ordinateur publie Marinara. |
| `UPDATES_APPLY_ENABLED` | `false` | Autorise le navigateur à appliquer les mises à jour du même canal (**Apply update**, appliquer la mise à jour). Un changement de canal de publication depuis un navigateur sur l'ordinateur du serveur fonctionne sans. Installations Git uniquement. |
| `UPDATES_APPLY_DISABLED` | non défini | Refuse toute application de mise à jour côté serveur, y compris le changement de canal. L'emporte sur `UPDATES_APPLY_ENABLED`. Les lanceurs de développement et e2e le définissent. |
| `UPDATES_ALLOW_REMOTE_APPLY` | `false` | Autorise un appareil distant à appliquer les mises à jour, avec un secret valide. |
| `HAPTICS_ALLOW_REMOTE` | `false` | Autorise un appareil distant à lancer des actions haptiques, avec un secret valide. |
| `CUSTOM_TOOL_SCRIPT_ENABLED` | `false` | Active les outils de script personnalisés. Laisse-le désactivé pour les outils non fiables ou importés. Quand l'application mobile fait tourner Marinara sur le téléphone lui-même, utilise plutôt **Run custom script tools** (exécuter les outils de script personnalisés) dans **Settings → Advanced → Custom script tools** (Paramètres → Avancé → Outils de script personnalisés). |
| `MARI_DB_ALLOW_UNSAFE_TRANSFORMS` | `false` | Autorise les scripts de transformation de base de données de Professor Mari à s'exécuter sur les hôtes sans bac à sable du système (Seatbelt de macOS ou Bubblewrap de Linux, utilisés quand ils sont présents). Laisse-le désactivé, sauf si tu as relu le script. |
| `ENABLE_CUSTOM_AGENT_REPOS` | `false` | Active l'aperçu et la synchronisation manuels de dépôts d'agents GitHub dans Agent organizer. Voir [Ajouter un dépôt d'agents personnalisé](agents/agent-repositories.md#add-a-custom-agent-repository). |
| `ENABLE_EXTERNAL_EXTENSIONS` | `false` | Premier des deux réglages nécessaires pour importer des extensions tierces. Voir [Autoriser les imports tiers](extending/personal-extensions.md#allow-third-party-imports). |
| `IMPORT_ALLOWED_ROOTS` | vide | Dossiers que l'import en masse peut lire sans jeton de sélection. |
| `PROFILE_EXPORT_JSON_LIMIT_BYTES` | `268435456` (256 Mio) | Taille maximale d'un export JSON de profil que le serveur construit en une fois. |

## Autorisations pour les adresses locales

Par défaut, les requêtes sortantes vers les services d'IA, les services d'images et les webhooks refusent les adresses privées ou locales. Cela bloque la SSRF (server-side request forgery), où une requête est détournée vers une adresse interne. Les serveurs de modèles en loopback fonctionnent toujours. N'active que l'interrupteur dont tu as besoin pour un service auto-hébergé sur une autre machine du réseau privé.

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `PROVIDER_LOCAL_URLS_ENABLED` | `false` | Les URL de services d'IA peuvent atteindre des adresses privées ou du réseau local. Activé par défaut sur Android. |
| `IMAGE_LOCAL_URLS_ENABLED` | `false` | Les URL de services d'images peuvent atteindre des adresses privées ou du réseau local. ComfyUI, SwarmUI, SD Web UI et Draw Things fonctionnent sans. Les URL de résultat privées doivent quand même correspondre exactement à l'origine du service. |
| `TTS_LOCAL_URLS_ENABLED` | `false` | Les URL de synthèse vocale peuvent atteindre des adresses privées ou du réseau local. Les adresses vocales PocketTTS et compatibles OpenAI fonctionnent sans. |
| `STT_LOCAL_URLS_ENABLED` | `false` | L'URL du serveur Speech to text (reconnaissance vocale) peut atteindre des adresses privées ou du réseau local. Un serveur sur la même machine fonctionne sans. |
| `DEEPLX_LOCAL_URLS_ENABLED` | `false` | Les URL de traduction DeepLX peuvent atteindre des adresses privées ou du réseau local. |
| `WEBHOOK_LOCAL_URLS_ENABLED` | `false` | Les webhooks d'outils personnalisés peuvent atteindre des adresses privées ou du réseau local. |

Pour connecter un modèle local ou auto-hébergé, consulte [Connecter un modèle local ou auto-hébergé](connections/local-self-hosted.md).

<a id="feature-switches"></a>

## Interrupteurs de fonctions

Les comportements facultatifs du serveur, comme **Réessayer en cas d'erreur de connexion au fournisseur** ou **Réutiliser les sélections de groupe du lorebook**, se trouvent dans **Settings → Advanced → Features** (Paramètres → Avancé → Fonctions). Tous sont désactivés par défaut. Quelques-uns ont une variable qui l'emporte sur l'interrupteur lorsqu'elle est définie. Voir [Interrupteurs de fonctions](settings/features.md).

<a id="marinara-notices"></a>

## Avis de Marinara

Les avis sont de courts avertissements des mainteneurs, par exemple sur un problème de sécurité ou une étape manuelle que ta version exige. Ils s'affichent sous forme de bandeau.

- Au démarrage, puis toutes les heures, le serveur télécharge un petit fichier, `notices.json`, depuis la branche `notices` du dépôt Marinara Engine. Il ne garde que les avis qui visent ta version. Ton navigateur demande ces avis à ton propre serveur une fois au chargement de la page, puis toutes les heures.
- Si un téléchargement échoue, le serveur garde les avis qu'il a déjà et le démarrage n'est pas retardé.
- La requête n'envoie aucune donnée sur toi, tes chats ou tes réglages. Seuls les mainteneurs peuvent modifier la branche `notices`, et chaque modification est relue.
- Un avis est du texte brut, avec une limite de taille. Les liens ne sont conservés que s'ils pointent vers `https://github.com/Pasta-Devs/`. Un avis ne peut rien installer, exécuter ni modifier.
- Toi seul vois les avis : sur l'ordinateur du serveur, depuis une adresse de `IP_ALLOWLIST`, ou après ta connexion. Les autres visiteurs reçoivent une liste vide.

Pour désactiver les avis, définis `MARINARA_NOTICES_ENABLED=false`. Quand l'application mobile fait tourner Marinara sur le téléphone lui-même, désactive plutôt **Marinara notices** (avis de Marinara) dans **Settings → Advanced → Background requests** (Paramètres → Avancé → Requêtes en arrière-plan).

> **Avertissement :** sans les avis, Marinara ne peut pas t'informer des correctifs de sécurité ni des étapes requises. Surveille toi-même les [versions GitHub](https://github.com/Pasta-Devs/Marinara-Engine/releases).

Les forks peuvent faire pointer `MARINARA_NOTICES_URL` vers leur propre fichier.

Pour trouver le serveur des avis, et le proxy quand un [proxy sortant](#outbound-http-proxy) est activé, Marinara lit le fichier hosts et interroge directement les serveurs DNS. Les noms que seul ton réseau local connaît, comme les noms en `.local` ou les noms courts sans domaine autres que `localhost`, ne fonctionnent pas. Sur Termux, les serveurs DNS sont ceux de `$PREFIX/etc/resolv.conf` : `8.8.8.8` et `8.8.4.4` de Google, sauf si tu modifies ce fichier.

<a id="background-model-list-refresh"></a>

## Actualisation des listes de modèles en arrière-plan

Environ une minute après son démarrage, puis une fois par jour, le serveur actualise les listes de modèles que Marinara enregistre pour les services en ligne. Il ignore les connexions en attente de vérification et celles des comptes désactivés. Il ignore aussi les serveurs marqués comme locaux et ceux qu'il reconnaît comme locaux à leur adresse, par exemple `localhost` ou une adresse IP privée.

Le serveur ignore les listes qu'il a récupérées au cours des 12 dernières heures. Si plusieurs modèles partagent une liste, il ne l'actualise qu'une fois. En cas d'échec, il attend un jour avant de réessayer pour cette liste. Chaque nouvel échec double le délai, jusqu'à une semaine au maximum.

Pour désactiver l'actualisation en arrière-plan, définis `MODEL_CATALOG_REFRESH=false` et redémarre le serveur. La valeur doit être exactement `false`. Quand l'application mobile fait tourner Marinara sur le téléphone lui-même, désactive plutôt **Background model list refresh** (actualisation des listes de modèles en arrière-plan) dans **Settings → Advanced → Background requests**, puis ferme l'application et rouvre-la. Dans **Connections** (Connexions), tu peux toujours actualiser la liste manuellement avec **Refresh model list** (actualiser la liste des modèles).

<a id="optional-multiplayer"></a>

## Multijoueur facultatif

<a id="turn-on-multiplayer"></a>
<a id="host-a-room"></a>
<a id="join-a-room"></a>
<a id="play-game-mode-as-a-party"></a>
<a id="manage-your-character"></a>
<a id="move-and-fight-together"></a>
<a id="share-a-scene"></a>

Le multijoueur permet à des amis de partager une session en mode Conversation, en Roleplay ou en Game mode, chacun depuis sa propre installation de Marinara. Il est désactivé par défaut. Pour les étapes, les avertissements et les limites, consulte [Multijoueur](settings/multiplayer.md).

<a id="prepare-the-hosts-https-address"></a>

Ces variables activent le multijoueur et définissent le certificat du salon :

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `MULTIPLAYER_ENABLED` | `false` | Seule la valeur exacte `true` donne accès aux commandes dans **Réglages → Avancé → Multijoueur**. Demande un redémarrage. |
| `MULTIPLAYER_SSL_CERT` | vide | Certificat du serveur du salon. À définir avec `MULTIPLAYER_SSL_KEY`. Quand les deux sont vides, le salon utilise `SSL_CERT` et `SSL_KEY`. Voir [Préparer l'adresse HTTPS de l'hôte](settings/multiplayer.md#prepare-the-hosts-https-address). |
| `MULTIPLAYER_SSL_KEY` | vide | Clé privée du serveur du salon. Définir un seul des deux réglages bloque l'hébergement. |

## Agents et extensions

<a id="custom-agent-imports"></a>
<a id="custom-agent-repositories"></a>
<a id="external-extensions"></a>

Les agents officiels s'installent depuis **Agents → Agent organizer** dans `DATA_DIR/capability-packages`. Les [fichiers d'agents](agents/agent-repositories.md#allow-custom-agent-imports), les [dépôts d'agents GitHub](agents/agent-repositories.md#add-a-custom-agent-repository) et les [extensions tierces](agents/agent-repositories.md#allow-external-extensions) provenant d'autres personnes sont bloqués par défaut. `ENABLE_CUSTOM_AGENT_REPOS` et `ENABLE_EXTERNAL_EXTENSIONS`, dans [API privilégiées](#privileged-apis-admin_secret), constituent la partie serveur de leur déblocage. Pour les étapes et ce que chaque source peut faire, consulte [Dépôts d'agents et extensions externes](agents/agent-repositories.md).

## Référence complète des variables d'environnement

Les tableaux ci-dessus couvrent le contrôle d'accès, le stockage, le log, les délais d'expiration, les actions privilégiées et les autorisations pour les adresses locales. Les autres réglages sont ici.

### Serveur et démarrage

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `PORT` | `7860` | Port sur lequel le serveur écoute. Garde la même valeur sur Android, Docker et Termux. |
| `HOST` | `127.0.0.1` (`0.0.0.0` dans les lanceurs et les images Docker) | Interface réseau sur laquelle écouter. Utilise `0.0.0.0` pour un accès depuis le réseau local. Le fichier Compose par défaut ne publie le port Docker que sur `127.0.0.1`. |
| `MARINARA_ANDROID_SECRET` | vide | Secret interne pour les installations Termux gérées par l'APK. L'APK Termux le crée et le lanceur Termux l'exporte. Ne demande jamais aux utilisateurs de le définir. Doit faire exactement 64 caractères hexadécimaux. Une valeur non vide invalide fait échouer les requêtes locales de l'appareil avec HTTP 503. |
| `MARINARA_ANDROID_SECRET_FILE` | `~/.marinara-engine/android-secret` | Fichier de secret utilisé par le lanceur Termux et la commande `mari` locale. L'APK et le lanceur le gèrent. |
| `AUTO_OPEN_BROWSER` | `true` | Indique si les lanceurs ouvrent l'URL de l'application. `false` empêche cette ouverture. L'installation gérée par l'APK la désactive. |
| `AUTO_UPDATE_ENABLED` | `true` | Indique si les lanceurs basés sur Git récupèrent et appliquent les mises à jour avant le démarrage. `false` les désactive à partir du lancement suivant. Le lanceur vérifie quand même, en lecture seule, s'il existe des versions plus récentes et affiche un rappel. `--skip-update` ignore les deux vérifications pour un seul démarrage. |
| `MARINARA_NOTICES_ENABLED` | `true` | Indique si le serveur récupère les avis des mainteneurs. Voir [Avis de Marinara](#marinara-notices). |
| `MARINARA_NOTICES_URL` | `notices.json` de la branche `notices` | Remplace le fichier d'avis, pour les forks et les miroirs. Il est validé de la même façon, et les liens hors de `https://github.com/Pasta-Devs/` sont supprimés. L'hôte de cette URL doit figurer dans le fichier hosts ou dans le DNS. Voir [Avis de Marinara](#marinara-notices). |
| `MODEL_CATALOG_REFRESH` | `true` | Indique si le serveur actualise en arrière-plan les listes de modèles enregistrées. Voir [Actualisation des listes de modèles en arrière-plan](#background-model-list-refresh). |
| `MARINARA_ENV_FILE` | `.env` à la racine du projet | Chemin de remplacement pour le fichier `.env`. À définir avant le démarrage. |
| `MARINARA_MEDIA_GENERATION_CONCURRENCY` | `4` | Nombre maximal de requêtes d'image ou de vidéo simultanées, pour tout le serveur. Baisse-le à 1-2 si un ComfyUI ou un SwarmUI local manque de VRAM. `0` supprime la limite. Les valeurs invalides sont ignorées avec un avertissement. Le travail par lots n'occupe jamais le dernier emplacement. S'ajoute à **Mettre en file les requêtes d'image et de vidéo**, un réglage de **Réglages → Images et vidéo → Générations en général** activé par défaut, qui met en file d'attente les tâches d'image et de vidéo par compte. |
| `MARINARA_MEDIA_GENERATION_WAIT_TIMEOUT_MS` | `600000` (10 min) | Durée pendant laquelle une requête attend un emplacement libre avant d'échouer. `0` attend indéfiniment. |
| `MARINARA_SHARED_GPU_HOSTS` | vide | Liste de `host:port` séparés par des virgules pour un GPU partagé entre un modèle local et un backend local d'images ou de vidéos, comme llama-swap. Les requêtes de texte et de médias vers un hôte de la liste passent à tour de rôle : une image ne peut donc pas attendre indéfiniment derrière les réponses du chat. Une image ou un clip attend au maximum `MARINARA_MEDIA_GENERATION_WAIT_TIMEOUT_MS`. Les embeddings ne sont pas mis en attente. S'applique aux nouvelles requêtes sans redémarrage. |
| `MARINARA_ENV_WATCH` | `1` | Façon dont `.env` est surveillé. Par défaut : des événements de modification (appliqués après un délai d'environ 250 ms), avec une vérification toutes les 30 secondes en repli. `poll` : toujours la vérification toutes les 30 secondes. `0` : désactivé. Voir [Redémarrage ou rechargement à chaud](#restart-or-hot-reload). |
| `TZ` | valeur système par défaut | Fuseau horaire de repli de l'hôte pour les tâches du serveur, comme `Europe/Warsaw`. Laisse-le non défini ou vide pour utiliser le fuseau horaire de l'hôte. Un réglage **Schedule timezone** (fuseau horaire de l'emploi du temps) enregistré en mode Conversation a la priorité pour les emplois du temps. |
| `CORS_ORIGINS` | vide | Origines de navigateur sur une autre adresse autorisées à faire des requêtes multi-origines. Les pages de Marinara elle-même et le serveur de développement Vite n'ont besoin d'aucune entrée. Sur une installation Android gérée par l'APK, les pages servies sur le téléphone lui-même ne sont jamais autorisées. |
| `AUTO_CREATE_DEFAULT_CONNECTION` | `true` | Indicateur hérité. Les builds actuelles n'embarquent aucune clé de démarrage : il ne crée donc rien. Ajoute ton propre compte dans l'application. |

Le réglage **Schedule timezone** utilise par défaut le fuseau horaire de ton appareil. Tu peux le changer pendant la configuration d'une Conversation, dans les Chat settings (réglages du chat) d'une Conversation ou dans l'éditeur d'emploi du temps du personnage. C'est un réglage global unique, partagé par tous les chats Conversation et synchronisé avec les autres clients du même serveur.

### Outils de médias et de sprites

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `FFMPEG_PATH` | vide | Chemin vers `ffmpeg`, utilisé pour les GIF d'expression animés. À défaut, le `ffmpeg` de ton PATH est utilisé. |
| `SPRITE_ANIMATED_FFMPEG_TIMEOUT_MS` | `180000` (3 min) | Temps accordé pour convertir un clip d'expression animé. |
| `SPRITE_BACKGROUND_REMOVAL_ENGINE` | `auto` | `auto` essaie d'abord le nettoyage intégré, puis l'outil d'IA facultatif. `builtin` n'utilise que le nettoyage intégré. `backgroundremover` impose l'outil d'IA. |
| `BACKGROUNDREMOVER_AUTO_INSTALL` | `false` | `true` installe au lancement l'outil facultatif de suppression d'arrière-plan par l'IA. |
| `BACKGROUNDREMOVER_COMMAND` | vide | Chemin vers un programme `backgroundremover` du système. |
| `BACKGROUNDREMOVER_PYTHON` | vide | Chemin vers un Python où `backgroundremover` est installé. |
| `BACKGROUNDREMOVER_TIMEOUT_MS` | `600000` (10 min) | Temps accordé à un appel de suppression d'arrière-plan par l'IA. |

### Fournisseurs de vidéo de scène

Les comptes vidéo se configurent dans l'application. Ces réglages ne font qu'ajuster les tâches. Les valeurs sont en millisecondes.

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `GOOGLE_VEO_VIDEO_POLL_INTERVAL_MS` | `10000` | Fréquence à laquelle le serveur vérifie une tâche vidéo Google. |
| `XAI_VIDEO_POLL_INTERVAL_MS` | `5000` | Fréquence à laquelle il vérifie une tâche xAI Imagine. |
| `OPENROUTER_VIDEO_POLL_INTERVAL_MS` | `10000` | Fréquence à laquelle il vérifie une tâche vidéo OpenRouter. |
| `SEEDANCE_VIDEO_POLL_INTERVAL_MS` | `10000` | Fréquence à laquelle il vérifie une tâche Seedance. |
| `KLING_VIDEO_POLL_INTERVAL_MS` | `10000` | Fréquence à laquelle il vérifie une tâche Kling. |
| `VIDEO_REFERENCE_PUBLIC_BASE_URL` | vide | Adresse HTTPS publique de ce serveur, pour les services qui doivent récupérer une image de référence par URL. |

<a id="lorebooks"></a>

### Lorebooks

Tous sont désactivés par défaut. `LOREBOOK_STABLE_GROUP_WINNERS` et `LOREBOOK_COMPACT_STORED_SCANS` s'appliquent à la génération suivante après un changement de `.env`, et `LOREBOOK_NEW_BOOK_VECTORS` au prochain lorebook créé. Quand ils sont définis, `LOREBOOK_STABLE_GROUP_WINNERS` et `LOREBOOK_NEW_BOOK_VECTORS` l'emportent sur leurs interrupteurs dans **Réglages → Avancé → Fonctionnalités**. Voir [Interrupteurs de fonctionnalités](settings/features.md).

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | `false` | Garde le même gagnant de groupe d'inclusion par chat tant que les candidats ne changent pas, au lieu d'un nouveau tirage à chaque génération. Garde stable le début du prompt pour le cache de prompt du fournisseur. |
| `LOREBOOK_NEW_BOOK_VECTORS` | `false` | Active **Vecteurs** dès la création des nouveaux lorebooks, pour que leurs entrées puissent être vectorisées et retrouvées par leur sens immédiatement. S'applique aux lorebooks créés dans l'application, importés sans réglage propre, ou créés par Game mode et Lorebook Keeper. Les lorebooks créés par Professor Mari démarrent déjà avec **Vecteurs** activé. Les lorebooks existants gardent leur propre réglage. |
| `LOREBOOK_COMPACT_STORED_SCANS` | `false` | Ne stocke le texte intégral des entrées activées que sur le message d'assistant ou de narrateur le plus récent. Les anciens messages gardent les identifiants, les clés et les scores des entrées. Réduit fortement la taille des chats à gros lorebooks. Si des messages plus récents sont supprimés, Active context et les nouvelles tentatives d'agents affichent le texte actuel de l'entrée pour le message redevenu le plus récent. |

`scripts/compact-lorebook-scans.mjs` applique la même règle aux anciens chats. Arrête d'abord le serveur. C'est une simulation, sauf si tu passes `--apply`, et le script sauvegarde les deux tables de messages avant d'écrire.

<a id="robustness"></a>

### Robustesse

Par défaut, seul `STORAGE_YIELDING_SERIALIZE` est activé. Les autres réglages sont désactivés. `STORAGE_CACHE_WINDOWS_BOOT_ID`, `SHUTDOWN_WINDOWS_CONSOLE_SIGNALS` et `SHUTDOWN_FORCE_EXIT_ON_REPEAT` demandent un redémarrage. Les autres s'appliquent après une modification de `.env`. Quand `PROVIDER_RETRY_TRANSIENT_ERRORS` est défini, il l'emporte sur son interrupteur dans **Paramètres → Avancé → Fonctionnalités**. Voir [Interrupteurs de fonctions](settings/features.md).

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | `false` | Réessaie une connexion refusée ou injoignable, ou une erreur 502 ou 503, au plus deux fois avec une attente de 5 s au maximum, et seulement avant que du texte te parvienne. Une 504 ou une connexion coupée n'est jamais réessayée. Ne sert pas quand le compte a une solution de repli, qui est alors essayée immédiatement. Un hôte qui échoue lentement peut retarder l'erreur d'environ 20 s. |
| `STORAGE_SKIP_UNCHANGED_WRITES` | `false` | Un enregistrement évite de réécrire un fichier de chat ou `manifest.json` quand son contenu correspond à ce que ce serveur a écrit en dernier et que le fichier sur disque n'a pas changé. Un fichier tout juste restauré depuis son `.bak` est toujours réécrit. |
| `STORAGE_YIELDING_SERIALIZE` | `true` | Prépare et écrit les gros fichiers de chat par petites tranches, pour que l'enregistrement d'un très long chat ne mette pas les autres requêtes en pause. Les octets écrits sont identiques. Avec `false`, chaque fichier est enregistré en une seule étape. |
| `STORAGE_CACHE_WINDOWS_BOOT_ID` | `false` | Windows uniquement. Mémorise jusqu'au prochain redémarrage, dans `.writer-boot-id.json` sous `DATA_DIR`, la vérification de l'heure de démarrage que le verrou de stockage effectue à chaque lancement (environ 1,5 à 2 s de PowerShell). |
| `SHUTDOWN_WINDOWS_CONSOLE_SIGNALS` | `false` | Windows uniquement. <kbd>Ctrl</kbd>+<kbd>Break</kbd> et la fermeture de la console arrêtent aussi proprement le serveur et écrivent les enregistrements en attente. Une fermeture de console reçoit des délais plus courts pour tenir dans les quelque 5 s que Windows accorde. |
| `SHUTDOWN_FORCE_EXIT_ON_REPEAT` | `false` | Un nouvel appui sur <kbd>Ctrl</kbd>+<kbd>C</kbd> ou <kbd>Ctrl</kbd>+<kbd>Break</kbd> plus de 1,5 s après le premier arrête immédiatement le serveur. Des enregistrements non écrits peuvent être perdus. Sans ce réglage, les répétitions sont ignorées et la limite d'arrêt de 8 s s'applique. |
| `SHUTDOWN_EARLY_FLUSH` | `false` | Commence à écrire les enregistrements en attente dès qu'un signal d'arrêt arrive, pendant que les connexions se ferment encore. Le redémarrage depuis Advanced settings ne l'utilise pas. |
| `SHUTDOWN_RUNTIME_STOP_BUDGET_MS` | `0` | Durée pendant laquelle un signal d'arrêt attend les runtimes d'arrière-plan (packages, extensions, modèle intégré) avant de fermer le stockage. `0` les attend tous. `2500` au maximum, pour que le stockage se ferme dans la limite de 8 s. Le redémarrage depuis Advanced settings attend toujours tous les runtimes. |

<a id="integrations-and-extras"></a>

### Intégrations et extras

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `CLAUDE_SUBSCRIPTION_DOWNLOAD_CLI` | `true` | Indique si Marinara peut télécharger son propre Claude Code pour les comptes **Claude (Subscription)**. Il ne le fait que là où Marinara n'a pas de copie fournie, comme dans l'application de bureau, et quand l'ordinateur n'a pas de Claude Code assez récent. Le téléchargement démarre la première fois que tu testes le compte ou que tu envoies un message avec. `false` ne télécharge jamais ; installe alors Claude Code toi-même. |
| `CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI` | `true` | Indique si les comptes **Claude (Subscription)** utilisent le Claude Code de cet ordinateur quand il est au moins aussi récent que la copie fournie. Android n'a pas de copie fournie et a besoin que ce réglage reste activé. `false` utilise toujours la copie fournie ou, dans l'application de bureau, la copie que Marinara télécharge. S'applique en moins de cinq minutes. |
| `DOCS_I18N_BASE_URL` | branche `docs-i18n` officielle | Source de téléchargement des packs de langue de la documentation et de l'interface. Les packs de l'interface utilisent son sous-arbre `ui/`. Doit être un hôte public `https://`. |
| `GIPHY_API_KEY` | vide | Clé Giphy pour la recherche de GIF en mode Conversation. La recherche reste désactivée tant que tu ne l'as pas définie. Aucun redémarrage nécessaire. |
| `INTIFACE_URL` | `ws://127.0.0.1:12345` | Adresse par défaut de l'application haptique Intiface. |
| `SPOTIFY_REDIRECT_URI` | déduite de la requête | Remplace l'URL de rappel de connexion Spotify. À définir quand le TLS est terminé en amont. |
| `MARI_WIKI_CONTENT_MAX_BYTES` | `50000` | Taille maximale du contenu d'une page de wiki que Professor Mari lit avant de le rogner. |
| `MARI_WIKI_REQUEST_TIMEOUT_MS` | `30000` | Temps accordé à une requête wiki de Professor Mari. |
| `MARI_WIKI_CACHE_TTL_MS` | `300000` | Durée pendant laquelle Professor Mari garde en cache une lecture de wiki. |
| `SIDECAR_RUNTIME_INSTALL_ENABLED` | `false` (le lanceur Windows le met à `true`) | Permet d'installer le runtime pour le **Built-in model** (modèle intégré) sans en-tête d'administration en loopback. |

Pour le **Built-in model**, consulte [Configuration du modèle intégré](connections/local-model.md).

<a id="outbound-http-proxy"></a>

### Proxy HTTP sortant

Certains réseaux n'accèdent à internet que par un proxy HTTP, par exemple v2rayN sans le mode TUN. Marinara peut y faire passer ses requêtes vers les services d'IA, les services d'images, les serveurs d'embeddings et le catalogue d'agents. Définis ces variables là où Marinara démarre ou dans `.env`, puis redémarre.

| Variable | Par défaut | Ce que ça fait |
| --- | --- | --- |
| `NODE_USE_ENV_PROXY` | non défini | `1` active le proxy. Sans cela, Marinara ignore les réglages de proxy, comme le fait Node.js. |
| `HTTP_PROXY` | vide | Adresse du proxy, comme `http://127.0.0.1:10809`. Utilisée pour chaque requête quand `HTTPS_PROXY` n'est pas défini. |
| `HTTPS_PROXY` | vide | Proxy pour les adresses `https://`, quand il diffère de `HTTP_PROXY`. |
| `NO_PROXY` | vide | Hôtes séparés par des virgules qui contournent le proxy. Ajoute les serveurs de modèles de ton réseau. `localhost`, `127.0.0.1` et `::1` le contournent toujours. |

## Guides associés

- [Interrupteurs de fonctions](settings/features.md)
- [Accès à distance : connexion et liste d'autorisation d'IP](REMOTE_ACCESS.md)
- [Multijoueur](settings/multiplayer.md)
- [Dépôts d'agents et extensions externes](agents/agent-repositories.md)
- [Où Marinara enregistre tes données](data/where-data-is-stored.md)
- [Se connecter à un fournisseur d'IA](connections/connecting-to-a-provider.md)
- [Vidéo de scène](media/scene-video.md)
- [Résoudre les problèmes de Marinara Engine](TROUBLESHOOTING.md)
