# Guide d'installation de l'application de bureau

L'application de bureau de Marinara Engine fait tourner Marinara sur ton ordinateur, dans sa propre fenêtre. Elle existe pour Windows, macOS et Linux, et c'est le premier choix pour une nouvelle installation sur ces systèmes. Tu n'as besoin ni d'un navigateur, ni de Node.js, ni de Git.

## Télécharger l'application

1. Ouvre la [dernière version](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest).
2. Télécharge le fichier qui correspond à ton ordinateur. Dans le tableau, `<version>` remplace le numéro de version.

| Ton ordinateur | Fichier |
| --- | --- |
| Windows, processeur Intel ou AMD 64 bits | `Marinara-Engine-<version>-windows-x64.exe` |
| Mac avec Apple Silicon | `Marinara-Engine-<version>-macos-arm64.dmg` |
| Mac avec un processeur Intel | `Marinara-Engine-<version>-macos-x64.dmg` |
| Ubuntu, Debian et les autres systèmes Linux qui utilisent des fichiers `.deb`, processeur Intel ou AMD 64 bits | `Marinara-Engine-<version>-linux-x64.deb` |
| Autres systèmes Linux, processeur Intel ou AMD 64 bits | `Marinara-Engine-<version>-linux-x64.AppImage` |

`Marinara-Engine-Installer-<version>.exe` est un autre fichier : l'ancien [installateur Windows](windows.md).

Si la version ne propose aucun fichier pour ton ordinateur, installe Marinara avec le [guide Windows](windows.md), le [guide macOS et Linux](macos-linux.md) ou un [conteneur](containers.md). Mis à part le Mac, il n'y a pas de fichier pour les processeurs ARM.

## Installer l'application

### Windows

1. Ouvre le fichier `.exe` téléchargé. Il installe l'application pour ton compte Windows. Il ne pose aucune question et n'a pas besoin des droits d'administrateur.
2. Ouvre **Marinara Engine** depuis le menu Démarrer ou le raccourci du bureau.

Le raccourci du bureau porte le même nom que celui de l'ancien [installateur Windows](windows.md). Une fois l'application installée, le raccourci **Marinara Engine** du bureau ouvre l'application, et l'ancienne installation démarre toujours avec `start.bat`, dans son propre dossier. Si tu désinstalles l'ancienne installation, ce raccourci du bureau disparaît aussi. L'entrée de l'application dans le menu Démarrer reste, et tu peux t'en servir pour créer un nouveau raccourci.

### macOS

1. Ouvre le fichier `.dmg` téléchargé. Une fenêtre montre l'application et le dossier Applications.
2. Fais glisser l'application sur le dossier Applications.
3. Ouvre **Marinara Engine** depuis le dossier Applications.

### Linux avec le fichier .deb

1. Ouvre un terminal (une fenêtre où tu tapes des commandes) dans le dossier qui contient le fichier téléchargé.
2. Installe le fichier.

   ```bash
   sudo apt-get install ./Marinara-Engine-*-linux-x64.deb
   ```

3. Ouvre **Marinara Engine** depuis le menu des applications, ou lance `marinara-engine`.

### Linux avec l'AppImage

Une AppImage est un seul fichier qui contient toute l'application. Rien n'est installé.

1. Déplace le fichier dans un dossier où il peut rester. L'application ne se met à jour toute seule que dans un dossier où elle a le droit d'écrire, et le fichier garde son nom.
2. Ouvre un terminal dans ce dossier.
3. Rends le fichier exécutable, puis lance-le.

   ```bash
   chmod +x Marinara-Engine-*-linux-x64.AppImage
   ./Marinara-Engine-*-linux-x64.AppImage
   ```

> **Avertissement :** sur Ubuntu 24.04, utilise le fichier `.deb`. L'AppImage y démarre sans le bac à sable, la protection qui isole du reste de ton ordinateur les pages affichées dans la fenêtre de l'application.

## Démarrer l'application pour la première fois

La première fois, l'application pose une seule question : **Do you already use Marinara Engine on this computer?** (utilises-tu déjà Marinara Engine sur cet ordinateur ?).

- **Start fresh** (repartir de zéro) ouvre un nouveau Marinara, vide.
- **Bring my data** (reprendre mes données) copie tes personnages, tes chats, tes connexions et tes réglages depuis une installation que tu as déjà. Les étapes sont ci-dessous.

L'application ne pose la question que tant qu'elle n'a pas de données à elle. Pour reprendre des données plus tard, ou depuis un autre ordinateur, utilise **Download Backup** (télécharger la sauvegarde) là-bas et **Import Profile** (importer un profil) ici. Voir [Sauvegarder et restaurer Marinara](../data/backup-and-restore.md).

