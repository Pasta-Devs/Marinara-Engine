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

Avant de commencer, ferme l'ancien Marinara. Une copie faite pendant qu'il enregistre pourrait être corrompue.

1. Clique sur **Bring my data**.
2. Choisis le dossier où tu as installé Marinara, celui qui contient `start.bat` ou `start.sh`. Tu peux aussi choisir son dossier de données. Sous Windows, la fenêtre de choix s'ouvre sur le dossier de l'installateur Windows quand il y en a un.
3. Vérifie le dossier et la taille, puis clique sur **Copy** (copier). Une fenêtre de progression s'ouvre, et **Cancel** (annuler) arrête la copie.
4. Attends le message **Your data is in the app**, qui confirme que tes données sont dans l'application.
5. Regarde tes chats et tes personnages. Quand tout est là, tu peux supprimer l'ancienne installation.

Bon à savoir :

- Le disque qui contient les données de l'application doit avoir assez de place pour la copie, plus un dixième de sa taille ou 512 Mio, la plus grande des deux valeurs.
- Les clés API enregistrées continuent de fonctionner quand l'ancienne installation a sa clé de chiffrement. Si l'application dit qu'elle n'a trouvé aucune clé, saisis à nouveau tes clés API.
- Les réglages du fichier `.env` de l'ancienne installation sont aussi copiés : Marinara utilise donc le même port qu'avant. Une seule des deux installations peut tourner à la fois.
- Si le message **Your data is in the app** nomme des réglages qui utilisent encore des fichiers de l'ancienne installation, garde ces fichiers.

Si ça n'a pas marché, le message indique quoi faire, par exemple fermer l'ancien Marinara ou libérer de la place. Une copie annulée ou ratée ne laisse rien derrière elle, et l'application repose sa question.

## Fermer la fenêtre ou quitter

- **Sous Windows et macOS**, Marinara continue de tourner après la fermeture de la fenêtre. L'application te le signale la première fois.
- **Sous Linux**, fermer la fenêtre quitte l'application, car certains bureaux Linux n'affichent pas d'icône de notification (l'icône d'une application dans la zone de notification).

Pour changer cela, utilise **Keep running when the window is closed** (continuer en arrière-plan quand la fenêtre est fermée) dans le menu de l'icône de notification. Pour arrêter Marinara, choisis **Quit Marinara Engine** (quitter Marinara Engine) dans le même menu.

<a id="use-the-tray-icon"></a>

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

Si tu fais tourner un modèle sur cet ordinateur, désactive **Accélération matérielle** pour lui laisser la mémoire de la carte graphique. C'est alors ton processeur qui dessine la fenêtre, donc l'application active aussi [**Réduire les animations et effets d'ambiance**](../appearance/appearance-settings.md#other-app-style-controls) (réduire les animations et effets d'ambiance). Les autres appareils qui ouvrent ce Marinara partagent ce réglage.

Pour garder les effets, désactive **Reduce motion and effects** dans **Settings → Appearance → App Style** (Paramètres → Apparence → Style de l'application). L'application ne le réactive que la prochaine fois que tu désactives **Hardware acceleration**. Quand tu réactives **Hardware acceleration**, les effets reviennent aussi, sauf si tu as changé le réglage toi-même.

Si ton bureau Linux n'affiche pas d'icône, relance l'application pour faire revenir la fenêtre. Pour quitter, appuie sur <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

Pour donner une autre icône à l'application, utilise [**App icon**](../appearance/appearance-settings.md#app-icon) (icône de l'application) dans **Settings → Appearance → App Style**. L'icône de la barre des menus de macOS ne change pas.

Le menu et les messages de l'application elle-même utilisent la langue que tu choisis dans **Settings → General → App Behavior → Language** (Paramètres → Général → Comportement de l'application → Langue).

<a id="update-the-app"></a>

## Mettre à jour l'application

L'application cherche une nouvelle version à son démarrage. Si tu la laisses tourner, **Check for updates now**, dans le menu de l'icône de notification, cherche tout de suite. L'application ne télécharge rien avant ton accord, et une mise à jour ne touche pas à ton dossier de données.

