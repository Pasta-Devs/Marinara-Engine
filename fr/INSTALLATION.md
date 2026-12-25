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
- **iPhone ou iPad :** Marinara ne peut pas faire tourner le serveur sur ces appareils. Fais-le tourner sur un ordinateur, un serveur domestique ou un appareil Android, puis ouvre Marinara dans Safari. Le guide iOS explique comment faire.
- **Tu veux modifier le code :** installe depuis les sources. Cela veut dire que tu télécharges le code et que tu compiles l'application sur ton ordinateur. Voir [Windows sans le lanceur](installation/windows.md#manual-setup-without-the-launcher) ou [macOS et Linux sans le lanceur](installation/macos-linux.md#manual-setup-without-the-launcher).

### Anciennes méthodes d'installation

Ces méthodes fonctionnent encore dans cette version, et une version ultérieure les supprimera. Pour une nouvelle installation, utilise l'une des applications ci-dessus. Pour passer à une application avec tes données, voir [Passer d'une installation existante à une application](UPGRADING.md#move-an-existing-install-into-an-app).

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

`127.0.0.1` désigne cet appareil. `7860` est le port par défaut, le numéro sur lequel l'application écoute. Les lanceurs (les scripts qui démarrent Marinara) permettent aussi aux autres appareils de ton réseau de l'atteindre, mais ceux-ci restent bloqués tant que tu n'as pas défini de connexion. L'application de bureau ne répond que sur cet ordinateur tant que tu n'as pas [laissé d'autres appareils se connecter](installation/desktop-app.md#let-other-devices-connect). Une installation Docker ou Podman ne répond que sur cet appareil tant que tu n'as pas modifié sa ligne de port ; voir [Conteneurs](installation/containers.md#open-marinara-from-another-device).

## Ouvrir Marinara sur ton téléphone

Sur un téléphone Android, l'[application Android](installation/android-app.md) fait tourner Marinara sans autre appareil. Pour ouvrir un Marinara qui tourne ailleurs :

1. Installe et démarre Marinara sur un ordinateur ou un serveur domestique.
   Avec l'application de bureau, suis d'abord [Laisser d'autres appareils se connecter](installation/desktop-app.md#let-other-devices-connect). Avec Docker ou Podman, suis d'abord [Ouvrir Marinara depuis un autre appareil](installation/containers.md#open-marinara-from-another-device).
2. Définis une connexion sur cet appareil. Voir [Accès à distance](REMOTE_ACCESS.md#option-1-login-recommended).
3. Dans Marinara, sur cet appareil, va dans **Settings → Advanced → Access** (Paramètres → Avancé → Accès). Sous **Open on a phone or tablet** (ouvrir sur un téléphone ou une tablette), tu vois l'adresse et son QR code. S'il y a plusieurs adresses, choisis celle du réseau qu'utilise ton téléphone. Si aucune adresse ne s'affiche, suis [Accès depuis un téléphone ou une tablette](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).
4. Sur ton téléphone, scanne le QR code avec l'appareil photo ou ouvre l'adresse dans un navigateur. Dans l'application Android, [utilise-la pour te connecter](installation/android-app.md#connect-to-marinara-on-another-device).

Pour un iPhone, voir [iOS et iPadOS](installation/ios-pwa.md).

## Après l'installation

Lis [Démarrer avec Marinara Engine](home/welcome.md) pour ajouter une connexion, créer ou importer un personnage et démarrer un chat. Pour faire les mises à jour plus tard, voir [Mettre à jour Marinara Engine](UPGRADING.md).

## Guides associés

- [Installation de l'application de bureau](installation/desktop-app.md)
- [Installation de l'application Android](installation/android-app.md)
- [Installation en conteneur](installation/containers.md)
- [Installation sur Windows](installation/windows.md)
- [Installation sur macOS et Linux](installation/macos-linux.md)
- [Installation sur Android (Termux)](installation/android-termux.md)
- [iOS et iPadOS](installation/ios-pwa.md)
- [Mettre à jour Marinara Engine](UPGRADING.md)
- [Démarrer avec Marinara Engine](home/welcome.md)