<a id="bring-your-data-from-an-earlier-install"></a>

### Reprendre les données d'une ancienne installation

L'application copie tes données. Elle ne modifie, ne déplace et ne supprime jamais rien dans l'ancienne installation.

Avant de commencer, ferme l'ancien Marinara. Une copie faite pendant qu'il enregistre pourrait être abîmée.

1. Clique sur **Bring my data**.
2. Choisis le dossier où tu as installé Marinara, celui qui contient `start.bat` ou `start.sh`. Tu peux aussi choisir son dossier de données. Sous Windows, la fenêtre de choix s'ouvre sur le dossier de l'installateur Windows quand il y en a un.
3. Vérifie le dossier et la taille, puis clique sur **Copy** (copier). Une fenêtre de progression s'ouvre, et **Cancel** (annuler) arrête la copie.
4. Attends le message **Your data is in the app**, qui confirme que tes données sont dans l'application.
5. Regarde tes chats et tes personnages. Quand tout est là, tu peux supprimer l'ancienne installation.

Bon à savoir :

- Le disque qui contient les données de l'application doit avoir assez de place pour la copie, plus un dixième de sa taille ou 512 Mio, la plus grande des deux valeurs.
- Les clés API enregistrées continuent de fonctionner quand l'ancienne installation a sa clé de chiffrement. Si l'application dit qu'elle n'a trouvé aucune clé, saisis à nouveau tes clés API.
- Les réglages du fichier `.env` de l'ancienne installation viennent aussi : Marinara utilise donc le même port qu'avant. Une seule des deux installations peut tourner à la fois.
- Si le message **Your data is in the app** nomme des réglages qui utilisent encore des fichiers de l'ancienne installation, garde ces fichiers.

Si ça n'a pas marché, le message indique quoi faire, par exemple fermer l'ancien Marinara ou libérer de la place. Une copie annulée ou ratée ne laisse rien derrière elle, et l'application repose sa question.

## Fermer la fenêtre ou quitter

- **Sous Windows et macOS**, Marinara continue de tourner après la fermeture de la fenêtre. L'application te le signale la première fois.
- **Sous Linux**, fermer la fenêtre quitte l'application, car certains bureaux Linux n'affichent pas d'icône de notification (l'icône d'une application dans la zone de notification).

Pour changer cela, utilise **Keep running when the window is closed** (continuer en arrière-plan quand la fenêtre est fermée) dans le menu de l'icône de notification. Pour arrêter Marinara, choisis **Quit Marinara Engine** (quitter Marinara Engine) dans le même menu.

## Utiliser l'icône de notification

Pendant que l'application tourne, son icône se trouve dans la zone de notification de la barre des tâches sous Windows, dans la barre des menus sous macOS, ou dans la zone de notification du bureau sous Linux. Windows peut la masquer sous la flèche.

- **Windows :** clique sur l'icône pour ouvrir la fenêtre. Fais un clic droit dessus pour ouvrir le menu.
- **macOS :** clique sur l'icône pour ouvrir le menu. L'icône du Dock ouvre la fenêtre.
- **Linux :** un clic ouvre le menu ou la fenêtre, selon ton bureau.

| Entrée du menu | Ce qu'elle fait |
| --- | --- |
| **Open Marinara Engine** (ouvrir Marinara Engine) | Affiche la fenêtre. |
| **Open in browser** (ouvrir dans le navigateur) | Ouvre Marinara dans ton navigateur. |
| **Update to Marinara Engine** (mettre à jour vers Marinara Engine) et un numéro de version | Installe la nouvelle version. N'apparaît que s'il y en a une. |
| **Check for updates now** (rechercher les mises à jour maintenant) | Cherche tout de suite une nouvelle version. |
| **Check for updates automatically** (rechercher les mises à jour automatiquement) | Active ou désactive la recherche automatique. |
| **Keep running when the window is closed** | Laisse Marinara tourner en arrière-plan. Activé par défaut sous Windows et macOS. |
| **Hardware acceleration** (accélération matérielle) | Dessine la fenêtre avec la carte graphique. Activé par défaut. Un changement demande un redémarrage, que l'application te propose. |
| **Move data folder…** (déplacer le dossier de données…) | Déplace tes données vers un autre dossier ou un autre disque. |
| **Quit Marinara Engine** | Arrête Marinara. |

Si ton bureau Linux n'affiche pas d'icône, relance l'application pour faire revenir la fenêtre. Pour quitter, appuie sur <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

Le menu et les messages de l'application elle-même utilisent la langue que tu choisis dans **Settings → General → App Behavior → Language** (Paramètres → Général → Comportement de l'application → Langue).

<a id="update-the-app"></a>

## Mettre à jour l'application