1. Quand l'application annonce qu'une nouvelle version est disponible, clique sur **Install and restart** (installer et redémarrer). Avec **Later** (plus tard), la nouvelle version reste dans le menu de l'icône de notification.
2. Patiente pendant que l'application la télécharge. Marinara continue de tourner. Ensuite, il s'arrête, ce qui interrompt toute réponse en cours d'écriture, puis redémarre avec la nouvelle version.

Pour arrêter les recherches automatiques, désactive **Check for updates automatically** dans le menu de l'icône de notification. L'application ne cherche alors plus que quand tu choisis **Check for updates now**.

L'installation `.deb` ne peut pas se remplacer toute seule, et une AppImage placée dans un dossier où elle ne peut pas écrire non plus. L'application propose alors **Open the download page** (ouvrir la page de téléchargement). Télécharge la nouvelle version, quitte Marinara et installe-la par-dessus celle que tu as.

<a id="switch-to-a-pre-release-channel"></a>

## Passer à un canal de préversion

L'application est fournie avec **Latest Stable**, la dernière version publiée. Tu peux la faire passer sur une branche de préversion, comme **Staging/UAT**, pour essayer de nouvelles fonctions avant leur sortie. Les préversions peuvent être inachevées.

1. Ouvre **Settings → Advanced → Server & Updates** (paramètres → avancé → serveur et mises à jour) et trouve **Release Channel** (canal de publication).
2. Choisis un canal. La ligne en dessous indique ce qu'est ce canal.
3. Clique sur **Switch channel** (changer de canal), puis sur **Accept** (accepter) dans la question de l'application.
4. Clique sur **Restart now** (redémarrer maintenant), ou sur **Later** (plus tard) pour changer au prochain démarrage de l'application.

Le premier démarrage sur un nouveau canal prend dix minutes ou plus. L'application télécharge la branche depuis GitHub, vérifie chaque fichier, puis l'installe et la compile dans une fenêtre qui montre la progression. Ensuite, Marinara démarre sur ce canal, et le menu de l'icône de notification affiche **Channel:** (canal) suivi de son nom.

Quand un canal enregistre tes données dans un format de stockage plus récent que celui de tes données, l'application copie d'abord tes données dans le dossier `storage-backups` de ton dossier de données et te dit où. Les anciennes versions ne peuvent pas ouvrir des données dans un format plus récent, alors garde cette copie jusqu'à ce que tu sois sûr de vouloir rester.

<a id="update-a-pre-release-channel"></a>

### Mettre à jour un canal de préversion

À chaque démarrage, l'application vérifie si la branche du canal a une version plus récente et demande avant de mettre à jour. Elle ne vérifie le canal qu'une fois l'application elle-même à jour. Clique sur **Update** (mettre à jour) pour compiler la nouvelle version pendant que Marinara continue de tourner. Marinara redémarre une fois la compilation terminée. Avec **Later**, l'application redemande à la prochaine version plus récente, ou quand tu choisis **Check for updates now** dans le menu de l'icône de notification.

<a id="go-back-to-latest-stable"></a>

### Revenir à Latest Stable

Choisis **Latest Stable** sous **Release Channel**, clique sur **Switch channel**, puis redémarre l'application. L'application supprime les fichiers du canal au prochain démarrage.

Si le canal a déjà enregistré tes données dans un format de stockage plus récent, l'application refuse de revenir en arrière, car Latest Stable ne peut pas ouvrir ces données. Reste sur le canal jusqu'à ce que Latest Stable ait rattrapé son retard, ou restaure la copie de `storage-backups`.

