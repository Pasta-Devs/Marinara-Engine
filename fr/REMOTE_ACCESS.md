# Accès à distance : connexion et liste d'autorisation d'IP

Ce guide explique comment accéder à Marinara Engine depuis un autre appareil, comme ton téléphone ou un ordinateur portable, et comment empêcher les inconnus d'entrer. Il présente l'option principale : l'identification. Il couvre aussi la liste d'autorisation IP, les proxys d'identification, HTTPS, l'accès administrateur et le message CSRF de sauvegarde bloquée. La plupart de ces réglages se trouvent dans le fichier `.env` du serveur. Tu peux aussi définir les identifiants dans l'application.

Un petit lexique utilisé tout au long de ce guide :

- Fichier `.env` : un fichier de réglages en texte simple que le serveur lit. Son emplacement dépend de la façon dont tu as installé Marinara ; voir [Où se trouve le fichier .env](#where-the-env-file-lives).
- Loopback : la machine qui exécute réellement le serveur. Son adresse est `127.0.0.1` ou `localhost`.
- L'accès à distance : ouvrir Marinara depuis n'importe quel appareil AUTRE que la machine qui exécute le serveur.

<a id="access-from-a-phone-or-tablet"></a>

## Accès depuis un téléphone ou une tablette

Suis ces étapes pour ouvrir Marinara depuis un téléphone, une tablette ou un autre ordinateur sur le même réseau. Pour un appareil sur un autre réseau, utilise plutôt [Tailscale](#connect-from-anywhere-with-tailscale).

Avant de commencer, permets aux autres appareils d'accéder au serveur :

- **Lanceurs** (`start.bat`, `start.sh`, `start-termux.sh`, l'installateur Windows) : rien à faire. Ils écoutent sur toutes les interfaces réseau.
- **Application de bureau :** suis [Permettre aux autres appareils de se connecter](installation/desktop-app.md#let-other-devices-connect).
- **Docker ou Podman :** suis [Ouvrir Marinara depuis un autre appareil](installation/containers.md#open-marinara-from-another-device).
- **`pnpm start` :** définis `HOST=0.0.0.0` dans `.env` et redémarre.
- **Application Android et application pour iPhone et iPad :** une instance de Marinara qui s'exécute dans l'application ne répond qu'à cette application ; les autres appareils ne peuvent donc pas l'ouvrir.

1. Définis des identifiants (voir [Option 1](#option-1-login-recommended)). Depuis l'autre appareil, tu peux le faire sur la page qui te bloque, avec le code de configuration à usage unique du log du serveur.
2. Sur l'ordinateur qui exécute Marinara, va dans **Paramètres → Avancé → Accès**. Sous **Open on a phone or tablet** (ouvrir sur un téléphone ou une tablette), tu vois l'adresse et son code QR, par exemple `http://192.168.1.50:7860`. S'il y a plusieurs adresses, choisis celle du réseau qu'utilise ton autre appareil.
3. Sur l'autre appareil, scanne le code QR avec l'appareil photo, ou ouvre l'adresse dans un navigateur. Dans l'[application Android](installation/android-app.md#connect-to-marinara-on-another-device) ou l'[application pour iPhone et iPad](installation/iphone-app.md#connect-to-marinara-on-another-device), connecte-toi à cette instance à la place.
4. Connecte-toi avec ton nom d'utilisateur et ton mot de passe. Pour ajouter d'autres appareils sans saisir le mot de passe, utilise **Ajouter un appareil** dans **Paramètres → Avancé → Accès**.

N'utilise pas `127.0.0.1` ni `localhost` sur l'autre appareil. Cette adresse désigne l'appareil lui-même. Dans Safari sur un iPhone ou un iPad, tu peux ensuite enregistrer Marinara sur l'écran d'accueil : voir [Ajouter à l'écran d'accueil](installation/ios-pwa.md#add-to-home-screen).

<a id="find-the-address-yourself"></a>

### Trouver l'adresse toi-même

**Accès** n'affiche aucune adresse dans Docker, car Marinara ne peut pas y voir l'adresse de l'ordinateur. Si la section indique **Marinara answers only this computer**, définis d'abord `HOST` comme ci-dessus. Pour trouver l'adresse :

- Windows (invite de commandes) : exécute `ipconfig` et lis **Adresse IPv4**.
- Linux : exécute `hostname -I`.
- macOS : exécute `ipconfig getifaddr en0`.
- Termux : le lanceur affiche l'adresse complète après `LAN access:`.

Sur l'autre appareil, ouvre `http://<address>:7860`, avec ton propre `PORT` si tu l'as changé. Dans Docker, utilise le port que tu as publié.

Si la page ne charge pas du tout, le serveur est peut-être inaccessible. Vérifie le réglage `HOST`, la valeur de `PORT` et ton pare-feu. Si tu obtiens plutôt une erreur 403, ton appareil arrive à joindre le serveur mais n'est pas encore autorisé à entrer. Vérifie à nouveau tes identifiants ou ta liste d'autorisation. Pour d'autres causes, voir [L'application ne charge pas sur mobile ou sur un autre appareil](TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

<a id="connect-from-anywhere-with-tailscale"></a>

## Se connecter de n'importe où avec Tailscale

[Tailscale](https://tailscale.com) est un réseau privé pour tes propres appareils. Utilise-le pour ouvrir Marinara sur ton téléphone ou ton ordinateur portable, chez toi ou en déplacement, sans ouvrir de ports sur ton routeur ni mettre Marinara sur l'Internet public. Marinara fait confiance aux appareils qui se connectent directement via Tailscale : tu n'as donc pas besoin de définir de connexion.

1. Installe Tailscale sur l'ordinateur qui exécute Marinara et sur ton autre appareil. Télécharge-le sur [tailscale.com/download](https://tailscale.com/download).
2. Connecte-toi à Tailscale avec le même compte sur les deux appareils.
3. Démarre Marinara avec `start.sh`, `start.bat`, `start-termux.sh` ou l'installateur Windows. Ils permettent aux autres appareils de se connecter. Si tu utilises plutôt `pnpm start`, ajoute d'abord `HOST=0.0.0.0` à ton fichier `.env` (voir [Où se trouve le fichier .env](#where-the-env-file-lives)). Pour l'application de bureau, suis [Permettre aux autres appareils de se connecter](installation/desktop-app.md#let-other-devices-connect).
4. Trouve l'adresse Tailscale de l'ordinateur qui exécute Marinara. Ouvre l'application Tailscale sur cet ordinateur, ou lance `tailscale ip -4`. L'adresse commence par `100.`, par exemple `100.101.102.103`.
5. Sur ton autre appareil, active Tailscale et ouvre `http://100.101.102.103:7860` dans un navigateur. Utilise ta propre adresse, et ton `PORT` si tu l'as changé. Marinara s'ouvre sans page de connexion.

Si la page ne se charge pas, vérifie que Tailscale est activé sur les deux appareils et que le serveur écoute sur `HOST=0.0.0.0`.

> **Remarque :** cela ne fonctionne pas pour les installations Docker. Le trafic Tailscale atteint le conteneur par la passerelle Docker : Marinara ne peut donc pas voir qu'il vient de Tailscale. Définis d'abord une connexion ([option 1](#option-1-login-recommended)), puis publie le port au-delà de `127.0.0.1`.

Les sauvegardes, les imports, les mises à jour et les autres actions risquées exigent toujours le secret d'administration depuis un appareil distant. Voir [Admin Access et actions privilégiées](#admin-access-and-privileged-actions).

## Ce que Marinara bloque par défaut

Pour protéger tes données, une installation neuve de Marinara refuse les connexions venant d'autres appareils tant que tu n'as pas mis en place un contrôle d'accès. Par défaut, seuls trois types de clients sont considérés comme fiables :

1. Loopback (`127.0.0.1` ou `::1`), c'est-à-dire la machine qui exécute le serveur elle-même. Les visiteurs transmis par un reverse proxy ou un tunnel sur la même machine ne comptent pas ; voir [Reverse proxies et tunnels sur le même ordinateur](#reverse-proxies-and-tunnels-on-the-same-computer).
2. Les appareils Tailscale de ton tailnet. Tailscale est un outil de réseau privé, et ses adresses utilisent la plage `100.64.0.0/10`.
3. Les clients Docker sur le même hôte. Marinara reconnaît les réseaux propres au conteneur et sa passerelle par défaut exacte, ce qui couvre aussi Docker Desktop et les plages d'adresses personnalisées, et uniquement si aucune connexion, aucune valeur `IP_ALLOWLIST` ni aucune valeur `TRUSTED_AUTH_PROXY` n'est définie. Avec `BYPASS_AUTH_DOCKER=true`, Marinara fait aussi confiance à toute la plage de pont réseau `172.16.0.0/12`, même après la définition d'une connexion ; voir [Contrôle d'accès](CONFIGURATION.md#access-control).

Tout le reste est bloqué tant que tu n'as pas défini de connexion : ton téléphone sur le même Wi-Fi, un client venant d'Internet, etc. Un appareil bloqué qui ouvre Marinara dans un navigateur tombe sur une page de configuration. Son titre indique **This Marinara Engine install needs a login before remote devices can connect.** La page contient un formulaire pour le code de configuration à usage unique du log du serveur : tu peux ainsi définir la connexion depuis cet appareil.

Si tu ne fais rien et ne définis jamais de mot de passe, Marinara n'accepte que ces trois sources fiables. C'est le comportement par défaut, et il est sûr.

<a id="where-the-env-file-lives"></a>

## Où se trouve le fichier .env

L'emplacement de `.env` dépend de la façon dont tu as installé Marinara : l'application de bureau le garde dans son dossier de données, Docker dans `/app/data/.env`, et les autres installations dans le dossier du projet. Marinara en crée un vide au premier démarrage. Voir [Modifier le fichier .env](CONFIGURATION.md#edit-the-env-file) pour le tableau des emplacements et la façon d'ajouter une ligne.

Ouvre le fichier `.env` avec n'importe quel éditeur de texte. La plupart des réglages d'accès prennent effet en une poignée de secondes, sans redémarrage : Basic Auth, la liste d'autorisation d'IP, le secret d'administration et les origines CSRF. Quelques réglages de bas niveau demandent encore un redémarrage, dont la variable `PORT`, la variable `HOST` et les chemins des certificats HTTPS.

Il arrive que les autres appareils n'atteignent pas du tout le serveur : la connexion expire au lieu de renvoyer une erreur 403. Dans ce cas, le serveur n'écoute sans doute que sur la machine locale. Demande-lui d'écouter sur toutes les interfaces réseau :

```env
HOST=0.0.0.0
```

Les lanceurs (`start.bat`, `start.sh`, `start-termux.sh`) définissent `HOST=0.0.0.0` pour toi. Lancer directement `pnpm start` ou l'application de bureau ne le fait pas.

Adresse de liaison par défaut selon la façon dont tu lances Marinara :

| Méthode de lancement | Valeur par défaut de `HOST` |
| --- | --- |
| `pnpm start`, `start-local.bat` | `127.0.0.1` |
| Application de bureau | `127.0.0.1`, sauf si son `.env` définit `HOST` |
| `start.sh`, `start.bat`, installateur Windows, `start-termux.sh` | `0.0.0.0` |
| Image Docker | `0.0.0.0` dans le conteneur |
| `docker-compose.yml` | Publie le port sur `127.0.0.1` uniquement |

## Quelle option choisir

Lis les cas suivants dans l'ordre et arrête-toi au premier qui te correspond.

1. Tu te connectes uniquement en direct via Tailscale, ou uniquement depuis des conteneurs Docker sur le même hôte. Avec `pnpm start`, les clients Tailscale directs passent sans connexion ; définis `HOST=0.0.0.0` pour qu'ils puissent joindre le serveur. Le fichier Compose par défaut publie uniquement sur `127.0.0.1`. Si tu publies le port au-delà du loopback pour qu'un appareil Tailscale puisse le joindre, définis d'abord une connexion. Docker la demande alors à chaque appareil, appareils Tailscale compris, car Docker les voit à l'adresse de la passerelle. Voir [Exception pour Tailscale et Docker](#tailscale-and-docker-bypass).
2. Tu veux ouvrir Marinara depuis un téléphone, une tablette ou un ordinateur portable, sur le Wi-Fi de la maison. Définis une connexion (option 1 ci-dessous).
3. Tu exposes Marinara sur Internet. Définis une connexion et utilise le HTTPS.
4. Un proxy de connexion de ton réseau, comme tinyauth, Authelia ou Authentik, fait déjà connecter chaque visiteur. Lis [Proxys de connexion (forward auth)](#login-proxies-forward-auth).

Une connexion est le choix le plus souple. Elle fonctionne depuis n'importe quelle IP, ne demande aucune configuration sur chaque appareil, et chaque navigateur reste connecté.

<a id="option-1-login-recommended"></a>

## Option 1 : Connexion (recommandée)

Une connexion est un nom d'utilisateur et un mot de passe que chaque appareil distant doit fournir. Tu peux la définir de trois façons :

- **Dans les réglages.** Dans un navigateur déjà connecté, ou sur l'ordinateur qui fait tourner Marinara (ouvre `http://localhost:7860`), va dans **Settings → Advanced → Access** (Paramètres → Avancé → Accès). Définis un nom d'utilisateur et un mot de passe sous **Remote login** (connexion distante). Tant qu'aucune connexion n'existe, un appareil que Marinara refuse, comme le navigateur d'un hôte Docker, peut saisir le code de configuration du log du serveur au même endroit.
- **Avec le code de configuration, depuis n'importe quel appareil.** Tant qu'aucune connexion n'est définie et que le serveur écoute au-delà du loopback, il affiche dans son log un code de configuration à usage unique. La ligne du log commence par `[login] One-time setup code:`. Trouve-la dans le terminal qui fait tourner Marinara. Dans Docker, lance `docker logs <container> 2>&1 | grep "setup code"`. L'avertissement de refus dans le log répète le code tant qu'aucune connexion n'existe. Ouvre ensuite Marinara sur n'importe quel appareil. La page qui bloque l'appareil contient un formulaire pour le code de configuration, un nom d'utilisateur et un mot de passe. Le code ressemble à `XXXX-XXXX-XXXX-XXXX`. Les majuscules, les espaces et les tirets n'ont pas d'importance. Chaque code ne fonctionne qu'une fois ; un redémarrage ou une réinitialisation en affiche un nouveau. Dans Docker, la page indique aussi comment définir la connexion dans le fichier `.env` du dossier de données (`/app/data/.env`) ou dans la liste `environment:` de ton fichier compose (puis lance `docker compose up -d`). Utilise cette méthode pour les installations Docker et NAS sans navigateur sur l'hôte. Quand Marinara refuse un appareil, la bannière **A device tried to connect** (un appareil a tenté de se connecter) s'affiche en haut de l'application, sur l'ordinateur qui fait tourner Marinara et dans les navigateurs connectés.
- **Dans `.env`.** Ajoute deux lignes :

```env
BASIC_AUTH_USER=alice
BASIC_AUTH_PASS=correct-horse-battery-staple
```

Une connexion dans `.env` l'emporte sur une connexion définie dans l'application, et tu ne la modifies que dans `.env`. Enregistre `.env` ; la modification prend effet en quelques secondes, sans redémarrage.

Choisis un mot de passe solide et unique. L'application demande au moins 10 caractères. Tu peux en générer un au hasard :

```bash
openssl rand -base64 24
```

Ensuite, procède ainsi depuis l'appareil distant.

1. Ouvre Marinara dans le navigateur avec l'adresse du serveur, par exemple `http://192.168.1.50:7860`.
2. Connecte-toi sur la page de connexion avec ton nom d'utilisateur et ton mot de passe.
3. L'application doit se charger. Le navigateur reste connecté jusqu'à un an, jusqu'à ce que tu te déconnectes. Les scripts et les clients d'API envoient le nom d'utilisateur et le mot de passe à chaque requête (Basic Auth).

Pour connecter un autre appareil sans retaper le mot de passe, utilise un code d'appairage. Sur un appareil déjà connecté, ouvre **Settings → Advanced → Access** et choisis **Add a device** (ajouter un appareil). Saisis ensuite le code sur la page de connexion du nouvel appareil. Le code ne fonctionne qu'une fois, pendant quelques minutes. Si le code a expiré, un message te l'indique. Crée un nouveau code. Sous **Signed-in devices** (appareils connectés), tu vois chaque appareil avec sa méthode de connexion et la date de sa première connexion. Tu peux déconnecter n'importe quel appareil, y compris celui que tu utilises. Tu peux aussi modifier ou supprimer le mot de passe. Pour cela, Marinara demande le mot de passe actuel, sauf si tu travailles sur l'ordinateur qui fait tourner Marinara ou si tu utilises un navigateur où l'[accès administrateur](#admin-access-and-privileged-actions) est enregistré.

Si tu oublies le mot de passe, lance `node scripts/reset-login.mjs` dans le dossier de Marinara, sur l'ordinateur qui fait tourner Marinara. Dans Docker, lance `docker exec <container> node scripts/reset-login.mjs`. Cette commande supprime la connexion définie dans l'application et déconnecte chaque navigateur. Si le serveur écoute au-delà du loopback, elle affiche ensuite un nouveau code de configuration. Seulement si cette commande ne fonctionne pas, supprime plutôt `.remote-login.json` et `.remote-sessions.json` du dossier de données. Avec le `/app/data` par défaut, lance `docker exec <container> rm -f /app/data/.remote-login.json /app/data/.remote-sessions.json` ; si tu as changé `DATA_DIR`, utilise ce dossier. Une connexion dans `.env` se modifie dans `.env`.

**Serveur sans interface et sans navigateur ?** Avec `pnpm start`, un serveur écoute uniquement sur le loopback et n'affiche aucun code de configuration, sauf si tu définis `HOST`. Sur ton propre ordinateur, lance `ssh -L 7860:127.0.0.1:7860 user@server`. Ouvre ensuite `http://localhost:7860` et utilise **Settings**.

Après 10 mots de passe ou codes erronés différents en 15 minutes, Marinara refuse les tentatives de connexion depuis cette adresse avec **429 Too Many Requests**, jusqu'à la fin de ces 15 minutes. Un mot de passe correct saisi avant remet le compteur à zéro. Derrière un reverse proxy ou un tunnel sur l'hôte, chaque navigateur a son propre compteur, et tous les visiteurs ensemble sont refusés après 50 essais erronés. Une connexion réussie ne remet pas ce compteur commun à zéro. Redémarrer le serveur le remet aussi à zéro. Un navigateur encore connecté continue de fonctionner : les mots de passe erronés d'autres personnes ne peuvent donc pas te bloquer l'accès depuis un appareil que tu utilises déjà. La page de connexion indique combien de minutes attendre. Si tu oublies le mot de passe, la page de connexion affiche un indice **Forgot the password?**.

Les navigateurs se connectent sur la page `/login`. `BASIC_AUTH_REALM` change le realm du défi Basic Auth pour les scripts et les clients d'API ; il ne change pas la page de connexion.

Certains clients passent outre le mot de passe, même quand Basic Auth est activé :

- Loopback (`127.0.0.1`, `::1`) : tu n'as donc jamais besoin de mot de passe sur la machine hôte elle-même. Les visiteurs transmis par un reverse proxy ou un tunnel sur cette machine en ont toujours besoin.
- Toute adresse présente dans `IP_ALLOWLIST`. Attention : définir une liste d'autorisation bloque aussi toutes les adresses absentes de cette liste (voir l'option 2).
- Le trafic Tailscale direct (`100.64.0.0/10`), sauf si tu désactives son contournement.
- Le trafic Docker de pont ou de passerelle, uniquement tant qu'aucune connexion, liste d'autorisation ni `TRUSTED_AUTH_PROXY` n'est définie (voir [Contournement Tailscale et Docker](#tailscale-and-docker-bypass)).
- L'adresse `/api/health`, pour que les outils de surveillance continuent de fonctionner. Un visiteur qui ne peut pas ouvrir l'application ne reçoit que `{"status": "ok"}` ; les détails de version, de système et de modèles restent réservés à cet ordinateur, aux réseaux de confiance et aux navigateurs connectés.

Important : Basic Auth se contente d'encoder le mot de passe, il ne le chiffre pas. N'importe qui surveillant une connexion non chiffrée peut le lire. Si tu exposes Marinara sur Internet, associe Basic Auth au HTTPS (voir plus bas).

<a id="option-2-ip-allowlist"></a>

## Option 2 : liste d'autorisation d'IP

La liste d'autorisation d'IP laisse entrer certaines adresses sans mot de passe. Elle convient bien quand tes appareils ont des adresses IP stables. Indique une liste d'adresses ou de plages, séparées par des virgules :

```env
IP_ALLOWLIST=192.168.1.0/24,203.0.113.42
```

Le `/24` de l'exemple, c'est de la notation CIDR. Le CIDR est une façon courte d'écrire toute une plage d'adresses en une seule entrée. Par exemple, `192.168.1.0/24` couvre toutes les adresses de `192.168.1.0` à `192.168.1.255`. Une adresse seule, sans barre oblique, comme `203.0.113.42`, ne correspond qu'à cet appareil-là.

Une large plage publique, comme `0.0.0.0/0`, peut laisser entrer des clients d'internet sans connexion. N'indique que des adresses de confiance.

Comment se comporte la liste d'autorisation d'IP :

- Toute adresse absente de la liste est rejetée avec une erreur **403 Forbidden**. Les pairs Tailscale et Docker de confiance et un `TRUSTED_AUTH_PROXY` passent toujours, comme le loopback.
- Un appareil listé n'évite le mot de passe que s'il ouvre Marinara par une adresse IP, `localhost`, le nom propre de cet ordinateur (comme `mypc` ou `mypc.local`) ou un nom présent dans `TRUSTED_HOSTS`. N'importe quel appareil du réseau peut répondre à la place des autres noms en `.local`, en `.home.arpa` ou en un seul mot : avec l'un de ces noms, l'appareil se connecte donc. Dans Docker, le nom du conteneur n'est pas celui de ton ordinateur : ajoute donc à `TRUSTED_HOSTS` le nom LAN que tu utilises.
- Loopback est toujours autorisé : impossible de te couper toi-même l'accès local. Les visiteurs transmis par un reverse proxy ou un tunnel sur la même machine ne sont pas du loopback : la liste d'autorisation les bloque donc. Derrière un proxy, utilise une connexion.
- Avec Docker Desktop, OrbStack et Docker sans root (rootless), tous les appareils atteignent le conteneur depuis la même adresse de passerelle : la liste d'autorisation ne peut donc pas les distinguer. Dans ce cas, utilise Basic Auth.
- Le trafic Tailscale direct contourne aussi la liste. Le trafic Docker de pont ou de passerelle ne la contourne que tant qu'aucune connexion, liste d'autorisation ni `TRUSTED_AUTH_PROXY` valide n'est définie (voir [Contournement Tailscale et Docker](#tailscale-and-docker-bypass)).
- Les entrées invalides sont ignorées et consignées dans les logs. Elles ne font pas planter le serveur.
- La liste reste stricte même quand Basic Auth est activé. Les adresses listées évitent la demande de mot de passe. Toutes les autres restent bloquées avec une erreur **403 Forbidden**, sans jamais voir de fenêtre d'identification.

La liste d'autorisation ne permet pas un montage mixte, où les appareils listés éviteraient le mot de passe pendant que tous les autres s'identifient. Si tu veux que les autres appareils s'identifient avec un mot de passe, laisse la variable `IP_ALLOWLIST` vide et utilise Basic Auth seul.

L'application de la liste se désactive un moment, sans supprimer la liste elle-même. C'est pratique quand tu cherches un problème depuis une nouvelle IP. Mets l'indicateur d'activation à false :

```env
IP_ALLOWLIST_ENABLED=false
```

<a id="private-network-bypass-reference"></a>

## Contournement du réseau privé (référence)

Quelques indicateurs suppriment ces restrictions d'accès pour un réseau privé de confiance. Ils sont réservés à des configurations particulières. Une connexion est le meilleur choix. Comme la liste d'autorisation d'IP, ils exigent dans la barre d'adresse une adresse IP, `localhost`, le nom propre de cet ordinateur ou un nom présent dans `TRUSTED_HOSTS` (voir l'[option 2](#option-2-ip-allowlist)). Voir [Contrôle d'accès](CONFIGURATION.md#access-control) pour les indicateurs et leurs risques.

<a id="tailscale-and-docker-bypass"></a>

## Contournement Tailscale et Docker

Par défaut, Marinara fait confiance à un appareil qui se connecte directement à ton réseau Tailscale. Il fait aussi confiance à l'hôte propre d'un conteneur Docker. Comme pour la liste d'autorisation d'IP, cette confiance exige dans la barre d'adresse une adresse IP, `localhost`, le nom propre de cet ordinateur ou un nom présent dans `TRUSTED_HOSTS` (voir l'[option 2](#option-2-ip-allowlist)). Une connexion, une liste d'autorisation d'IP ou `TRUSTED_AUTH_PROXY` arrête la confiance automatique envers Docker : chaque appareil a alors besoin de sa connexion ou de sa place dans la liste d'autorisation. Pour les indicateurs qui changent cela, voir [Contrôle d'accès](CONFIGURATION.md#access-control).

Docker Desktop, OrbStack et Docker sans root (rootless) font apparaître chaque appareil qui utilise un port publié à l'adresse de la passerelle Docker. Si tu publies le port sur toutes les interfaces (`-p 7860:7860`) et que tu ne définis aucune connexion, n'importe qui sur ton réseau peut entrer. Garde le port sur `127.0.0.1` ou définis d'abord une connexion. Le journal du serveur avertit de ce risque au démarrage.

<a id="reverse-proxies-and-tunnels-on-the-same-computer"></a>

## Reverse proxies et tunnels sur le même ordinateur

Un reverse proxy ou un tunnel installé sur la machine qui exécute Marinara, comme nginx, Caddy, Traefik, HAProxy, Cloudflare Tunnel, Tailscale Serve ou Funnel, ou ngrok, se connecte à Marinara depuis loopback. Marinara distingue ses visiteurs de toi grâce à l'en-tête de transmission que le proxy ajoute : `Forwarded`, `X-Forwarded-For`, `X-Real-IP`, `X-Forwarded-Host`, `X-Forwarded-Proto`, `CF-Connecting-IP`, `True-Client-IP`, les en-têtes d'identité Tailscale ou `Via`. Il traite alors chaque requête comme le visiteur distant qu'elle représente :

- La connexion s'applique (voir l'[option 1](#option-1-login-recommended)). Sans elle, les visiteurs voient la page de configuration. Définis la connexion dans **Settings** sur cet ordinateur ou dans `.env`.
- `IP_ALLOWLIST` bloque les visiteurs transmis, car le proxy masque leurs vraies adresses.
- Les actions privilégiées demandent le secret d'administration, et les fonctions réservées à loopback restent indisponibles.

Ton propre navigateur sur cette machine, ouvert sur `http://127.0.0.1:7860` ou `http://localhost:7860`, reste sans mot de passe.

<a id="add-a-forwarding-header"></a>

### Ajouter un en-tête de transmission

Le proxy doit ajouter un en-tête de transmission. Caddy, Traefik, Cloudflare Tunnel, Tailscale et ngrok en ajoutent un par défaut. nginx et HAProxy, non.

Pour nginx, ajoute cette ligne dans le bloc `location` :

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

Pour HAProxy, ajoute cette ligne dans la section `defaults` ou `backend` :

```text
option forwardfor
```

Sans en-tête de transmission, Marinara ne peut distinguer un visiteur de toi que par un en-tête Host qui désigne un autre ordinateur (un domaine ou une adresse du réseau local), par une page de navigateur sur une autre adresse, ou par HTTP/1.0, que nginx parle par défaut avant la version 1.29.7. Tout le reste compte comme cet ordinateur et évite la connexion. nginx 1.29.7 et les versions suivantes parlent HTTP/1.1 et envoient `Host: 127.0.0.1:7860` : un script qui appelle le proxy ressemble donc à ton propre navigateur. Un proxy qui transmet le Host du visiteur permet au visiteur d'envoyer `Host: localhost`. Quand Marinara voit un visiteur qu'un proxy a transmis sans en-tête de transmission, le journal du serveur l'avertit, et **Settings → Advanced → Access** liste les visiteurs du proxy sous **These can open Marinara without a password:**.

Les outils qui transmettent des connexions brutes, comme `socat` ou `ssh -R`, ne peuvent pas ajouter d'en-têtes : leur trafic paraît donc local. Ne les utilise pas pour publier Marinara.

Quand d'autres personnes peuvent atteindre le proxy, garde aussi ces deux réglages dans `.env` :

```env
REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true
MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true
```

`REQUIRE_AUTH_FOR_LOOPBACK_PROXY=true` est la valeur par défaut : les visiteurs du proxy ont besoin de la connexion. `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` fait aussi demander le secret d'administration pour les actions sensibles sur cet ordinateur, si bien qu'une requête qui passe sans en-tête ne peut toujours pas s'en servir. Définis d'abord le secret d'administration dans `.env` (voir [Définir le secret d'administration dans .env](#set-the-admin-secret-in-env)).

Si ton proxy oblige déjà chaque visiteur à se connecter avant de transmettre quoi que ce soit, lis [Proxys de connexion (forward auth)](#login-proxies-forward-auth).

<a id="login-proxies-forward-auth"></a>

## Proxys de connexion (forward auth)

Un proxy d'authentification préalable (forward auth), comme [tinyauth](https://tinyauth.app), [Authelia](https://www.authelia.com), [Authentik](https://goauthentik.io) ou oauth2-proxy, demande à chaque visiteur de se connecter avant de transmettre la requête. Si un tel proxy est le seul moyen d'atteindre Marinara, tu peux ignorer la seconde connexion de Marinara. Ne définis pas cela sans un tel proxy.

Mets l'adresse du proxy dans `.env` :

```env
TRUSTED_AUTH_PROXY=192.168.1.5
```

Marinara laisse alors passer chaque requête dont la connexion provient de cette adresse. Marinara ne demande pas sa propre connexion pour elles, et il n'affiche aucun code de configuration. Marinara vérifie l'adresse de la connexion elle-même. Il ignore pour cela les en-têtes de transmission comme `X-Forwarded-For`. Les requêtes du proxy passent aussi `IP_ALLOWLIST`, car le proxy décide qui entre. Elles ne comptent pas comme locales : les actions privilégiées demandent donc toujours le secret d'administration. **Settings → Advanced → Access** affiche **Trusted login proxy: Set** tant que le réglage est actif.

Avant de le définir :

- **Le proxy doit demander une connexion sur chaque chemin.** Cela inclut `/api/`, les connexions WebSocket et les fichiers statiques. Un chemin que le proxy laisse passer sans connexion est ouvert à tout le monde.
- **Marinara ne doit pas être joignable en contournant le proxy.** Lie Marinara à une adresse que seul le proxy peut atteindre, ou bloque son port avec un pare-feu. Dans Docker, mets le proxy et Marinara sur le même réseau Docker, donne au proxy une adresse fixe dessus, et ne publie pas le port de Marinara. Si le proxy tourne plutôt sur l'hôte Docker, publie le port uniquement sur loopback (`127.0.0.1:7860:7860`) : Docker Desktop et OrbStack montrent chaque client du réseau local d'un port publié à l'adresse de la passerelle Docker, la même adresse que le proxy. Si un autre appareil peut se connecter directement à Marinara, il passe la connexion du proxy.
- **Indique uniquement l'adresse du proxy.** Une plage doit rester dans l'espace d'adresses privées ; Marinara ignore les autres plages. Il consigne un avertissement pour chaque plage, car chaque appareil d'une plage passe la connexion.
- **Ajoute le nom public comme pour tout autre proxy.** Mets le nom d'hôte dans `TRUSTED_HOSTS` et l'origine dans `CSRF_TRUSTED_ORIGINS` (voir [Pourquoi mon enregistrement est-il bloqué (CSRF)](#why-is-my-save-blocked-csrf)).

Quand `TRUSTED_AUTH_PROXY` est défini, Marinara arrête aussi la confiance automatique envers Docker. Les visiteurs directs qui ne sont pas le proxy ont besoin de la connexion de Marinara ou de la liste d'autorisation d'IP.

Si le proxy tourne sur le même ordinateur que Marinara, utilise `TRUSTED_AUTH_PROXY=127.0.0.1` et dirige le proxy vers `127.0.0.1:7860`, pas vers `localhost:7860`. Un proxy qui appelle `localhost` peut se connecter depuis `::1`, qui ne correspond pas à `127.0.0.1`. Tous les autres proxys ou tunnels de cet ordinateur sont alors aussi considérés de confiance : utilise donc ce réglage uniquement si le proxy de connexion est le seul. Cela ne donne pas aux visiteurs passant par le proxy l'accès de la machine locale.

Un exemple Caddy, avec Marinara sur `192.168.1.20:7860` :

```caddy
marinara.example.com {
  forward_auth tinyauth:3000 {
    uri /api/auth/caddy
  }
  reverse_proxy 192.168.1.20:7860
}
```

Pour Authelia, utilise `forward_auth authelia:9091` avec `uri /api/authz/forward-auth`. Authentik sert aussi ses propres pages de connexion via le proxy. Mets ses lignes dans un bloc `route` pour que Caddy conserve leur ordre et que le chemin outpost ne passe pas lui-même par forward auth :

```caddy
marinara.example.com {
  route {
    reverse_proxy /outpost.goauthentik.io/* authentik-server:9000
    forward_auth authentik-server:9000 {
      uri /outpost.goauthentik.io/auth/caddy
    }
    reverse_proxy 192.168.1.20:7860
  }
}
```

Pour Traefik et nginx, suis le guide forward-auth de ton proxy. Marinara n'a besoin de rien de plus que l'adresse du proxy.

<a id="serving-over-https"></a>

## Servir Marinara en HTTPS

Le HTTPS chiffre la connexion grâce au TLS. Le TLS est le chiffrement qui transforme une adresse `http` ordinaire en adresse `https` sécurisée. Utilise toujours le HTTPS pour une installation joignable en dehors d'un réseau privé entièrement de confiance, surtout avec Basic Auth.

Deux façons de le mettre en place.

1. Le TLS intégré. Indique au serveur un fichier de certificat et un fichier de clé privée :

```env
SSL_CERT=/path/to/cert.pem
SSL_KEY=/path/to/key.pem
```

2. Le reverse proxy. Place Marinara derrière nginx, Caddy, Traefik ou un Cloudflare Tunnel. Le proxy s'occupe de la partie HTTPS et transmet à Marinara en HTTP simple, sur la même machine. Lis d'abord [Reverse proxies et tunnels sur le même ordinateur](#reverse-proxies-and-tunnels-on-the-same-computer).

Il te faut un certificat et une clé avant de définir les variables `SSL_CERT` et `SSL_KEY`. Un outil comme `mkcert` en crée un pour un usage local, `certbot` pour un domaine public. Si les fichiers manquent ou sont illisibles, le serveur s'arrête au démarrage et indique les chemins exacts qu'il a essayés.

<a id="admin-access-and-privileged-actions"></a>

## Admin Access et actions privilégiées

Certaines actions sont particulièrement sensibles : effacer des données, créer ou télécharger des sauvegardes, importer et exporter des profils, installer des thèmes et des agents, et installer le runtime du **Modèle intégré**. Elles demandent un secret partagé distinct, appelé secret d'administration, en plus de l'option d'accès que tu as choisie ci-dessus.

Sur la machine loopback, ces actions fonctionnent en général sans secret d'administration. Depuis un appareil distant, il faut d'abord le configurer. Tu peux le créer dans l'application ou le définir dans `.env`.

Les agents installés, comme ceux de l'écran d'accueil, n'ont pas besoin du secret d'administration. Un appareil qui s'est connecté avec la connexion peut s'en servir. Installer, mettre à jour et supprimer un agent l'exigent toujours.

### Créer le secret d'administration dans l'application

1. Sur l'ordinateur qui fait tourner Marinara, ouvre **Settings**, puis l'onglet **Advanced**, puis le thème **Server & Updates** (serveur et mises à jour), puis la section **Admin Access**.
2. Clique sur **Make admin secret** (créer un secret d'administration). Marinara affiche le nouveau secret une seule fois et mémorise l'accès administrateur dans ce navigateur.
3. Sur chaque appareil distant, ouvre **Settings** → **Advanced** → **Server & Updates** → **Admin Access**, saisis le secret dans le champ, puis clique sur **Save**. Les majuscules, les espaces et les tirets n'ont pas d'importance.

Un navigateur où l'accès administrateur est enregistré peut aussi créer un secret. Un navigateur seulement connecté avec la connexion ne le peut pas. Pour effacer l'accès administrateur dans un seul navigateur, vide le champ du secret et clique sur **Save**.

Avec Docker, ton navigateur atteint Marinara par le réseau Docker : Marinara ne le considère donc pas comme le même ordinateur. Définis plutôt le premier secret dans `.env` (voir plus bas).

Pour changer le secret, clique sur **Replace admin secret** (remplacer le secret d'administration). L'ancien secret cesse de fonctionner sur tous les appareils. Pour le désactiver, clique sur **Remove admin secret** (supprimer le secret d'administration). Marinara ne garde qu'une empreinte du secret, dans le fichier `.admin-secret.json` du dossier de données. Supprimer ce fichier supprime aussi le secret.

<a id="set-the-admin-secret-in-env"></a>

### Définir le secret d'administration dans .env

1. Dans le fichier `.env`, définis une valeur aléatoire solide, puis enregistre. Elle prend effet en une poignée de secondes, sans redémarrage.

```env
ADMIN_SECRET=some-long-random-string
```

2. Sur l'appareil distant, ouvre **Settings** → **Advanced** → **Server & Updates** → **Admin Access**.
3. Colle la même valeur dans le champ (son texte indicatif affiche **ADMIN_SECRET**), puis clique sur **Save**.
4. Le message **Admin access saved for this browser** doit apparaître.

`ADMIN_SECRET` dans `.env` l'emporte sur un secret créé dans l'application. Tant qu'il est défini, **Admin Access** l'indique, et tu ne changes le secret que dans `.env`.

### Bon à savoir

- Chaque navigateur a son propre accès administrateur. Il ne se synchronise pas entre les appareils.
- Cliquer sur **Save** avec le champ vide efface le secret et affiche **Admin access cleared for this browser**.
- Si l'opérateur du serveur définit `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`, même la machine loopback a besoin du secret. Il faut alors le secret actuel pour le créer, le remplacer ou le supprimer dans l'application : définis donc le premier dans `.env`.
- Après 10 secrets d'administration erronés différents en 15 minutes, Marinara refuse l'accès administrateur depuis cette adresse avec **429 Too Many Requests**, jusqu'à la fin de ces 15 minutes, même avec le bon secret. Redémarrer le serveur lève aussi ce blocage.
- C'est indépendant de Basic Auth, et les deux se combinent. Basic Auth protège toute l'application, le secret d'administration protège les actions dangereuses.

Si une action privilégiée échoue sur un appareil distant, Marinara affiche un message d'erreur avec deux solutions. La première : ouvrir l'application via localhost. La seconde : configurer le secret d'administration comme décrit plus haut.

<a id="why-is-my-save-blocked-csrf"></a>

## Pourquoi mon enregistrement est-il bloqué (CSRF)

CSRF veut dire cross-site request forgery, la falsification de requête entre sites. Cette protection empêche un autre site ouvert dans ton navigateur de modifier discrètement des choses dans Marinara sans ta permission. Elle fonctionne toute seule. Aucun réglage ne sert à l'activer.

Il arrive que la protection CSRF bloque tes propres enregistrements. En général, c'est parce que tu atteins Marinara via un nom de domaine public ou un port inhabituel auquel le serveur ne fait pas encore confiance. Deux signes te préviennent quand ça arrive.

- Un bandeau rouge en haut de l'application avertit que **Saves will silently fail**, parce que cette origine n'est pas de confiance. Le bandeau affiche la ligne exacte à ajouter au fichier `.env` et propose un bouton **Copy**.
- Si un enregistrement est réellement rejeté, une petite fenêtre apparaît. Son titre est **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected** ou **Save blocked: origin not trusted**.

Pour corriger ça, ajoute ton adresse à la liste de confiance dans le fichier `.env` :

```env
CSRF_TRUSTED_ORIGINS=https://chat.example.com,http://203.0.113.10:7831
```

Avec un domaine public ou un domaine de reverse proxy, autorise aussi le nom d'hôte :

```env
TRUSTED_HOSTS=chat.example.com
```

Les adresses LAN directes, Tailscale, IPv4 et IPv6 n'ont pas besoin de la variable `TRUSTED_HOSTS`. Les noms locaux en `.local`/`.home.arpa` et les noms de machine en un seul mot sont acceptés automatiquement. Un nom d'hôte exact déjà présent dans `CSRF_TRUSTED_ORIGINS` est accepté lui aussi. Un appareil qui évite le mot de passe grâce à son adresse ou à un indicateur de [contournement du réseau privé](#private-network-bypass-reference) a besoin de `TRUSTED_HOSTS` pour un nom local qui n'est pas le nom propre de cet ordinateur (voir l'[option 2](#option-2-ip-allowlist)).

Les origines loopback, les adresses LAN classiques, Tailscale (`100.64.0.0/10`) et le pont Docker (`172.16.0.0/12`) sont de confiance automatiquement. Tu n'as à lister que les adresses IP publiques et les noms de domaine. La modification prend effet en une poignée de secondes, sans redémarrage.

## Une note sur les fournisseurs locaux bloqués

Imagine que tu connectes Marinara à un fournisseur d'IA local, par exemple un fournisseur qui tourne sur un autre ordinateur de ton réseau. La requête peut être refusée avec un message parlant de "private, loopback, metadata, or reserved IP range". Il s'agit d'un autre contrôle de sécurité, la protection SSRF. SSRF veut dire server-side request forgery, la falsification de requête côté serveur. Elle empêche le serveur d'appeler des adresses privées, sauf si tu l'y autorises. L'erreur nomme la variable `.env` exacte à définir, par exemple `PROVIDER_LOCAL_URLS_ENABLED`. La [référence de configuration du serveur](CONFIGURATION.md) en donne la liste complète.

<a id="locked-out-after-updating"></a>

## Verrouillé après une mise à jour

Marinara demande des identifiants quand une visite passe par un proxy inverse, un tunnel, Tailscale Serve ou Tailscale Funnel. Les versions jusqu'à 2.5.0 laissaient entrer ces visites sans mot de passe : après une mise à jour, tu peux donc voir une page d'identification, une page de configuration ou une erreur **403**.

Si tu n'as jamais défini de mot de passe, tes autres appareils sont bloqués. Un proxy sur le même ordinateur communique généralement avec un serveur qui n'écoute qu'en loopback : le serveur n'affiche donc aucun code de configuration. Définis plutôt les identifiants sur l'ordinateur qui exécute Marinara.

Pour revenir :

1. Ouvre Marinara sur l'ordinateur qui l'exécute, à l'adresse `http://localhost:7860` (ou ton propre `PORT`). L'usage local ne demande pas de mot de passe. Sur un serveur sans interface, lance d'abord `ssh -L 7860:127.0.0.1:7860 user@server` sur ton propre ordinateur, puis ouvre `http://localhost:7860`. Dans Docker, cela ne fonctionne que tant qu'aucune connexion ni `IP_ALLOWLIST` n'est définie. Sinon, saisis le code de configuration du log du serveur (`docker logs <container> 2>&1 | grep "setup code"`) sur la page qui te bloque ou dans **Settings → Advanced → Access**, ou utilise un navigateur déjà connecté.
2. Va dans **Settings → Advanced → Access** et définis un nom d'utilisateur et un mot de passe sous **Remote login**. Ou ouvre le fichier `.env` sur cet ordinateur et définis `BASIC_AUTH_USER` et `BASIC_AUTH_PASS`. Si `IP_ALLOWLIST` est définie, ajoute-y l'adresse de ton autre appareil ou supprime-la, car un appareil absent de la liste reçoit un **403** même avec une connexion.
3. Connecte-toi depuis ton autre appareil avec ce nom d'utilisateur et ce mot de passe.

## Moteurs de recherche

Marinara demande aux moteurs de recherche de ne pas indexer ses pages (`X-Robots-Tag: noindex, nofollow`). Cela ne protège pas ton installation et ne supprime pas les pages déjà indexées. Utilise les contrôles d'accès ci-dessus pour garder ton installation privée.

## Guides associés

- La [référence de configuration du serveur](CONFIGURATION.md) donne la liste complète des réglages du fichier `.env` et les cas particuliers.
- Le guide [Résoudre les problèmes de Marinara Engine](TROUBLESHOOTING.md) couvre les erreurs de connexion, l'accès mobile et bien d'autres cas.
- [Foire aux questions](FAQ.md) pour des réponses courtes aux questions courantes.