L'application cherche une nouvelle version à son démarrage. Si tu la laisses tourner, **Check for updates now**, dans le menu de l'icône de notification, cherche tout de suite. L'application ne télécharge rien avant ton accord, et une mise à jour ne touche pas à ton dossier de données.

1. Quand l'application annonce qu'une nouvelle version est disponible, clique sur **Install and restart** (installer et redémarrer). Avec **Later** (plus tard), la nouvelle version reste dans le menu de l'icône de notification.
2. Patiente pendant que l'application la télécharge. Marinara continue de tourner. Ensuite, il s'arrête, ce qui coupe une réponse en cours d'écriture, puis redémarre avec la nouvelle version.

Pour arrêter les recherches automatiques, désactive **Check for updates automatically** dans le menu de l'icône de notification. L'application ne cherche alors plus que quand tu choisis **Check for updates now**.

L'installation `.deb` ne peut pas se remplacer toute seule, et une AppImage placée dans un dossier où elle ne peut pas écrire non plus. L'application propose alors **Open the download page** (ouvrir la page de téléchargement). Télécharge la nouvelle version, quitte Marinara et installe-la par-dessus celle que tu as.

<a id="find-your-data-and-settings"></a>

## Trouver tes données et tes réglages

Tes personnages, tes chats et tes fichiers sont dans un seul dossier, le dossier de données.

| Système | Dossier de données, sauf si tu l'as déplacé |
| --- | --- |
| Windows | `%APPDATA%\Marinara Engine\data` |
| macOS | `~/Library/Application Support/Marinara Engine/data` |
| Linux | `~/.config/Marinara Engine/data` |

Il contient aussi deux autres choses :

- `.env`, le fichier texte des réglages du serveur. Voir la [référence de configuration du serveur](../CONFIGURATION.md).
- `logs/server.log`, le log auquel les messages d'erreur renvoient.

Si tu as déplacé le dossier et oublié où, ouvre `desktop-settings.json`. Ce fichier reste dans le dossier `Marinara Engine` de ton système, par exemple `%APPDATA%\Marinara Engine` sous Windows. La ligne `dataDir` indique l'emplacement.

Pour savoir ce que contiennent les autres dossiers, voir [Où Marinara enregistre tes données](../data/where-data-is-stored.md).

<a id="move-the-data-folder"></a>

### Déplacer le dossier de données

Tu peux déplacer tes données, par exemple vers un second disque.

1. Choisis **Move data folder…** dans le menu de l'icône de notification.
2. Choisis un dossier vide, ou bien un disque ou un dossier qui contient d'autres fichiers. Dans ces deux derniers cas, l'application propose d'y créer un nouveau dossier nommé `Marinara Engine Data`. Clique sur **Make the folder** (créer le dossier).
3. Vérifie les deux dossiers, puis clique sur **Move** (déplacer). Marinara s'arrête, ce qui coupe une réponse en cours d'écriture. L'application copie tes données, vérifie la copie et redémarre avec le nouveau dossier.
4. L'application demande **Do you want to remove the old folder?** (veux-tu supprimer l'ancien dossier ?). Clique sur **No** (non) pour le garder. Tu peux le supprimer toi-même plus tard.

> **Avertissement :** **Yes** (oui) supprime l'ancien dossier et tout ce qu'il contient.

Si le déplacement échoue ou si tu l'annules, l'application continue d'utiliser l'ancien dossier.

Si `FILE_STORAGE_DIR`, dans ton `.env`, garde les chats, les personnages et les réglages dans un dossier situé hors du dossier de données, ce dossier reste où il est. L'application te le signale avant le déplacement.

Sous Windows, un nouveau dossier sur un second disque prend les autorisations de l'endroit où il se trouve. D'autres comptes de l'ordinateur peuvent peut-être le lire.

<a id="let-other-devices-connect"></a>

## Laisser d'autres appareils se connecter

L'application de bureau ne répond qu'à son propre ordinateur, sauf si la ligne `HOST` de son fichier `.env` dit autre chose. Les lanceurs des anciennes installations ouvrent Marinara à ton réseau sans cette ligne. Tu peux donc avoir besoin de ces étapes même si ton téléphone arrivait à se connecter avant. Si tu as repris tes données et que leur `.env` avait une ligne `HOST`, l'application l'utilise.

1. Ouvre le fichier `.env` du dossier de données avec un éditeur de texte.
2. Ajoute cette ligne, ou modifie la ligne `HOST` qui s'y trouve. Enregistre ensuite le fichier.

   ```env
   HOST=0.0.0.0
   ```

