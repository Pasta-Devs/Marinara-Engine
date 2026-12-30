# Mettre à jour Marinara Engine

Passe Marinara Engine à une version plus récente, vérifie les mises à jour dans l'application et reviens en arrière si quelque chose casse. Tes chats et tes réglages sont conservés lors d'une mise à jour.

## Quelle méthode de mise à jour me correspond ?

| Ton type d'installation | Comment mettre à jour |
| --- | --- |
| Application de bureau | Clique sur **Install and restart** (installer et redémarrer) quand l'application te le demande. Voir [Application de bureau](#desktop-app). |
| Application Android | Mets-la à jour depuis l'endroit où tu l'as obtenue. Voir [Application Android](#android-app). |
| Docker ou Podman | Récupère la nouvelle image et redémarre. Voir [Docker ou Podman](#docker-or-podman). |
| Installateur Windows ou `start.bat` | Ferme Marinara et rouvre-le. Voir [Windows](#windows). |
| `start.sh` sur macOS ou Linux | Relance `./start.sh`. Voir [macOS et Linux](#macos-and-linux). |
| Termux sur Android | Exécute le lanceur, ou utilise l'APK Termux. Voir [Android (Termux)](#android-termux). |
| Application pour iPhone ou iPad | Une fois qu'elle sera sur l'App Store, les mises à jour viendront de là. Voir [iPhone et iPad](#iphone-and-ipad). |
| iPhone ou iPad dans Safari | Mets à jour l'appareil qui fait tourner Marinara. Voir [iPhone et iPad](#iphone-and-ipad). |

Les lignes Windows, `start.sh` et Termux correspondent aux anciennes façons de faire tourner Marinara, et la version 3.0 est la dernière pour elles. Pour passer à une application, voir [Passer d'une installation existante à une application](#move-an-existing-install-into-an-app).

<a id="back-up-first"></a>

## Fais d'abord une sauvegarde

Fais une sauvegarde avant tout grand saut de version, et toujours avant un éventuel retour à une version plus ancienne.

1. Ouvre **Settings** (Paramètres).
2. Va dans l'onglet **Data** (données).
3. Repère la section **Backup & restore** (sauvegarde et restauration).
4. Clique sur **Download backup** (télécharger la sauvegarde).
5. Enregistre le fichier `.zip` dans un endroit sûr.

Le bouton affiche **Creating backup…** pendant le traitement. À la fin, ton navigateur enregistre un `.zip` de tes données. Pour la restauration, voir [Sauvegarder et restaurer Marinara](data/backup-and-restore.md).

## Mise à jour selon la plateforme

Choisis la section qui correspond à ta façon d'installer Marinara. Une copie Git est une copie installée avec l'outil Git, ce qui inclut l'installateur Windows et tout `git clone`.

<a id="desktop-app"></a>

### Application de bureau

L'application cherche une nouvelle version à son démarrage.

1. Quand l'application annonce qu'une nouvelle version est disponible, clique sur **Install and restart**.
2. Patiente pendant qu'elle télécharge la nouvelle version, arrête Marinara et le redémarre.

Une installation `.deb` sous Linux ne peut pas se remplacer toute seule. Elle propose **Open the download page** (ouvrir la page de téléchargement). Pour cela, pour lancer une recherche tout de suite ou pour désactiver les recherches, voir [Mettre à jour l'application](installation/desktop-app.md#update-the-app).

<a id="android-app"></a>

### Application Android

L'application ne cherche pas les nouvelles versions toute seule. Récupère les nouvelles versions là où tu as obtenu l'application.

- Si tu as installé l'application depuis Google Play, Google Play la met à jour.
- Si tu as installé le fichier depuis GitHub, [télécharge la dernière application Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk) sur ton téléphone. Ouvre le fichier téléchargé et laisse Android l'installer par-dessus l'application que tu as.

> **Avertissement :** ne désinstalle pas l'application avant. Android supprime tes chats et tes personnages avec elle.

### Windows

Le lanceur met Marinara à jour à chaque démarrage.

> **Remarque :** la version 3.0 est la dernière pour l'installateur Windows et `start.bat`. Pour recevoir les versions suivantes, voir [Passer d'une installation existante à une application](#move-an-existing-install-into-an-app).

1. Ferme Marinara Engine.
2. Rouvre-le depuis le raccourci du bureau ou du menu Démarrer, ou lance `start.bat`.

Le lanceur récupère le code le plus récent, réinstalle ce qui a changé, reconstruit et démarre la nouvelle version. Si tu as modifié le code toi-même, il met tes modifications de côté et les remet en place après la mise à jour. S'il n'y arrive pas, il garde ta version actuelle et affiche une note. Il copie tes données avant la mise à jour, et il saute une mise à jour qui installerait une version trop ancienne pour lire tes données (voir [Revenir à une ancienne version](#downgrading-to-an-older-version)). Cette copie exclut tes sauvegardes automatiques (les archives zip `marinara-automatic-backup` du dossier `backups/` à l'intérieur du dossier de données). Les autres sauvegardes de ce dossier sont tout de même copiées.

Pour sauter la mise à jour une seule fois, lance `start.bat --skip-update`. Pour garder ta version installée d'un démarrage à l'autre, mets `AUTO_UPDATE_ENABLED=false` dans le fichier `.env` du projet. Cela désactive seulement les mises à jour automatiques. Les commandes manuelles et **Paramètres → Avancé → Serveur et mises à jour → Vérifier les mises à jour** fonctionnent toujours.

Si le lanceur indique que Node.js est trop ancien, installe Node.js 24 LTS (Long Term Support, la version stable recommandée), puis relance Marinara. Tu peux aussi télécharger le tout dernier installateur depuis la page GitHub Releases et l'exécuter.

<a id="macos-and-linux"></a>

### macOS et Linux

> **Remarque :** la version 3.0 est la dernière pour `start.sh`. Pour recevoir les versions suivantes, voir [Passer d'une installation existante à une application](#move-an-existing-install-into-an-app).

1. Ferme Marinara Engine.
2. Exécute le lanceur depuis ton dossier Marinara.

```bash
./start.sh
```

Le lanceur récupère le code le plus récent, réinstalle les dépendances modifiées, reconstruit et démarre la nouvelle version. Utilise `./start.sh --skip-update` pour sauter la mise à jour une seule fois, ou `AUTO_UPDATE_ENABLED=false` dans `.env` pour désactiver les mises à jour automatiques. Si Node.js est trop ancien, installe Node.js 24 LTS et relance le lanceur.

<a id="docker-or-podman"></a>

### Docker ou Podman

Les conteneurs se mettent à jour en récupérant une nouvelle image, pas via le lanceur. Fais une sauvegarde, puis lance ceci depuis le dossier qui contient ton fichier Compose.

```bash
docker compose pull && docker compose up -d
```

Avec Podman, utilise plutôt `podman compose`. Les images de version sont `ghcr.io/pasta-devs/marinara-engine:X.Y.Z` et `:latest`, avec les tags `-lite` correspondants. Récupérer une image ne touche pas à tes données du volume `marinara-data`. Voir [Installation en conteneur](installation/containers.md).

### Android (Termux)

Termux est l'application Android qui fait tourner un petit système Linux pour Marinara. Son lanceur met Marinara à jour à chaque exécution.

> **Remarque :** la version 3.0 est la dernière pour Termux et l'APK Termux. Pour recevoir les versions suivantes, voir [Passer d'une installation existante à une application](#move-an-existing-install-into-an-app).

1. Ouvre Termux.
2. Exécute le lanceur.

```bash
cd Marinara-Engine
./start-termux.sh
```

Le lanceur met le code à jour, met Node.js à niveau si nécessaire, reconstruit et démarre le serveur. Si une mise à jour casse quelque chose et que tu veux rester sur ta copie actuelle, ajoute `--skip-update`. Pour désactiver les mises à jour automatiques, mets `AUTO_UPDATE_ENABLED=false` dans le fichier `.env` du projet.

Si tu utilises l'APK Termux, [télécharge le plus récent](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), `marinara-engine-android.apk`, et ouvre-le pour qu'Android mette l'application à jour. Ouvre ensuite Marinara Engine et touche **Install / Start Marinara** (installer / démarrer Marinara) pour mettre à jour et démarrer la copie Termux. Une mise à jour ne te demande jamais d'identifiants de signature ni de secret.

<a id="iphone-and-ipad"></a>

### iPhone et iPad

**Avec l'application pour iPhone et iPad :** l'application fait tourner Marinara sur l'appareil lui-même. Elle est en phase de test et arrivera sur l'App Store une fois qu'Apple l'aura approuvée. Les mises à jour viendront alors de l'App Store. Voir [Mettre à jour l'application](installation/iphone-app.md#update-the-app). Si l'application ouvre un Marinara sur un autre appareil, mets aussi Marinara à jour là-bas.

> **Avertissement :** ne désinstalle pas l'application pour la mettre à jour. iOS supprime tes chats et tes personnages avec elle.

**Avec Safari ou une icône sur l'écran d'accueil :** Marinara tourne sur un autre appareil. L'icône est une PWA, un site web enregistré sur l'écran d'accueil qui s'ouvre comme une application.

1. Mets à jour l'ordinateur, l'hôte de conteneurs ou l'appareil Android qui fait tourner ton serveur Marinara. Suis sa section ci-dessus.
2. Recharge l'application de l'écran d'accueil ou l'onglet Safari.

Si Safari continue d'afficher une ancienne build, réinstalle la PWA. Voir [Effacer et réinstaller la PWA](installation/ios-pwa.md#clearing-and-reinstalling-the-pwa).

<a id="manual-update-git-copy-no-launcher"></a>

### Mise à jour manuelle (copie Git, sans lanceur)

Utilise cette méthode si tu fais tourner une copie Git avec `pnpm start` au lieu du lanceur. Lance ces commandes depuis le dossier Marinara.

1. Récupère le code stable le plus récent.

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
```

2. Place-toi dessus.

```bash
git merge --ff-only origin/main || git checkout --detach origin/main
```

3. Réinstalle les dépendances, reconstruis et démarre.

```bash
pnpm install --force --frozen-lockfile
pnpm build
pnpm start
```

Pour la version staging (de test), lance ces deux commandes à la place des étapes 1 et 2 :

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

> **Avertissement :** les builds staging sont des builds de test pré-publication. Sauvegarde tes données avant de les utiliser.

<a id="move-an-existing-install-into-an-app"></a>

## Passer d'une installation existante à une application

La version 3.0 est la dernière pour l'installateur Windows, les lanceurs `start.bat` et `start.sh`, et Termux. Les versions suivantes existent en application de bureau, en application Android, en application iPhone et dans Docker. Faire tourner Marinara sans fenêtre (headless), par exemple sur un serveur ou un NAS, reste pris en charge avec Docker ou Podman. L'[installation manuelle depuis le code source](installation/macos-linux.md#manual-setup-without-the-launcher) reste disponible.

Les applications copient tes données. Ton installation existante reste telle quelle : tu peux donc y revenir jusqu'à ce que tu la supprimes.

### Si tu restes sur la version 3.0

Une installation en version 3.0 continue de fonctionner, mais elle ne reçoit aucune version suivante.

- Le lanceur affiche un avis dans le terminal à chaque démarrage. Il indique où obtenir l'application et renvoie à cette section.
- Dans Marinara, le propriétaire voit la bannière **Marinara Engine is an app now** (Marinara Engine est désormais une application) et peut la fermer. **Settings → Advanced → Server & updates** garde les liens vers l'application et vers cette section.
- Quand une version plus récente ne contient plus ton lanceur, celui-ci ne fait pas la mise à jour. Il démarre la version que tu as. **Check for updates** montre toujours la version plus récente, mais indique "No further updates for this way of installing" (plus de mises à jour pour ce mode d'installation) à la place de **Apply update**.

### De l'installateur Windows ou d'un lanceur à l'application de bureau

1. Ferme Marinara.
2. Installe l'application de bureau. Voir le [guide d'installation de l'application de bureau](installation/desktop-app.md).
3. Démarre-la. Quand elle demande **Do you already use Marinara Engine on this computer?** (utilises-tu déjà Marinara Engine sur cet ordinateur ?), clique sur **Bring my data** (reprendre mes données) et choisis le dossier de ton installation existante.

Pour savoir ce que l'application copie et ce qu'il faut vérifier, voir [Reprendre les données d'une ancienne installation](installation/desktop-app.md#bring-your-data-from-an-earlier-install). Si ton téléphone ouvre le Marinara de cet ordinateur, suis aussi [Laisser d'autres appareils se connecter](installation/desktop-app.md#let-other-devices-connect).

### D'un lanceur à Docker ou Podman

Choisis cette voie si tu fais tourner Marinara sans fenêtre (headless), par exemple sur un serveur. Choisis-la aussi s'il n'existe pas d'application de bureau pour ton ordinateur, par exemple sous Linux avec un processeur ARM, ou si tu préfères un conteneur.

1. Dans ton installation existante, fais une sauvegarde. Voir [Fais d'abord une sauvegarde](#back-up-first).
2. Ferme Marinara.
3. Installe le conteneur. Voir [Installation en conteneur](installation/containers.md).
4. Importe la sauvegarde dans le nouveau Marinara. Voir [Déménager vers un nouvel ordinateur](data/backup-and-restore.md#move-to-a-new-computer).

### De Termux à l'application Android

Tu fais une sauvegarde dans Termux et tu l'importes dans l'application Android. Voir [Reprendre tes données depuis Termux](installation/android-app.md#move-your-data-over-from-termux).

### Vers l'application pour iPhone et iPad

Tes chats sont sur l'ordinateur ou le serveur qui fait tourner Marinara, même si tu l'ouvres dans Safari ou depuis une icône de l'écran d'accueil. Tu as deux possibilités :

- **Les laisser là.** Connecte l'application à ce Marinara. Il n'y a rien à transférer. Voir [Se connecter à Marinara sur un autre appareil](installation/iphone-app.md#connect-to-marinara-on-another-device).
- **Les transférer sur ton iPhone ou ton iPad.** L'application n'a alors besoin d'aucun autre appareil. Tu fais une sauvegarde là où Marinara tourne et tu l'importes dans l'application. Voir [Reprendre tes données depuis un autre Marinara](installation/iphone-app.md#move-your-data-over-from-another-marinara).

## Mettre à jour depuis l'application

Marinara peut interroger GitHub pour repérer une version plus récente. Certaines installations peuvent aussi appliquer la mise à jour depuis le navigateur. L'application de bureau, elle, se met à jour toute seule, et les applications mobiles n'ont pas de recherche de mises à jour : cette section ne les concerne donc pas.

1. Ouvre **Settings**.
2. Va dans l'onglet **Advanced**.
3. Repère la section **Server & updates** (serveur et mises à jour).

### Choisir un canal de publication

Le menu déroulant **Release channel** (canal de publication) détermine les builds que tu suis.

- **Latest stable** : les versions taguées `vX.Y.Z`. C'est le choix normal.
- **Staging/UAT** : les builds de test pré-publication, qui peuvent être inachevées. Le choisir affiche l'avertissement "Staging builds are pre-release tester builds. Back up your app data before applying them."
- D'autres branches de préversion apparaissent aussi ici quand l'équipe Marinara les ajoute, chacune avec son propre avertissement. La liste est `release-channels.json` dans le dépôt. Les installations en conteneur n'affichent que Latest stable et Staging/UAT, car seules ces deux ont des images.

L'application de bureau a son propre sélecteur **Release channel**. Voir [Passer à un canal de préversion](installation/desktop-app.md#switch-to-a-pre-release-channel). Pour tous les types d'installation, y compris les applications mobiles et les commandes Git, voir [Canaux de publication](installation/release-channels.md).

Quand tu choisis un autre canal dans un navigateur situé sur l'ordinateur même du serveur, le bouton de mise à jour affiche **Switch to** (passer à) suivi du nom du canal. Il fonctionne même quand les mises à jour ordinaires depuis l'application sont désactivées, et affiche **Switching…** pendant l'opération. Les appareils distants ne peuvent pas le faire, sauf s'ils remplissent les conditions décrites plus bas pour **Apply update** (appliquer la mise à jour).

### Check for updates

Clique sur **Check for updates**. Le bouton affiche **Checking…** pendant le traitement. En dessous, tu vois ta version sous **Release**, le code de commit de ta build sous **Build** et, quand elle est connue, ta branche sous **Branch**.

- Si tu es à jour, une ligne verte indique "You're up to date on" avec ton canal de publication et ta version.
- Si une version plus récente existe, une carte affiche "vX.Y.Z available" avec un lien **Release notes** (notes de version).
- Si une copie Git est en retard, la carte affiche "N commits behind". Un commit est une modification enregistrée dans le code : ce décompte peut donc inclure du travail non publié.

La vérification de version est gardée en cache environ 15 minutes et le décompte de commits environ 5 minutes : un deuxième clic juste après peut donc afficher les mêmes chiffres.

Si la vérification échoue, tu vois "Could not check for updates. Try again later." C'est en général un problème de réseau ou de GitHub.

### Apply update

Le bouton **Apply update** met à jour une copie Git depuis le navigateur. Il n'apparaît que si toutes ces conditions sont remplies :

- L'installation est une copie Git. Les conteneurs et les autres installations ne peuvent pas appliquer de mise à jour de cette façon.
- La branche est `main`, `master`, `staging` ou la branche d'un canal de publication de la liste, ou bien la copie est un checkout détaché. Une copie sur toute autre branche compte comme un checkout de développement et Marinara refuse.
- Le propriétaire du serveur a mis `UPDATES_APPLY_ENABLED=true` dans le fichier `.env` du serveur.
- `UPDATES_APPLY_DISABLED` n'est pas défini. Il bloque toute application de mise à jour, y compris le changement de canal, et les lanceurs de développement le définissent.

Tu n'as pas besoin du secret d'administration pour appliquer la mise à jour depuis l'ordinateur qui fait tourner le serveur. Ouvre Marinara sur `http://127.0.0.1:7860` ou `http://localhost:7860`.

Deux réglages changent cela :

- Une adresse servie par un reverse proxy ou un tunnel compte comme un autre appareil. `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false` fait compter ces visiteurs comme locaux, y compris pour le contournement local du secret d'administration. Laisse ce réglage activé pour un proxy ou un tunnel public.
- `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` impose le secret même aux requêtes locales.

Appliquer une mise à jour depuis un autre appareil est désactivé par défaut. Il faut alors ces trois conditions :

- `UPDATES_ALLOW_REMOTE_APPLY=true` dans le `.env` du serveur.
- `ADMIN_SECRET` défini dans le `.env` du serveur. C'est un second mot de passe pour les actions risquées.
- Le même secret enregistré sur ton appareil dans **Settings → Advanced → Server & updates → Admin access** (Paramètres → Avancé → Serveur et mises à jour → Accès administrateur).

Clique sur **Apply update**. Le bouton affiche **Updating…** pendant que le serveur récupère le code, réinstalle, reconstruit et s'arrête. Tu vois ensuite "Update applied successfully. Please relaunch the app to use the new version." Relance Marinara pour terminer.

Si ça n'a pas marché : quand le bouton **Apply update** n'apparaît pas, Marinara explique pourquoi.

- Les installations en conteneur affichent le tag de l'image et la commande `docker compose pull && docker compose up -d` à lancer sur l'hôte.
- Les copies Git dont l'application des mises à jour est désactivée affichent une commande manuelle que tu peux copier.
- Les installations dont le lanceur ne fait plus partie de la nouvelle version affichent "No further updates for this way of installing". Voir [Passer d'une installation existante à une application](#move-an-existing-install-into-an-app).
- Les autres installations affichent un lien **Download** (télécharger) vers la version GitHub.

<a id="refresh-the-app-in-your-browser"></a>

## Rafraîchir l'application dans ton navigateur

Le bouton **Refresh app** (rafraîchir l'application) se trouve dans la même section **Server & updates**. Il ne met pas le serveur à jour. Il supprime le service worker (un petit script que ton navigateur utilise pour afficher les notifications) et tout ce qu'une ancienne version de Marinara avait stocké pour l'application, puis charge la version actuelle de la page. Tes chats et tes réglages restent.

Utilise-le quand l'application semble ancienne ou reste blanche alors que le serveur est déjà à jour. Le bouton affiche **Refreshing…** pendant le traitement.

<a id="your-data-and-optional-downloads"></a>

## Tes données et les téléchargements optionnels

Une mise à jour remplace le code de l'application, pas ton dossier de données ni le volume `marinara-data`. Tes chats, personnages, personas, lorebooks, presets, connexions et réglages restent en place. Pour savoir où se trouvent les données, lis [Sauvegarder et restaurer Marinara](data/backup-and-restore.md).

- **Âge et conditions d'utilisation.** Une installation qui ne l'a pas encore fait te demande une fois, après la mise à jour, si tu as 18 ans ou plus, et affiche les conditions d'utilisation. Voir [Confirmer ton âge et accepter les conditions](home/welcome.md#confirm-your-age-and-accept-the-terms). Tant que tu n'as pas répondu, seule la page de l'application attend. Le serveur continue de tourner, avec ses mises à jour automatiques et les connexions des invités du multijoueur.
- **Packages optionnels.** Quand tu mets à jour depuis une version qui embarquait les agents, cartes, appels ou jeux Conversation d'origine, le premier démarrage télécharge les packages optionnels correspondants. Tes sélections, tes réglages et ton historique restent. Garde le serveur connecté pour ce premier démarrage. Si la source de téléchargement est injoignable, Marinara réessaie au démarrage suivant et ne supprime rien.
- **Langue des guides.** Si tu utilises une langue de documentation téléchargée, choisie dans **Settings → General → Documentation language** (Paramètres → Général → Langue de la documentation), le premier démarrage après une mise à jour l'actualise. Si elle est injoignable, Marinara garde ton pack installé, affiche en anglais les guides manquants et réessaie au démarrage suivant.
- **Comptes Music & sound effects.** Quand tu mets à jour depuis une version sans ce type de compte, chaque compte Audio dont la génération est activée reçoit un compte Music & sound effects distinct. Les anciens réglages ElevenLabs autonomes de Game peuvent créer le leur : tu peux donc en voir plusieurs. Les comptes de synthèse vocale et les attributions de voix restent inchangés, tout comme les ID des comptes Game enregistrés. La génération ne fonctionne que si le compte migré correspondant est disponible et que son option de musique ou d'effets sonores est activée. Sinon, choisis un autre compte adapté. Supprimer un compte migré ne le recrée pas au redémarrage. Les points de terminaison restaurés depuis un profil restent indisponibles tant que tu ne les as pas vérifiés et enregistrés localement.
- **Chats connectés.** Les liens créés avant le choix **Hors personnage** / **Partie de l'histoire** continuent de fonctionner. Ils comptent comme une partie de l'histoire si **Temps passé ensemble** ou **Autoriser les messages privés des personnages** était activé, et comme hors personnage sinon. Voir [Chats connectés](chats/connected-chats.md).
- **Langue de l'interface.** Les packs de langue de l'interface sont un téléchargement séparé et manuel. Lors de la première mise à jour depuis une version qui incluait les traductions, l'interface revient à l'anglais. Choisis de nouveau ta langue dans **Settings → General → Language** (Paramètres → Général → Langue). Les mises à jour suivantes conservent les packs téléchargés. Utilise **Refresh language pack** (actualiser le pack de langue) pour obtenir les nouvelles traductions. Les traductions manquantes s'affichent en anglais.

<a id="updating-from-250"></a>

## Serveurs partagés après une mise à jour

Les étapes de mise à jour sont les mêmes pour un serveur utilisé par d'autres appareils ou personnes. Après une mise à jour depuis la version 2.5.0 ou une version antérieure, vérifie ces points :

- **Un reverse proxy ou un tunnel sur le même ordinateur.** Les visiteurs que nginx, Caddy, Cloudflare Tunnel, Tailscale Serve ou ngrok transmettent à Marinara comptent comme distants. Sans connexion, ils voient la page de configuration, et les sauvegardes et les autres actions protégées demandent le secret d'administration. Voir [Reverse proxies et tunnels sur le même ordinateur](REMOTE_ACCESS.md#reverse-proxies-and-tunnels-on-the-same-computer).
- **Exception de connexion Tailscale.** Les connexions directes vers l'adresse Tailscale de cet ordinateur passent toujours sans connexion. Les autres connexions depuis `100.64.0.0/10` ne passent plus sans connexion, et les visiteurs de Tailscale Serve et Funnel doivent se connecter. Voir [Contournement Tailscale et Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Docker avec un mot de passe ou une liste d'autorisation.** Avec une connexion définie (connexion d'application ou Basic Auth), le navigateur de l'ordinateur hôte doit lui aussi la fournir. Il en va de même avec `TRUSTED_AUTH_PROXY`, sauf si c'est le proxy qui se connecte. Si seule `IP_ALLOWLIST` est définie, le navigateur de l'hôte est refusé à moins que tu ne listes la passerelle du conteneur : utilise donc une connexion. Voir [Contournement Tailscale et Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Chats et profils déplacés vers une autre installation.** Un journal de chat, un profil de réglages ou un profil complet n'emporte plus son **Discord mirror** (miroir Discord), son **DeepLX URL** (URL DeepLX), sa **DeepL API key** (clé API DeepL) ni son **Intiface URL** (URL Intiface) vers une autre installation. Saisis-les de nouveau là-bas. Tes propres profils, ainsi qu'un profil complet restauré sur la même installation, les conservent.
- **Verrouillé après une mise à jour ?** Voir [Verrouillé après une mise à jour](REMOTE_ACCESS.md#locked-out-after-updating).

<a id="downgrading-to-an-older-version"></a>

## Revenir à une ancienne version

Une ancienne build ne peut pas ouvrir des données enregistrées dans un format de stockage plus récent. Le format de stockage est un numéro qui décrit la façon dont Marinara organise tes données sur le disque. Il est distinct du numéro de version et ne change que lorsque cette organisation change. La version 2.5.4 utilise le format de stockage 13, que la version 2.5.3 ne peut pas ouvrir.

Le lanceur saute une mise à jour automatique qui installerait une version incompatible, et l'outil de mise à jour intégré refuse de l'appliquer. Pour revenir à une ancienne build :

1. Arrête Marinara.
2. Restaure une sauvegarde complète faite avant la mise à jour. Voir [Sauvegarder et restaurer Marinara](data/backup-and-restore.md).
3. Démarre l'ancienne build.

Ne change pas le numéro de format à la main. Quand tes données sont passées au format 12, Marinara a conservé les anciens fichiers de persona, y compris les éventuelles copies `.pre-v11` antérieures, dans `storage/tables/personas.pre-v12/`.

Si tes données sont antérieures au format de stockage 8, une conversion en une seule commande peut remettre les fichiers de chat dans leur ancienne organisation. Voir [Les chats n'affichent aucun message après un retour à une ancienne version](TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version).

<a id="going-back-to-250"></a>

### Revenir à la version 2.5.0

La version 2.5.0 ne peut pas ouvrir les données mises à niveau vers le format de stockage 8 ou plus récent. Utilise une sauvegarde faite avant la mise à niveau.

Avec des données plus anciennes qu'elle peut ouvrir, la version 2.5.0 ne connaît pas ce que les fonctionnalités plus récentes ont ajouté : certains réglages de connexion, les informations servant à régénérer les images du chat, et une partie des points de contrôle de jeu, des horloges d'ensemble de règles et des vidéos de scène. Quand la version 2.5.0 enregistre un chat ou une connexion, par exemple quand tu envoies un message, joues un tour de jeu, crées une image ou modifies une connexion, elle supprime ces données récentes de tout le chat ou de toute la connexion. Une nouvelle mise à jour ne les fait pas revenir.

Pour revenir exactement là où tu en étais, fais une sauvegarde avant de mettre à jour. Voir [Fais d'abord une sauvegarde](#back-up-first).

## Si une mise à jour échoue

La plupart des échecs viennent d'une version de Node.js trop ancienne, d'un téléchargement incomplet ou d'un cache de navigateur périmé.

- Si le lanceur indique que Node.js est trop ancien, installe Node.js 24 LTS et relance.
- Si l'application semble cassée après la mise à jour du serveur, clique sur **Refresh app**.
- Si une copie Git ne se met pas à jour proprement, utilise les commandes de [mise à jour manuelle](#manual-update-git-copy-no-launcher).

Pour les messages d'erreur et les correctifs, consulte [Résoudre les problèmes de Marinara Engine](TROUBLESHOOTING.md).

## Guides associés

- [Sauvegarder et restaurer Marinara](data/backup-and-restore.md)
- [Résoudre les problèmes de Marinara Engine](TROUBLESHOOTING.md)
- [Guide d'installation de l'application de bureau](installation/desktop-app.md)
- [Guide d'installation de l'application Android](installation/android-app.md)
- [Guide d'installation de l'application pour iPhone et iPad](installation/iphone-app.md)
- [Guide d'installation Windows](installation/windows.md)
- [Guide d'installation macOS / Linux](installation/macos-linux.md)
- [Lancer via un conteneur (Docker / Podman)](installation/containers.md)
- [Guide d'installation Android (Termux)](installation/android-termux.md)
- [Guide de la PWA iOS / iPadOS](installation/ios-pwa.md)
