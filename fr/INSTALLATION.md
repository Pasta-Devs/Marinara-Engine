# Installation de Marinara Engine

Marinara tourne sur ton propre appareil. Choisis ci-dessous le guide qui correspond à ton appareil.

## Choisis ta plateforme

| Ton appareil | Guide |
| --- | --- |
| Windows, macOS ou Linux | [Application de bureau](installation/desktop-app.md) |
| Téléphone ou tablette Android | [Application Android](installation/android-app.md) |
| Docker ou Podman | [Installation en conteneur](installation/containers.md) |
| iPhone ou iPad | [iOS et iPadOS](installation/ios-pwa.md) |

## Lequel choisir ?

- **Windows, macOS ou Linux :** utilise l'application de bureau. Tu télécharges un seul fichier, et Marinara s'ouvre dans sa propre fenêtre. Si tu utilises déjà Marinara sur cet ordinateur, l'application propose de copier tes données.
- **Android :** utilise l'application Android. Elle fait tourner Marinara directement sur le téléphone. Elle peut aussi ouvrir un Marinara qui tourne sur un autre appareil.
- **Un serveur domestique ou un autre ordinateur sans écran :** utilise Docker ou Podman. Le conteneur ne demande pas Node.js et ne compile rien, mais tu dois d'abord installer Docker.
- **iPhone ou iPad :** Marinara ne peut pas encore fonctionner sur ces appareils. Fais-le tourner sur un ordinateur ou un serveur domestique, puis ouvre-le dans Safari. Le guide iOS explique comment faire.
- **Tu veux modifier le code :** installe depuis les sources. Cela veut dire que tu télécharges le code et que tu compiles l'application sur ton ordinateur. Voir [Windows sans le lanceur](installation/windows.md#manual-setup-without-the-launcher) ou [macOS et Linux sans le lanceur](installation/macos-linux.md#manual-setup-without-the-launcher).

### Anciennes méthodes d'installation

Pour une nouvelle installation, utilise une des applications ci-dessus. Ces méthodes seront supprimées dans une version ultérieure ; voir [Passer d'une installation existante à une application](UPGRADING.md#move-an-existing-install-into-an-app). Faire tourner Marinara sans fenêtre (headless), par exemple sur un serveur, reste pris en charge avec Docker ou Podman.

| Ancienne méthode | Guide |
| --- | --- |
| Installateur Windows ou `start.bat` | [Installation sur Windows](installation/windows.md) |
| `start.sh` sur macOS ou Linux | [Installation sur macOS et Linux](installation/macos-linux.md) |
| Termux sur Android | [Installation sur Android avec Termux](installation/android-termux.md) |

## Ce qu'il te faut

- Pour l'application de bureau : rien d'autre.
- Pour l'application Android : Android 8 ou une version plus récente. Pour faire tourner Marinara sur le téléphone lui-même, il te faut aussi un **Android System WebView** récent. Voir [Avant de commencer](installation/android-app.md#before-you-start).
- Pour installer depuis les sources : **Node.js** 24, 25 ou 26, et **Git**. Node.js exécute l'application. Git télécharge le code et le met à jour. Les guides par plateforme donnent les liens de téléchargement des deux.
- Pour Docker ou Podman : pas besoin de Node.js. La configuration Compose recommandée utilise Git une seule fois, pour télécharger les fichiers du projet.

## Ouvrir Marinara

L'application de bureau et l'application Android affichent Marinara dans leur propre fenêtre. Avec toute autre installation, ouvre cette adresse dans un navigateur sur le même appareil pendant que Marinara tourne. Ne l'utilise pas depuis un autre appareil.

```text
http://127.0.0.1:7860
```

`127.0.0.1` désigne cet appareil. `7860` est le port par défaut, le numéro sur lequel l'application écoute.

## Ouvrir Marinara sur ton téléphone

Sur un téléphone Android, l'[application Android](installation/android-app.md) fait tourner Marinara sans autre appareil. Pour ouvrir depuis ton téléphone un Marinara qui tourne sur un ordinateur ou un serveur domestique, voir [Accéder depuis un téléphone ou une tablette](REMOTE_ACCESS.md#access-from-a-phone-or-tablet). Pour un iPhone, voir [iOS et iPadOS](installation/ios-pwa.md).

## Après l'installation

Lis [Démarrer avec Marinara Engine](home/welcome.md) pour ajouter une connexion, créer ou importer un personnage et démarrer un chat. Pour faire les mises à jour plus tard, voir [Mettre à jour Marinara Engine](UPGRADING.md).

## Guides associés

- [Mettre à jour Marinara Engine](UPGRADING.md)
- [Accès distant : connexion et liste d'autorisation IP](REMOTE_ACCESS.md)
- [Référence de configuration du serveur](CONFIGURATION.md)
- [Démarrer avec Marinara Engine](home/welcome.md)