3. Dans Marinara, clique sur **Restart Server** (redémarrer le serveur) dans **Settings → Advanced → Server & Updates** (Paramètres → Avancé → Serveur et mises à jour).
4. Définis une connexion, c'est-à-dire un nom d'utilisateur et un mot de passe. Voir [Accès à distance](../REMOTE_ACCESS.md#option-1-login-recommended).

**Settings → Advanced → Access** (Paramètres → Avancé → Accès) affiche ensuite l'adresse à utiliser sur ton téléphone et son QR code.

## Ce qui change par rapport à une installation depuis les sources

- **Professor Mari** ne peut ni lire ni modifier les fichiers du programme, ni lancer des commandes shell, ni installer des bibliothèques. L'application n'a pas de fichiers de programme qu'elle pourrait modifier. Elle crée et modifie toujours des personnages, des personas, des lorebooks et des presets.
- **Claude (Subscription)** a un bouton **Sign in** (s'identifier) tant que Claude Code, le programme qui le fait fonctionner, n'est pas connecté. Le bouton n'apparaît que dans la fenêtre de l'application, pas dans un navigateur.
- **Claude Code** ne fait pas partie de l'application. Marinara utilise celui de ton ordinateur s'il est assez récent. Sinon, il télécharge sa propre copie la première fois que tu testes ou utilises le compte. Voir [Quand Marinara télécharge Claude Code](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **Sur un Mac avec un processeur Intel**, les petits modèles locaux pour Memory Recall, la reconnaissance vocale, les voix et le lecteur d'humeur des avatars ne fonctionnent pas. Pour les trois premiers, tu peux utiliser à la place un compte auprès d'un service.
- **Speech-to-text** (reconnaissance vocale), le bouton de microphone des champs de saisie du chat, ne fonctionne pas dans la fenêtre de l'application. Choisis **Open in browser** dans le menu de l'icône de notification et dicte ton texte là, dans un navigateur qui le permet, comme Chrome ou Safari. Sur un Mac, l'application ne peut pas du tout utiliser le microphone.
- **Le correcteur orthographique** suit la langue de ton système sous Windows et Linux, et fonctionne sans connexion internet en anglais, français, allemand, hindi, coréen, polonais, portugais, russe et espagnol. Pour toute autre langue, il n'y a pas de correcteur orthographique sous Linux, et Windows utilise le sien si cette langue y est installée. macOS utilise son propre correcteur orthographique.
- **Fais un clic droit** sur un mot souligné pour choisir une suggestion ou **Add to dictionary** (ajouter au dictionnaire). Sous macOS et Windows, **Add to dictionary** ajoute aussi le mot au dictionnaire du système, que d'autres programmes utilisent. Dans tout champ de texte, un clic droit propose **Cut** (couper), **Copy** et **Paste** (coller).
- **Les mises à jour** viennent de l'application elle-même. Dans **Settings**, il n'y a ni **Release Channel** (canal de publication) ni **Apply Update** (appliquer la mise à jour).

## Désinstaller l'application

- **Windows :** désinstalle **Marinara Engine** dans **Installed apps** (applications installées).
- **macOS :** quitte l'application, puis supprime-la du dossier Applications.
- **Linux, fichier `.deb` :** lance `sudo apt-get remove marinara-engine-desktop`.
- **Linux, AppImage :** quitte l'application, puis supprime le fichier.

Tes données restent sur l'ordinateur : une installation ultérieure les retrouve donc. Pour les supprimer aussi, supprime le dossier `Marinara Engine` qui contient le dossier de données (voir [Trouver tes données et tes réglages](#find-your-data-and-settings)). Si tu as déplacé le dossier de données, supprime-le également. Avant de le faire, cherche `FILE_STORAGE_DIR` dans le fichier `.env` du dossier de données, et dans les variables d'environnement de ton ordinateur si tu l'y as défini un jour. La valeur de l'environnement [l'emporte](../CONFIGURATION.md#edit-the-env-file). Si la valeur qui s'applique nomme un dossier situé ailleurs, tes personnages et tes chats sont dans ce dossier : supprime-le donc aussi.

> **Avertissement :** supprimer ces dossiers efface tes personnages et tes chats. [Télécharge d'abord une sauvegarde](../data/backup-and-restore.md#download-backup).

Sur un Mac, le dossier `~/Library/Caches/marinara-engine-desktop-updater` reste aussi. Il contient la dernière mise à jour téléchargée, et tu peux le supprimer.

## En cas de problème

Voir [Problèmes de l'application de bureau](../TROUBLESHOOTING.md#desktop-app-problems).

## Guides associés

- [Installation de Marinara Engine](../INSTALLATION.md)
- [Mettre à jour Marinara Engine](../UPGRADING.md)
- [Accès à distance : connexion et liste d'autorisation d'IP](../REMOTE_ACCESS.md)
- [Où Marinara enregistre tes données](../data/where-data-is-stored.md)