Si la compilation d'un canal échoue ou ne démarre pas, Marinara exécute Latest Stable pour ce démarrage, te dit pourquoi et réessaie au prochain démarrage. Le canal et le [mode code source](#let-professor-mari-change-marinaras-own-code) ne peuvent pas être actifs en même temps : passer à un canal désactive le mode code source.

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
3. Vérifie les deux dossiers, puis clique sur **Déplacer**. Marinara s'arrête, ce qui interrompt toute réponse en cours d'écriture. L'application copie tes données, vérifie la copie et redémarre avec le nouveau dossier.
4. L'application demande **Do you want to remove the old folder?** (veux-tu supprimer l'ancien dossier ?). Clique sur **Keep old folder** (conserver l'ancien dossier) pour le garder. Tu peux le supprimer toi-même plus tard.

> **Avertissement :** **Remove old folder** (supprimer l'ancien dossier) supprime ce dossier et tout ce qu'il contient.

Si le déplacement échoue ou si tu l'annules, l'application continue d'utiliser l'ancien dossier.

Si `FILE_STORAGE_DIR`, dans ton `.env`, garde les chats, les personnages et les réglages dans un dossier situé hors du dossier de données, ce dossier reste où il est. L'application te le signale avant le déplacement.

Sous Windows, un nouveau dossier sur un second disque prend les autorisations de l'endroit où il se trouve. D'autres comptes de l'ordinateur peuvent peut-être le lire.

<a id="let-other-devices-connect"></a>

## Laisser d'autres appareils se connecter

L'application de bureau ne répond qu'à son propre ordinateur, sauf si la ligne `HOST` de son fichier `.env` dit autre chose. Les lanceurs des anciennes installations permettent aux appareils de ton réseau de se connecter sans cette ligne. Tu peux donc avoir besoin de ces étapes même si ton téléphone arrivait à se connecter avant. Si tu as repris tes données et que leur `.env` avait une ligne `HOST`, l'application l'utilise.

1. Ouvre le fichier `.env` du dossier de données avec un éditeur de texte.
2. Ajoute cette ligne, ou modifie la ligne `HOST` qui s'y trouve. Enregistre ensuite le fichier.

   ```env
   HOST=0.0.0.0
   ```

3. Dans Marinara, clique sur **Restart Server** (redémarrer le serveur) dans **Settings → Advanced → Server & Updates** (Paramètres → Avancé → Serveur et mises à jour).
4. Définis une connexion, c'est-à-dire un nom d'utilisateur et un mot de passe. Voir [Accès à distance](../REMOTE_ACCESS.md#option-1-login-recommended).

**Settings → Advanced → Access** (Paramètres → Avancé → Accès) affiche ensuite l'adresse à utiliser sur ton téléphone et son QR code. Pour la suite des étapes, consulte [Accès depuis un téléphone ou une tablette](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

<a id="let-professor-mari-change-marinaras-own-code"></a>

## Laisser Professor Mari modifier le code de Marinara

Le mode code source est destiné à ceux qui veulent que [Professor Mari](../home/professor-mari.md) change le fonctionnement de Marinara lui-même. L'application exécute alors Marinara à partir d'une copie de son code source, c'est-à-dire des fichiers à partir desquels le programme est compilé, et Professor Mari peut modifier cette copie. Tu n'en as besoin pour rien d'autre. Il est désactivé tant que tu ne l'actives pas.

Avant de commencer, vérifie que le disque où se trouve `desktop-settings.json` a 4 Go de libres (voir [Trouver tes données et tes réglages](#find-your-data-and-settings)). Environ 2,5 Go restent occupés ensuite.

<a id="turn-on-source-mode"></a>

### Activer le mode code source

1. Dans la fenêtre de l'application elle-même, ouvre **Settings → Advanced → Source mode** (Paramètres → Avancé → Mode code source). La section n'apparaît pas dans un navigateur.
2. Active **Run Marinara Engine from its source** (exécuter Marinara Engine depuis son code source). L'application demande **Turn on source mode?** (activer le mode code source ?) et indique ce qu'elle télécharge.
3. Clique sur **Accept** (accepter). L'application ne télécharge rien avant, et **Decline** (refuser) ne change rien.
4. Attends. L'application télécharge le code source depuis GitHub et ses bibliothèques depuis le registre npm, un dépôt public de bibliothèques pour programmes, soit environ 650 Mo en tout. Elle compile ensuite la copie. Cela peut prendre dix minutes ou plus. Marinara continue de fonctionner pendant ce temps, et **Cancel** dans la fenêtre de progression arrête l'opération.
5. Une fois l'opération terminée, Marinara redémarre, ce qui interrompt toute réponse en cours d'écriture. La section affiche alors **On. Marinara Engine runs from the copy of its source.** (activé, Marinara Engine s'exécute depuis la copie de son code source).

Tes personnages, tes chats et tes réglages restent les mêmes. Les deux versions utilisent le même dossier de données.

Si l'opération a échoué, l'application dit pourquoi, et Marinara continue avec sa version intégrée. Réactive l'interrupteur pour reprendre là où elle s'est arrêtée.

### L'activer en passant par Professor Mari

Demande à Professor Mari une modification du code de Marinara lui-même, par exemple une autre couleur pour un bouton. L'application pose la même question sur l'ordinateur où elle tourne, avec la raison donnée par Professor Mari au-dessus. Clique sur **Accept** ou **Decline**.

Elle ne continue pas toute seule après le redémarrage. Écris-lui de nouveau quand Marinara est revenu. Après **Refuser**, ses demandes n'affichent plus de question pendant dix minutes. L'interrupteur dans **Paramètres** fonctionne tout de suite.

### Compiler la copie après une modification

Une modification de la copie prend effet une fois que l'application l'a recompilée. Professor Mari lance elle-même la compilation quand elle a modifié quelque chose. Après une modification de ta part, clique sur **Build again** (recompiler) dans **Settings → Advanced → Source mode**.

**Settings → Advanced → Source mode** indique où se trouve la copie. Elle est dans le dossier `source`, à côté de `desktop-settings.json` (voir [Trouver tes données et tes réglages](#find-your-data-and-settings)). Elle ne fait pas partie de ton dossier de données : une sauvegarde ne la contient donc pas.

<a id="if-a-build-fails"></a>

### Si la compilation échoue

L'application dit ce qui a échoué et exécute sa version intégrée. Le mode code source reste activé, et rien n'est supprimé dans la copie. La même chose se produit quand une copie modifiée s'arrête juste après son démarrage.

- Demande à Professor Mari de réparer la modification. Elle peut lire ce qui a échoué et a toujours accès à la copie.
- Ou annule la modification dans la copie, puis clique sur **Build again**.

L'application refuse une modification qui enregistrerait tes données d'une façon que sa version intégrée ne peut pas lire. Marinara continue alors de fonctionner comme avant.

### Quand l'application se met à jour

L'application se met à jour comme d'habitude, et les modifications de ta copie sont appliquées à la nouvelle version. Si le mode code source est activé, voici ce qui se passe après la mise à jour :

1. Marinara démarre avec sa version intégrée, pour que tu puisses continuer à l'utiliser tout de suite.
2. L'application télécharge le code source de la nouvelle version et y applique tes modifications. Une fenêtre de progression indique où en est l'opération. **Annuler** l'arrête pour le moment.
3. Une fois la nouvelle copie compilée, Marinara redémarre, ce qui interrompt toute réponse en cours d'écriture. Il s'exécute ensuite depuis la nouvelle copie, et l'application supprime l'ancienne.

Cela télécharge environ 150 Mo ainsi que les bibliothèques nouvelles dans cette version. Il faut 2 Go d'espace libre. Si tu es hors ligne ou si tu cliques sur **Annuler**, l'application garde ton ancienne copie et réessaie au prochain démarrage.

Si le mode code source est désactivé, l'application ne télécharge rien après une mise à jour. Tes modifications sont appliquées quand tu réactives le mode code source.

### Si une modification entre en conflit avec la nouvelle version

Une nouvelle version peut contenir un autre texte aux mêmes lignes que celles modifiées par toi ou Professor Mari. L'application indique alors les noms de ces fichiers, jusqu'à dix, et n'applique aucune de tes modifications. `logs/server.log`, dans le dossier de données, les nomme tous. Marinara exécute sa version intégrée, le mode code source est désactivé et ton ancienne copie reste telle quelle.

1. Clique sur **Accepter** dans ce message pour continuer sans les modifications de ces fichiers. Toutes les autres modifications sont appliquées. Pour le faire plus tard, réactive le mode code source. L'application indique les mêmes fichiers avant que tu acceptes.
2. Quand Marinara s'exécute depuis la nouvelle copie, demande à Professor Mari de refaire les modifications manquantes. Elle les trouve dans le dossier `left-out-changes` de la nouvelle copie, à côté des fichiers tels qu'ils étaient avant la modification. **Paramètres → Avancé → Mode code source** indique où se trouve ce dossier.
3. Supprime le dossier `left-out-changes` quand tu n'en as plus besoin.

L'application garde aussi l'ancienne copie avec toutes ses modifications, dans le dossier `source`, à côté de `desktop-settings.json`. Le nom du dossier contient le numéro de l'ancienne version. Tu peux le supprimer, ainsi que le dossier du même nom qui se termine par `.tools`.

Une modification peut aussi s'appliquer sans conflit mais ne pas fonctionner avec la nouvelle version, si bien que la nouvelle copie ne se compile pas ou ne démarre pas au premier essai. L'application garde alors aussi l'ancienne copie. Voir [Si la compilation échoue](#if-a-build-fails).

### Désactiver le mode code source

1. Désactive **Run Marinara Engine from its source** dans **Settings → Advanced → Source mode**.
2. Clique sur **Accept**. Marinara redémarre et exécute sa version intégrée.

La copie reste sur le disque avec ses modifications, et l'application la réutilise quand tu actives le mode code source. Pour libérer l'espace, désactive le mode code source, puis supprime le dossier `source`.

## Ce qui change par rapport à une installation depuis les sources

- **Professor Mari** ne peut ni lire ni modifier les fichiers du programme, ni lancer des commandes shell, ni installer des bibliothèques. L'application n'a pas de fichiers de programme qu'elle pourrait modifier tant que tu n'as pas activé le [mode code source](#let-professor-mari-change-marinaras-own-code). Elle crée et modifie toujours des personnages, des personas, des lorebooks et des presets.
- **Claude (Subscription)** a un bouton **Sign in** (s'identifier) tant que Claude Code, le programme qui le fait fonctionner, n'est pas connecté. Le bouton n'apparaît que dans la fenêtre de l'application, pas dans un navigateur.
- **Claude Code** ne fait pas partie de l'application. Marinara utilise celui de ton ordinateur s'il est assez récent. Sinon, il télécharge sa propre copie la première fois que tu testes ou utilises le compte. Voir [Quand Marinara télécharge Claude Code](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **Sur un Mac avec un processeur Intel**, les petits modèles locaux pour Memory Recall, la reconnaissance vocale, les voix et le lecteur d'humeur des avatars ne fonctionnent pas. Pour les trois premiers, tu peux utiliser à la place un compte auprès d'un service.
- **Speech-to-text** (reconnaissance vocale), le bouton de microphone des champs de saisie du chat, ne fonctionne pas dans la fenêtre de l'application. Choisis **Open in browser** dans le menu de l'icône de notification et dicte ton texte là, dans un navigateur qui le permet, comme Chrome ou Safari. Sur un Mac, l'application ne peut pas du tout utiliser le microphone.
- **Le correcteur orthographique** suit la langue de ton système sous Windows et Linux, et fonctionne sans connexion internet en anglais, français, allemand, hindi, coréen, polonais, portugais, russe et espagnol. Pour toute autre langue, il n'y a pas de correcteur orthographique sous Linux, et Windows utilise le sien si cette langue y est installée. macOS utilise son propre correcteur orthographique.
- **Fais un clic droit** sur un mot souligné pour choisir une suggestion ou **Add to dictionary** (ajouter au dictionnaire). Sous macOS et Windows, **Add to dictionary** ajoute aussi le mot au dictionnaire du système, que d'autres programmes utilisent. Dans tout champ de texte, un clic droit propose **Cut** (couper), **Copy** et **Paste** (coller).
- **Les mises à jour** viennent de l'application elle-même. Dans **Settings**, il y a **Release Channel** (canal de publication), mais pas **Apply Update** (appliquer la mise à jour). Voir [Passer à un canal de préversion](#switch-to-a-pre-release-channel).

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
