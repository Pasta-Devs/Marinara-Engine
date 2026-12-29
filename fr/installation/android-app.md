# Guide d'installation de l'application Android

L'application Android de Marinara Engine fait tourner Marinara directement sur ton téléphone ou ta tablette. Elle n'a besoin ni d'un ordinateur ni de Termux. Elle peut aussi ouvrir un Marinara qui tourne sur un autre appareil, par exemple ton ordinateur.

<a id="before-you-start"></a>

## Avant de commencer

- Il te faut Android 8 ou une version plus récente.
- Pour faire tourner Marinara sur le téléphone lui-même, il te faut aussi la version 124 ou plus récente d'**Android System WebView**, la partie d'Android qui affiche les pages web dans les applications. Google Play la met à jour. Sur certains téléphones, c'est Chrome qui s'en charge, et l'application te dit laquelle des deux mettre à jour.

Avec une version plus ancienne, l'application peut quand même ouvrir un Marinara qui tourne sur un autre appareil.

<a id="install-the-app"></a>

## Installer l'application

1. Sur ton téléphone, touche [Télécharger l'application Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). Le fichier s'appelle `marinara-engine-android-app.apk`. Un APK est un fichier d'installation d'application Android.
2. Ouvre le fichier téléchargé et laisse Android installer l'application.
3. Ouvre **Marinara Engine**.
4. Sous **Are you 18 or older?** (as-tu 18 ans ou plus ?), touche **Yes** (oui). **No** (non) ferme l'application.
5. Lis les points principaux des conditions d'utilisation et touche **Accept** (accepter).

L'application demande ton âge une seule fois. Si les conditions changent plus tard, elle peut te les montrer encore une fois.

> **Remarque :** `marinara-engine-android.apk`, sans `-app` dans le nom, est l'APK Termux. C'est l'ancienne façon de faire tourner Marinara sur Android, et une application à part. Voir le [guide Termux](android-termux.md).

## Démarrer Marinara sur ton téléphone

1. Touche **Start Marinara Engine** (démarrer Marinara Engine).
2. Attends que l'écran d'accueil de Marinara s'ouvre.
3. Ajoute un compte pour un service d'IA. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

La prochaine fois que tu ouvriras l'application, elle démarrera Marinara toute seule.

Tes chats et tes personnages sont enregistrés sur le téléphone. Seule l'application peut ouvrir ce Marinara. Un navigateur ou un autre appareil ne le peut pas.

Si ça n'a pas marché :

- **Il n'y a pas de bouton Start Marinara Engine.** Android System WebView ou Chrome est trop ancien. Mets à jour dans Google Play l'application que l'écran indique, puis rouvre Marinara Engine.
- **This is taking longer than usual.** Le démarrage prend plus de temps que d'habitude. Attends encore, ou touche **Try again** (réessayer).

Pour les autres messages, voir [Problèmes de l'application Android](../TROUBLESHOOTING.md#android-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Se connecter à Marinara sur un autre appareil

Avant de commencer, vérifie que l'autre appareil laisse entrer ton téléphone et qu'une connexion (un nom d'utilisateur et un mot de passe) y est définie. Voir [Accès à distance](../REMOTE_ACCESS.md#option-1-login-recommended). Les deux appareils doivent être sur le même réseau, sauf si tu utilises [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. Sur l'écran de démarrage, touche **Click here to connect to it** (clique ici pour t'y connecter). Le cadre **Connect to your Engine** (se connecter à ton Engine) s'ouvre.
2. Saisis l'adresse de l'autre appareil, par exemple `192.168.1.50:7860`.
   Ou touche **Scan** (scanner) et pointe le téléphone vers le QR code affiché dans **Settings → Advanced → Access** (Paramètres → Avancé → Accès) sur l'autre appareil. L'application se connecte alors toute seule.
3. Touche **Connect** (se connecter).
4. Saisis ton nom d'utilisateur et ton mot de passe quand Marinara te les demande.

Un [proxy de connexion](../REMOTE_ACCESS.md#login-proxies-forward-auth) placé devant Marinara peut afficher sa propre page de connexion dans l'application, mais la page de connexion de Google ne s'y ouvre pas.

L'application demande l'accès à l'appareil photo quand tu touches **Scan**. À partir d'Android 17, Android t'interroge aussi sur **Nearby devices** (appareils à proximité) la première fois. Accepte, car sans cette autorisation l'application ne peut pas atteindre ton réseau.

<a id="switch-between-your-phone-and-another-device"></a>

### Passer de ton téléphone à un autre appareil

L'application ouvre le dernier Marinara que tu as utilisé. Pour en changer, va dans **Settings → Advanced → Engine in this app** (Paramètres → Avancé → Engine dans cette application). Touche **Connect to another device** (se connecter à un autre appareil) quand Marinara tourne sur ton téléphone, ou **Switch Engine** (changer d'Engine) quand il tourne sur un autre appareil. Tu peux aussi appuyer longuement sur l'icône de l'application et toucher **Change server** (changer de serveur).

## Ce qui change sur un téléphone

Certaines choses ne fonctionnent pas quand Marinara tourne sur le téléphone lui-même.

| Pas sur un téléphone | Ce que tu peux faire |
| --- | --- |
| Le modèle intégré, la reconnaissance vocale locale et les voix intégrées | Utilise un compte auprès d'un service. |
| Les abonnements Claude, ChatGPT et Grok | Utilise une clé API. Les abonnements ont besoin d'un programme sur un ordinateur. |
| Les agents sans version pour téléphone, comme Calls, Noodle et Slurp | Regarde dans **Agent organizer** (organisateur d'agents). Il affiche **No phone version yet** pour ces agents. |
| Télécharger des cartes de personnage et des lorebooks dans Marinara | Télécharge le fichier dans ton navigateur, puis [importe-le](../characters/import-export.md#importing-a-character). |
| Créer des sprites, supprimer des arrière-plans et retoucher des images | Fais-le sur un ordinateur. |
| Importer un dossier SillyTavern entier | Importe les personnages, les chats, les presets et les lorebooks un par un. |
| Le travail de Professor Mari sur les fichiers du programme | Il n'y a pas de solution de remplacement. Elle crée et modifie toujours des personnages, des personas, des lorebooks et des presets. |
| Les extensions d'autres personnes | Utilise un Marinara sur un ordinateur. Celles que Professor Mari écrit pour toi sur le téléphone fonctionnent. |
| Le multijoueur, la recherche de GIF, les fenêtres séparées et le fichier `.env` des réglages du serveur | Utilise un Marinara sur un ordinateur. |

Les outils personnalisés qui exécutent un script fonctionnent sur le téléphone, mais ils sont désactivés au départ. Active **Run custom script tools** (exécuter les outils de script personnalisés) dans **Settings → Advanced → Custom script tools** (Paramètres → Avancé → Outils de script personnalisés).

Quand l'application affiche un Marinara qui tourne sur un autre appareil, c'est cet appareil qui fait le travail. Seules les fenêtres séparées manquent alors.

Quand Marinara tourne sur le téléphone lui-même, tu peux désactiver deux téléchargements en arrière-plan dans **Settings → Advanced → Background requests** (Paramètres → Avancé → Requêtes en arrière-plan). **Marinara notices** (avis de Marinara) est le téléchargement, toutes les heures, des [avertissements des mainteneurs](../CONFIGURATION.md#marinara-notices), par exemple sur un problème de sécurité. **Background model list refresh** (actualisation des listes de modèles en arrière-plan) est le téléchargement quotidien des [listes de modèles de tes services en ligne](../CONFIGURATION.md#background-model-list-refresh). Après avoir activé ou désactivé le second, ferme l'application et rouvre-la.

Quand Marinara tourne sur le téléphone lui-même, il pose une question une seule fois par service d'IA avant que tes chats y partent. La question est par exemple **Send your chats to …?** (envoyer tes chats à … ?) avec le nom du service. Touche **Allow** (autoriser) pour accepter. Si tu touches **Not now** (pas maintenant), rien n'y est envoyé. Pour changer ta réponse, ouvre **Connections** (Connexions), touche **⋯** sur le compte, choisis **Edit account** (modifier le compte) et regarde sous **What this phone sends** (ce que ce téléphone envoie). Il n'y a pas de question pour un modèle sur ton téléphone ou sur ton réseau domestique. La même question apparaît quand tu traduis un message pour la première fois avec Google Translate ou DeepL. Cette réponse se change dans **Chat settings** (réglages du chat), sous **Translation** (traduction). Pour les autres services que tu configures toi-même, comme le [miroir Discord](../integrations/discord-mirror.md) ou le webhook d'un outil personnalisé, il n'y a pas de question.

### Changer l'icône de l'application

Ouvre **Settings → Appearance → App style** et choisis-en une sous **App icon** (icône de l'application). L'écran d'accueil l'affiche quelques secondes après que tu as quitté l'application. Le changement ferme l'application, qui redémarre donc à la prochaine ouverture. Voir [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### Passer à une autre application pendant une réponse

Tu peux utiliser une autre application ou verrouiller le téléphone pendant que Marinara écrit une réponse. Il la termine en arrière-plan. Pendant ce temps, Android peut afficher la notification **Finishing your reply**.

Pour recevoir une notification quand la réponse est prête :

1. Ouvre **Settings → General → Notifications**.
2. Sous **System notifications** (notifications du système), active **Generation completions** (générations terminées). Android demande si l'application peut t'envoyer des notifications.
3. Touche **Allow** (autoriser).

La notification indique qui a écrit et affiche "Open Marinara to read it.", une invitation à ouvrir Marinara pour lire le message. Touche-la pour ouvrir l'application. Si tu n'as pas autorisé les notifications, tu peux encore le faire pour Marinara Engine dans les réglages d'Android.

Quand l'application affiche un Marinara qui tourne sur un autre appareil, tu ne reçois cette notification que si la réponse est prête dans les quelques secondes après ton départ de l'application. Pour les réponses plus longues, utilise les [notifications push](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

Ne balaie pas l'application hors de la liste des applications récentes, et ne touche pas **Arrêter** (arrêter) dans la liste des applications actives d'Android. La réponse inachevée serait perdue. Une réponse peut aussi s'interrompre quand l'utilisation de la batterie de l'application est réglée sur **Restricted** (limitée) dans les réglages d'Android.

<a id="update-the-app"></a>

## Mettre à jour l'application

L'application ne cherche pas les nouvelles versions toute seule. Pour voir la version que tu as, ouvre **Settings → Advanced → App version** (Paramètres → Avancé → Version de l'application).

Si tu as installé l'application depuis Google Play, Google Play la met à jour. Si tu as installé le fichier depuis GitHub :

1. Touche à nouveau [Télécharger l'application Android](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). Le lien donne toujours la dernière version.
2. Ouvre le fichier téléchargé et laisse Android l'installer par-dessus l'application que tu as.

Tes chats et tes réglages restent.

> **Avertissement :** ne désinstalle pas l'application pour la mettre à jour. Android supprime tes chats et tes personnages avec l'application.

Si l'application affiche un Marinara qui tourne sur un autre appareil, mets aussi Marinara à jour là-bas. Voir [Mettre à jour Marinara Engine](../UPGRADING.md).

<a id="switch-to-a-pre-release-channel"></a>

## Passer à un canal de préversion

Un canal de publication est la version de Marinara que l'app fait tourner. **Latest Stable** est fournie avec l'app. Les autres canaux, comme **Staging/UAT**, sont des versions encore en test : elles reçoivent les nouveautés en premier et peuvent avoir des bugs.

Les canaux de publication n'existent que dans l'app de GitHub. Une copie installée depuis Google Play reçoit ses versions de Google Play et n'a pas de **Release Channel**.

1. Ouvre **Settings → Advanced → App Version** (paramètres → avancé → serveur et mises à jour) et trouve **Release Channel** (canal de publication).
2. Choisis un canal. La ligne en dessous dit ce qu'est ce canal.
3. Touche **Switch channel** (changer de canal). L'app télécharge le canal et montre où elle en est.
4. Touche **Restart now** (redémarrer maintenant). Marinara redémarre sur le nouveau canal.

Le téléchargement demande une connexion Internet et un peu d'espace libre. L'app vérifie chaque téléchargement avant de l'utiliser. Si un canal s'arrête deux fois au démarrage, l'app revient à **Latest Stable** et dit pourquoi sous **Release Channel**. Si tes données sont déjà dans un format que **Latest Stable** ne peut pas ouvrir, l'app reste sur le canal.

Quand un canal enregistre tes données dans un format de stockage plus récent que le leur, l'app copie d'abord tes données dans une sauvegarde de son stockage privé. La **Latest Stable** de ton app ne peut peut-être pas ouvrir les données au format plus récent. Pour garder une copie que tu peux restaurer n'importe où, [télécharge une sauvegarde](#keep-a-copy-of-your-data) avant de changer.

<a id="update-a-pre-release-channel"></a>

### Mettre à jour un canal de préversion

Quand le canal a une version plus récente, Marinara le demande au démarrage. Touche **Download update** (télécharger la mise à jour), puis **Restart now** une fois qu'elle est prête. Avec **Later** (plus tard), Marinara redemande la fois suivante.

Certaines versions d'un canal demandent une version plus récente de l'app elle-même. **Release Channel** dit alors de mettre l'app à jour d'abord : voir [Mettre à jour l'app](#update-the-app).

<a id="go-back-to-latest-stable"></a>

### Revenir à Latest Stable

Choisis **Latest Stable** sous **Release Channel**, touche **Switch channel**, puis **Restart now**. Si tes données sont dans un format de stockage plus récent que ce que la **Latest Stable** de l'app peut ouvrir, l'app refuse de revenir en arrière. Reste sur le canal jusqu'à ce qu'une mise à jour de l'app apporte une **Latest Stable** qui l'ouvre, ou restaure une sauvegarde d'avant le changement.

<a id="keep-a-copy-of-your-data"></a>

## Garder une copie de tes données

Tes données sont dans le stockage privé de l'application, qu'aucune autre application ne peut lire. Android les supprime quand tu désinstalles l'application ou que tu utilises **Clear storage** (vider l'espace de stockage). Les sauvegardes automatiques sont dans le même stockage : elles sont donc supprimées avec.

1. Ouvre **Settings → Data → Backup & restore** (Paramètres → Données → Sauvegarde et restauration).
2. Touche **Download backup** (télécharger la sauvegarde). L'application enregistre un fichier ZIP dans Téléchargements.
3. Copie le fichier sur un autre appareil.

> **Avertissement :** une sauvegarde contient tes clés API enregistrées et le fichier qui les déverrouille. Ne la partage jamais.

### Passer à un nouveau téléphone

À partir d'Android 12, le transfert d'un téléphone à l'autre intégré à Android transfère aussi tes données, jusqu'à 2 Go. Au-delà, il ne transfère rien et ne te le dit pas. La sauvegarde dans le cloud de Google ne contient jamais tes données. Fais d'abord une sauvegarde, et garde l'ancien téléphone jusqu'à ce que tu voies tes chats sur le nouveau.

L'adresse d'un Marinara sur un autre appareil et tes identifiants de connexion ne sont pas transférés. Connecte-toi à nouveau sur le nouveau téléphone.

<a id="move-your-data-over-from-termux"></a>

## Reprendre tes données depuis Termux

Tu transfères tes données de Termux vers l'application à l'aide d'un fichier de sauvegarde. Les deux applications peuvent être sur le téléphone en même temps : rien n'est donc perdu si tu dois recommencer.

Avant de commencer, [installe l'application](#install-the-app). Libère de la place : l'import a besoin d'environ deux fois la taille du fichier de sauvegarde, en plus du fichier lui-même.

1. Démarre Marinara dans Termux et ouvre `http://127.0.0.1:7860` dans Chrome sur le même téléphone. Si tu as modifié `PORT` ou `HOST`, ou défini un certificat (`SSL_CERT`), ouvre plutôt l'adresse que Termux affiche après `Local browser URL`. Si cette ligne manque, ouvre celle qui suit `Starting Marinara Engine on`.
   Si tu utilises l'APK Termux, touche **Open in browser** (ouvrir dans le navigateur) dans son lanceur, puis **Retry connection** (réessayer la connexion). N'utilise pas la fenêtre de l'APK elle-même, car elle ne peut pas enregistrer la sauvegarde.
2. Attends que Marinara ait terminé ses réponses et ses images. Ouvre ensuite **Settings → Data → Backup & restore** et touche **Download backup**. Chrome enregistre dans Téléchargements un fichier dont le nom est `marinara-backup-` suivi de la date.
3. Ouvre l'application Android et touche **Start Marinara Engine**. Va dans **Paramètres → Données → Sauvegarde et restauration**, touche **Importer un profil (JSON/ZIP)** et choisis le fichier. L'application liste ce qu'elle a trouvé. Touche **Importer** et attends **Import du profil terminé avec des avertissements**. Les avertissements indiquent les éléments importés qui sont désactivés.
4. Saisis à nouveau tes clés API, active ce que tu veux utiliser et réinstalle tes agents.
5. Avant de supprimer Termux, vérifie que tout a été importé, car supprimer Termux supprime aussi ses données. Regarde tes chats et tes images. Ouvre ensuite le fichier de sauvegarde dans une application de gestion de fichiers et lis le `RESTORE.txt` qu'il contient. Si Marinara n'a pas pu lire un fichier ou un dossier, la note se termine par un avertissement qui le nomme, et cette partie n'a pas été importée. Quand rien ne manque, supprime le fichier de sauvegarde de Téléchargements ou déplace-le en lieu sûr. Il contient tous tes chats et tes clés API enregistrées.

Si ça n'a pas marché :

- **L'application dit qu'il manque un fichier de ressource dans le ZIP.** Touche **Annuler** et fais une nouvelle sauvegarde. Si l'application nomme à nouveau le même fichier, Marinara dans Termux n'arrive pas à le lire. Importe quand même. Tout le reste est importé.
- **`Import failed: ENOSPC: no space left on device`.** Le téléphone est plein. Tes données dans l'application sont comme avant. Libère de la place, puis relance l'import.
- **Le fichier JSON est trop volumineux.** Tu as choisi un fichier créé avec **Export profile** (exporter le profil). Utilise plutôt **Download backup**.

### Ce qui est importé

- Les personnages, les personas et les groupes.
- Tous les chats avec leurs messages, leurs swipes et leurs branches, ainsi que leurs résumés et leurs souvenirs.
- Les lorebooks, les presets, les profils de réglages, les scripts regex, les agents et les parties.
- Les galeries, les arrière-plans, les sprites, les avatars, les polices, les emojis, les stickers, les sons et les sources de connaissances.
- Tes réglages, sauf les quelques-uns qui appartiennent à une seule installation, comme les notifications push et l'adresse de ton serveur vocal. Voir [la liste](../data/backup-and-restore.md#enter-your-keys-again).

### Ce qui est importé mais désactivé

Un fichier peut venir de quelqu'un d'autre : chaque import désactive donc les éléments suivants. Vérifie-les, puis active ceux que tu veux.

- Tes comptes dans **Connexions**. Chaque compte reste désactivé jusqu'à ce que tu l'ouvres, le vérifies et l'enregistres, et aucun n'est le compte par défaut.
- Les outils personnalisés qui exécutent un script ou appellent un webhook. Un outil qui exécute un script a aussi besoin de **Run custom script tools** dans **Settings → Advanced → Custom script tools**. Voir [Script](../extending/custom-tools.md#script).
- Les instructions de Professor Mari.
- Les extensions. Tu ne peux pas les activer tant que Marinara tourne sur le téléphone, même si Professor Mari les a écrites pour toi. Marinara traite chaque extension importée comme celle de quelqu'un d'autre.
- Le thème que tu utilisais.

### Ce qui n'est pas importé

- Les clés API, les valeurs des en-têtes propres à un compte, les adresses de webhook et les clés des agents.
- Le lien entre une branche et le chat dont elle vient. Les branches sont là, avec leurs noms.
- Les agents installés. La plupart de leurs données sont importées, et tu les retrouves quand tu installes l'agent. Celles de Slurp ne sont pas importées.
- Les modèles que tu as téléchargés, les anciennes sauvegardes et les logs.

<a id="report-a-problem"></a>

## Signaler un problème

L'application a un formulaire pour les bugs. Tu n'as pas besoin d'un compte GitHub ou Discord pour l'utiliser.

1. Ouvre **Settings** (Paramètres) et touche **Report a problem** (signaler un problème) tout en bas. Sur l'accueil, il se trouve aussi dans les favoris, à côté de **FAQ**.
2. Choisis le type de problème et écris ce qui s'est passé. N'indique pas de mots de passe, de clés ni de données personnelles. Tu ne peux pas envoyer d'images : décris ce qu'elles montrent.
3. Pour **Offensive AI reply** (réponse choquante de l'IA), tu peux aussi coller la réponse. L'application remplit le service d'IA et le modèle du chat ouvert.
4. Touche **Check before sending** (vérifier avant l'envoi). L'application affiche tout ce que contient le signalement. Pour modifier ou retirer quelque chose, touche **Go back** (retour).
5. Touche **Send** (envoyer).

Si ça n'a pas marché, l'application te dit pourquoi et garde ce que tu as écrit. Touche **Try again** (réessayer).

Le signalement est envoyé à l'équipe de Marinara sur Discord et supprimé après 90 jours. Personne ne peut y répondre, car il ne contient pas tes coordonnées. Si tu veux une réponse, écris à marinara_spaghetti@proton.me.

Comme pour tout site web que tu ouvres, la requête montre aussi ton adresse internet. Quand l'application affiche un Marinara qui tourne sur un autre appareil, la requête montre aussi l'adresse de ce Marinara.

## Guides associés

- [Installation de Marinara Engine](../INSTALLATION.md)
- [Mettre à jour Marinara Engine](../UPGRADING.md)
- [Sauvegarder et restaurer Marinara](../data/backup-and-restore.md)
- [Accès à distance : connexion et liste d'autorisation d'IP](../REMOTE_ACCESS.md)
