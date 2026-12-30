# Canaux de publication

Un canal de publication est la version de Marinara que tu utilises. La plupart des gens restent sur **Latest stable**. Passe à un autre canal pour essayer les nouvelles fonctions avant leur sortie, puis reviens quand tu veux.

| Canal | Branche | Ce que c'est |
| --- | --- | --- |
| **Latest stable** | `main` | La dernière version publiée. C'est le choix normal. |
| **Staging/UAT** | `staging` | La prochaine version, pendant qu'elle est testée. Elle reçoit les nouvelles fonctions en premier et peut avoir des bugs. |
| **ui/kolacheee** | `ui/kolacheee` | La version de kolacheee, avec une autre mise en page et un autre design. Elle reçoit chaque jour les changements de **Staging/UAT**, plus ses propres changements. |

Une branche est une ligne de travail dans le code de Marinara sur GitHub. La liste des canaux peut changer sans mise à jour de l'application.

> **Attention :** Un canal de préversion peut enregistrer tes données dans un format de stockage plus récent, que **Latest stable** ne sait pas ouvrir. Fais une sauvegarde avec **Download backup** (télécharger une sauvegarde) avant de changer. Voir [Revenir à une version antérieure](../UPGRADING.md#downgrading-to-an-older-version).

<a id="which-way-works-on-your-device"></a>

## La méthode pour ton appareil

| Ton installation | Comment changer |
| --- | --- |
| Application de bureau sous Windows, macOS ou Linux | Dans les **Settings** (paramètres) de l'application. Voir [Application de bureau](#desktop-app). |
| Application Android depuis GitHub | Dans les **Settings** (paramètres) de l'application. Voir [Application Android](#android-app). |
| Application Android depuis Google Play | Impossible. Les installations depuis Google Play n'ont pas de **Release channel** (canal de publication). Utilise l'application de GitHub pour essayer un canal. |
| Application pour iPhone ou iPad | Avec un lien TestFlight pour chaque canal. Voir [Application pour iPhone et iPad](#iphone-and-ipad-app). |
| `start.bat`, `start.sh` ou Termux | Dans les **Settings** (paramètres) ou avec deux commandes. Voir [Installations avec lanceur ou depuis les sources](#launcher-and-source-installs). |
| Docker ou Podman | Seulement **Latest stable** et **Staging/UAT**. Voir [Docker ou Podman](#docker-or-podman). |

<a id="desktop-app"></a>

## Application de bureau

L'application de bureau est fournie avec **Latest stable**. Tu changes de canal dans l'application. Pour une nouvelle installation, installe d'abord l'application, voir [Application de bureau](desktop-app.md), puis change.

### Passer à ui/kolacheee ou Staging/UAT

1. Ouvre **Settings → Advanced → Server & updates** (paramètres → avancé → serveur et mises à jour) et trouve **Release channel** (canal de publication).
2. Choisis **ui/kolacheee** ou **Staging/UAT**. La ligne en dessous indique ce qu'est ce canal.
3. Clique sur **Switch channel** (changer de canal), puis sur **Accept** (accepter) dans la question de l'application.
4. Clique sur **Restart now** (redémarrer maintenant), ou sur **Later** (plus tard) pour changer au prochain démarrage de l'application.

Le premier démarrage sur un canal prend dix minutes ou plus, car l'application télécharge la branche depuis GitHub et la compile. Le menu de l'icône de la barre d'état affiche ensuite **Channel:** (canal) suivi du nom du canal.

### Revenir à Latest stable

Choisis **Latest stable** sous **Release channel** (canal de publication), clique sur **Switch channel** (changer de canal), puis redémarre l'application. Pour passer de **ui/kolacheee** à **Staging/UAT** ou l'inverse, choisis l'autre de la même façon.

Pour les mises à jour, les sauvegardes et ce qui se passe quand une compilation échoue, voir [Passer à un canal de préversion](desktop-app.md#switch-to-a-pre-release-channel).

<a id="android-app"></a>

## Application Android

Les canaux de publication n'existent que dans l'application Android de GitHub. Une copie de Google Play reçoit ses versions par Google Play. Pour installer l'application depuis GitHub, voir [Application Android](android-app.md).

### Passer à ui/kolacheee ou Staging/UAT

1. Ouvre **Settings → Advanced → App version** (paramètres → avancé → version de l'application) et trouve **Release channel** (canal de publication).
2. Choisis **ui/kolacheee** ou **Staging/UAT**.
3. Touche **Switch channel** (changer de canal). L'application télécharge le canal et montre où elle en est.
4. Touche **Restart now** (redémarrer maintenant). Marinara redémarre sur le nouveau canal.

Le téléchargement demande une connexion internet et un peu d'espace libre.

### Revenir à Latest stable

Choisis **Latest stable** sous **Release channel** (canal de publication), touche **Switch channel** (changer de canal), puis **Restart now** (redémarrer maintenant).

Pour les mises à jour et ce qui se passe quand un canal ne démarre pas, voir [Passer à un canal de préversion](android-app.md#switch-to-a-pre-release-channel).

<a id="iphone-and-ipad-app"></a>

## Application pour iPhone et iPad

Une application iPhone ne peut pas télécharger une nouvelle version d'elle-même. Chaque canal de préversion arrive donc comme sa propre version TestFlight. TestFlight est l'application d'Apple pour tester des applications avant leur arrivée dans l'App Store.

### Passer à ui/kolacheee ou Staging/UAT

1. Installe **TestFlight** depuis l'App Store.
2. Sur ton iPhone ou ton iPad, ouvre le lien du canal voulu : [ui/kolacheee sur TestFlight](https://testflight.apple.com/join/dQFpkG5g) ou [Staging/UAT sur TestFlight](https://testflight.apple.com/join/j5NWcw7e).
3. Touche **Accept** (accepter), puis **Install** (installer) dans TestFlight. La version TestFlight remplace l'application que tu as, et tes données restent.

Rejoins un seul canal. Avec deux, TestFlight installe la version la plus récente des deux. Pour passer d'un canal à l'autre, ouvre dans TestFlight le canal que tu quittes, touche **Stop Testing** (arrêter le test), puis ouvre le lien de l'autre.

Pour voir quel canal tu utilises, ouvre **Settings → Advanced → App version** (paramètres → avancé → version de l'application) et trouve **Release channel** (canal de publication).

### Revenir à Latest stable

Installe Marinara Engine depuis l'App Store quand Apple l'aura approuvée. D'ici là, les canaux TestFlight sont le seul moyen d'utiliser l'application. Voir [Essayer une préversion](iphone-app.md#try-a-pre-release-version).

<a id="launcher-and-source-installs"></a>

## Installations avec lanceur ou depuis les sources

Ceci concerne Marinara installé avec `start.bat`, `start.sh` ou Termux, ou mis en place à la main depuis le code. Ces installations sont une copie Git d'une branche. À chaque démarrage, le lanceur se met à jour depuis la branche où tu es, tant que cette branche est un canal de la liste.

### Changer dans les paramètres

1. Ouvre Marinara à `http://127.0.0.1:7860` sur l'ordinateur qui le fait tourner.
2. Ouvre **Settings → Advanced → Server & updates** (paramètres → avancé → serveur et mises à jour) et trouve **Release channel** (canal de publication).
3. Choisis **ui/kolacheee**, **Staging/UAT** ou **Latest stable**.
4. Clique sur **Switch to** (passer à) suivi du nom du canal. Le bouton affiche **Switching…** (changement…) pendant l'opération.
5. Attends le message « Update applied successfully. Please relaunch the app to use the new version. » (mise à jour appliquée, relance l'application pour utiliser la nouvelle version). Marinara s'arrête alors. Relance-le avec ton lanceur.

Les versions 2.5.4 et antérieures ne proposent que **Latest stable** et **Staging/UAT**. Sur celles-ci, passe d'abord à **Staging/UAT**. **ui/kolacheee** apparaît alors dans la liste, et tu peux changer à nouveau.

Le bouton fonctionne depuis l'ordinateur qui fait tourner Marinara. Un autre appareil a besoin des réglages de [Apply update](../UPGRADING.md#apply-update).

### Changer avec des commandes

Arrête Marinara, puis ouvre un terminal dans le dossier de Marinara : l'invite de commandes sous Windows, Termux sous Android. Les commandes sont les mêmes sur tous les systèmes.

Pour **ui/kolacheee** :

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

Pour **Staging/UAT** :

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

Retour à **Latest stable** :

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

Démarre ensuite Marinara avec ton lanceur comme d'habitude (`start.bat`, `./start.sh` ou `./start-termux.sh`). Il installe et compile la nouvelle branche, puis la suit à chaque démarrage.

Si `git checkout` dit que tes modifications locales seraient écrasées, tu as modifié des fichiers dans le dossier de Marinara. Garde-en une copie, lance `git stash`, puis relance les commandes.

### Installer ui/kolacheee dès le départ

Pour mettre en place une nouvelle copie sur **ui/kolacheee**, ajoute la branche quand tu télécharges le code :

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

Suis ensuite le reste de [Installation sous Windows](windows.md#install-from-source) ou de [Installation sous macOS et Linux](macos-linux.md).

<a id="docker-or-podman"></a>

## Docker ou Podman

Les images de conteneur n'existent que pour **Latest stable** et **Staging/UAT**, donc les conteneurs ne peuvent pas faire tourner **ui/kolacheee**. Pour passer de l'un à l'autre, change le tag de l'image, voir [Installation en conteneur](containers.md). Donne à **Staging/UAT** son propre volume pour qu'il ne puisse pas modifier tes données stables.

Pour essayer **ui/kolacheee** sur un serveur, utilise plutôt une [installation avec lanceur ou depuis les sources](#launcher-and-source-installs).
