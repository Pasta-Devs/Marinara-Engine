# Guide d'installation de l'application pour iPhone et iPad

L'application Marinara Engine pour iPhone et iPad fait tourner Marinara directement sur l'appareil. Elle n'a pas besoin d'un ordinateur. Elle peut aussi ouvrir un Marinara qui tourne sur un autre appareil, par exemple ton ordinateur.

L'application est en phase de test et arrivera sur l'App Store une fois qu'Apple l'aura approuvée. Pour les façons d'utiliser Marinara d'ici là, voir [Installation de Marinara Engine](../INSTALLATION.md).

Quand ce guide dit iPhone, cela vaut aussi pour l'iPad. L'application elle-même dit "phone" (téléphone) sur les deux.

## Avant de commencer

- Pour installer l'application, il te faut iOS 16 ou iPadOS 16, ou une version plus récente.
- Pour faire tourner Marinara sur l'iPhone lui-même, il te faut iOS 17.4 ou iPadOS 17.4, ou une version plus récente.

Avec une version plus ancienne, l'application peut quand même ouvrir un Marinara qui tourne sur un autre appareil.

## Ouvrir l'application pour la première fois

1. Ouvre **Marinara Engine**.
2. Sous **Are you 18 or older?** (as-tu 18 ans ou plus ?), touche **Yes** (oui). Si tu touches **No** (non), l'application ne va pas plus loin. Elle repose la question la prochaine fois que tu l'ouvres.
3. Lis les points principaux des conditions d'utilisation et touche **Accept** (accepter).

L'application demande ton âge une seule fois. Si les conditions changent plus tard, elle peut te les montrer encore une fois.

Dans certains pays ou régions, c'est iOS qui te demande de partager ta tranche d'âge avec l'application. L'application retient seulement que tu es majeur, pas la tranche. Si tu ne la partages pas, l'application pose sa propre question.

## Démarrer Marinara sur ton iPhone

1. Touche **Start Marinara Engine** (démarrer Marinara Engine).
2. Attends que l'écran d'accueil de Marinara s'ouvre.
3. Ajoute un compte pour un service d'IA. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

La prochaine fois que tu ouvriras l'application, elle démarrera Marinara toute seule.

Tes chats et tes personnages sont enregistrés sur l'iPhone. Seule l'application peut ouvrir ce Marinara. Safari, une autre application ou un autre appareil ne le peuvent pas.

Si ça n'a pas marché :

- **Il n'y a pas de bouton Start Marinara Engine.** Ton iOS est trop ancien. Mets-le à jour dans les réglages de l'iPhone, sous **General → Software Update** (Général → Mise à jour logicielle), puis rouvre Marinara Engine.
- **This is taking longer than usual.** Le démarrage prend plus de temps que d'habitude. Attends encore, ou touche **Try again** (réessayer).

Pour les autres messages, voir [Problèmes de l'application pour iPhone et iPad](../TROUBLESHOOTING.md#iphone-and-ipad-app-problems).

<a id="connect-to-marinara-on-another-device"></a>

## Se connecter à Marinara sur un autre appareil

Avant de commencer, vérifie que l'autre appareil laisse entrer ton iPhone et qu'une connexion (un nom d'utilisateur et un mot de passe) y est définie. Voir [Accès à distance](../REMOTE_ACCESS.md#option-1-login-recommended). Les deux appareils doivent être sur le même réseau, sauf si tu utilises [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. Sur l'écran de démarrage, touche **Click here to connect to it** (clique ici pour t'y connecter). Le cadre **Connect to your Engine** (se connecter à ton Engine) s'ouvre.
2. Saisis l'adresse de l'autre appareil, par exemple `192.168.1.50:7860`.
   Ou touche **Scan** (scanner) et pointe l'iPhone vers le QR code affiché dans **Settings → Advanced → Access** (Paramètres → Avancé → Accès) sur l'autre appareil. L'application se connecte alors toute seule.
3. Touche **Connect** (se connecter).
4. La première fois, iOS demande si l'application peut accéder aux appareils de ton réseau local. Accepte.
5. Saisis ton nom d'utilisateur et ton mot de passe quand l'application te les demande.

Une adresse en `http://` doit être une adresse IP, un nom sans point ou un nom qui se termine par `.local`. Toute autre adresse a besoin de `https://`.

Un [proxy de connexion](../REMOTE_ACCESS.md#login-proxies-forward-auth) placé devant Marinara peut afficher sa propre page de connexion dans l'application, mais la page de connexion de Google ne s'y ouvre pas.

Si ça n'a pas marché :

- **This phone does not let the app reach your network.** L'iPhone empêche l'application d'atteindre ton réseau. Dans les réglages de l'iPhone, ouvre **Privacy & Security → Local Network** (Confidentialité et sécurité → Réseau local) et active Marinara Engine. Touche ensuite **Try again** (réessayer) dans l'application. Marinara a besoin de la même autorisation sur l'iPhone lui-même pour utiliser un modèle sur ton réseau domestique.
- **This phone keeps the app off the camera.** L'application n'a pas accès à l'appareil photo. Touche **Open the app's settings** (ouvrir les réglages de l'application) et active l'appareil photo, ou saisis l'adresse. L'application ne demande l'accès à l'appareil photo que quand tu touches **Scan**.

<a id="switch-between-your-iphone-and-another-device"></a>

### Passer de ton iPhone à un autre appareil

L'application ouvre le dernier Marinara que tu as utilisé. Pour en changer, va dans **Settings → Advanced → Engine in this app** (Paramètres → Avancé → Engine dans cette application). Touche **Connect to another device** (se connecter à un autre appareil) quand Marinara tourne sur ton iPhone, ou **Switch Engine** (changer d'Engine) quand il tourne sur un autre appareil. Tu peux aussi appuyer longuement sur l'icône de l'application et toucher **Change server** (changer de serveur).

Les chats de ton iPhone y restent pendant que tu utilises un autre appareil. Les deux ne partagent pas leurs chats.

## Ce qui change sur un iPhone

Certaines choses ne fonctionnent pas quand Marinara tourne sur l'iPhone lui-même.

| Pas sur un iPhone | Ce que tu peux faire |
| --- | --- |
| Le modèle intégré, la reconnaissance vocale locale et les voix intégrées | Utilise un compte auprès d'un service. |
| Les abonnements Claude, ChatGPT et Grok | Utilise une clé API. Les abonnements ont besoin d'un programme sur un ordinateur. |
| Les agents sans version pour téléphone, comme Calls, Noodle et Slurp | Regarde dans **Agent organizer** (organisateur d'agents). Il affiche **No phone version yet** pour ces agents. |
| Télécharger des cartes de personnage et des lorebooks dans Marinara | Télécharge le fichier dans Safari, puis [importe-le](../characters/import-export.md#importing-a-character). |
| Créer des sprites, supprimer des arrière-plans et retoucher des images | Fais-le sur un ordinateur. |
| Importer un dossier SillyTavern entier | Importe les personnages, les chats, les presets et les lorebooks un par un. |
| Le travail de Professor Mari sur les fichiers du programme | Il n'y a pas de solution de remplacement. Elle crée et modifie toujours des personnages, des personas, des lorebooks et des presets. |
| Les extensions d'autres personnes | Utilise un Marinara sur un ordinateur. Celles que Professor Mari écrit pour toi sur l'iPhone fonctionnent. |
| Le multijoueur, la recherche de GIF, les fenêtres séparées et le fichier `.env` des réglages du serveur | Utilise un Marinara sur un ordinateur. |

Les outils personnalisés qui exécutent un script fonctionnent sur l'iPhone, mais ils sont désactivés au départ. Active **Run custom script tools** (exécuter les outils de script personnalisés) dans **Settings → Advanced → Custom script tools** (Paramètres → Avancé → Outils de script personnalisés).

Quand l'application affiche un Marinara qui tourne sur un autre appareil, c'est cet appareil qui fait le travail. Seules les fenêtres séparées manquent alors.

Quand Marinara tourne sur l'iPhone lui-même, tu peux désactiver deux téléchargements en arrière-plan dans **Settings → Advanced → Background requests** (Paramètres → Avancé → Requêtes en arrière-plan). **Marinara notices** (avis de Marinara) est le téléchargement, toutes les heures, des [avertissements des mainteneurs](../CONFIGURATION.md#marinara-notices), par exemple sur un problème de sécurité. **Background model list refresh** (actualisation des listes de modèles en arrière-plan) est le téléchargement quotidien des [listes de modèles de tes services en ligne](../CONFIGURATION.md#background-model-list-refresh). Après avoir activé ou désactivé le second, ferme l'application et rouvre-la.

Quand Marinara tourne sur l'iPhone lui-même, il pose une question une seule fois par service d'IA avant que tes chats y partent. La question est par exemple **Send your chats to …?** (envoyer tes chats à … ?) avec le nom du service. Touche **Allow** (autoriser) pour accepter. Si tu touches **Not now** (pas maintenant), rien n'y est envoyé. Pour changer ta réponse, ouvre **Connections** (Connexions), touche **⋯** sur le compte, choisis **Edit account** (modifier le compte) et regarde sous **What this phone sends** (ce que ce téléphone envoie). Il n'y a pas de question pour un modèle sur ton réseau domestique. La même question apparaît quand tu traduis un message pour la première fois avec Google Translate ou DeepL. Cette réponse se change dans **Chat settings** (réglages du chat), sous **Translation** (traduction). Pour les autres services que tu configures toi-même, comme le [miroir Discord](../integrations/discord-mirror.md) ou le webhook d'un outil personnalisé, il n'y a pas de question.

### Écouter de la musique avec YouTube

Quand Marinara tourne sur l'iPhone lui-même, YouTube ne joue que tant que tu vois son lecteur. Le lecteur s'ouvre sous la barre du haut avec la première chanson. Il se met en pause quand quelque chose le couvre, quand tu quittes l'application ou quand tu touches **Pause and hide video** (mettre en pause et masquer la vidéo), et reprend quand tu le revois. Utilise les boutons de volume de l'iPhone, car le lecteur n'a pas de réglage du volume.

Les cookies de YouTube ne sont pas enregistrés sur l'iPhone. Ils disparaissent quand tu arrêtes la musique, choisis une autre source de musique ou fermes l'application. YouTube a besoin d'une clé API gratuite. Voir [Configurer YouTube](../media/music.md#set-up-youtube).

### Changer l'icône de l'application

Ce réglage nécessite iOS 16.4 ou iPadOS 16.4, ou une version plus récente. Ouvre **Settings → Appearance → App style** et choisis-en une sous **App icon** (icône de l'application). L'écran d'accueil l'affiche aussitôt, et iOS te signale le changement par un message. Voir [App icon](../appearance/appearance-settings.md#app-icon).

<a id="leave-the-app-during-a-reply"></a>

### Passer à une autre application pendant une réponse

Tu peux utiliser une autre application ou verrouiller l'iPhone pendant que Marinara écrit une réponse. Le temps dont il dispose pour continuer dépend d'iOS :

- **iOS 26 et versions plus récentes :** Marinara continue aussi longtemps qu'iOS le permet. Pendant ce temps, iOS affiche une activité en direct intitulée "Finishing what you started" (fin de ce que tu as commencé), et tu peux l'arrêter à cet endroit. Si **Background App Refresh** (Actualisation en arrière-plan) est désactivé dans les réglages de l'iPhone, tu as environ une demi-minute.
- **Versions plus anciennes :** environ une demi-minute.

Si iOS ou toi l'arrêtez, la réponse s'arrête aussi. Ce qui était déjà enregistré reste. À ton retour, la suite peut encore arriver, ou Marinara indique que la réponse s'est interrompue et propose **Retry** (réessayer).

Pour recevoir une notification quand la réponse est prête :

1. Ouvre **Settings → General → Notifications**.
2. Sous **System notifications** (notifications du système), active **Generation completions** (générations terminées) dans la colonne **This app** (cette application). iOS demande si l'application peut t'envoyer des notifications.
3. Touche **Allow** (autoriser).

La notification indique qui a écrit et affiche "Open Marinara to read it.", une invitation à ouvrir Marinara pour lire le message. Touche-la pour ouvrir l'application. Si tu n'as pas autorisé les notifications, tu peux encore le faire pour Marinara Engine dans les réglages de l'iPhone, sous **Notifications**.

Quand l'application affiche un Marinara qui tourne sur un autre appareil, cet appareil termine la réponse quoi que fasse l'iPhone. Tu ne reçois cette notification que si la réponse est prête dans les quelques secondes après ton départ de l'application. Pour les réponses plus longues, utilise les [notifications push](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

<a id="update-the-app"></a>

## Mettre à jour l'application

L'application ne cherche pas les nouvelles versions toute seule. Une fois qu'elle sera sur l'App Store, les mises à jour viendront de là. Pour voir la version que tu as, ouvre **Settings → Advanced → App version** (Paramètres → Avancé → Version de l'application).

> **Avertissement :** ne désinstalle pas l'application pour la mettre à jour. iOS supprime tes chats et tes personnages avec l'application.

Si l'application affiche un Marinara qui tourne sur un autre appareil, mets aussi Marinara à jour là-bas. Voir [Mettre à jour Marinara Engine](../UPGRADING.md).

<a id="try-a-pre-release-version"></a>

## Essayer une préversion

Un canal de publication est la version de Marinara que l'app fait tourner. L'app de l'App Store, une fois approuvée par Apple, suit **Latest Stable**. Sur iPhone, les autres canaux arrivent sous forme de builds TestFlight, car une app de l'App Store ne peut pas télécharger une nouvelle version d'elle-même. TestFlight est l'app d'Apple pour tester des apps avant leur arrivée sur l'App Store.

| Canal | Ce que c'est | Rejoindre |
| --- | --- | --- |
| **Staging/UAT** | La prochaine version, pendant ses tests | [Staging/UAT sur TestFlight](https://testflight.apple.com/join/j5NWcw7e) |
| **ui/kolacheee** | Une version avec une autre mise en page et un autre design. Elle reçoit chaque jour les changements de **Staging/UAT**, plus ses propres changements. | [ui/kolacheee sur TestFlight](https://testflight.apple.com/join/dQFpkG5g) |

1. Installe **TestFlight** depuis l'App Store.
2. Ouvre sur ton iPhone le lien du canal voulu et touche **Accept** (accepter).
3. Touche **Install** (installer) dans TestFlight. Le build TestFlight remplace l'app que tu as, et tes données restent.

Rejoins un seul canal. Avec deux, TestFlight installe le build le plus récent. Pour voir quel canal tu utilises, ouvre **Settings → Advanced → App Version** (paramètres → avancé → serveur et mises à jour) et trouve **Release Channel** (canal de publication). Pour revenir à **Latest Stable**, installe Marinara Engine depuis l'App Store quand il y sera.

> **Avertissement :** Un canal peut enregistrer tes données dans un format de stockage plus récent, que la version de l'App Store ne peut pas ouvrir. [Garde une copie de tes données](#keep-a-copy-of-your-data) avant de rejoindre un canal.

<a id="keep-a-copy-of-your-data"></a>

## Garder une copie de tes données

Tes données sont dans le stockage propre à l'application. L'application Fichiers ne le montre pas, et iOS le supprime quand tu supprimes l'application. Les sauvegardes automatiques sont dans le même stockage : elles sont donc supprimées avec.

La sauvegarde de l'iPhone lui-même, dans iCloud ou sur un ordinateur, contient tes données. Pour garder une copie que tu peux ouvrir et déplacer toi-même :

1. Ouvre **Settings → Data → Backup & restore** (Paramètres → Données → Sauvegarde et restauration).
2. Touche **Download backup** (télécharger la sauvegarde). Quand le fichier ZIP est prêt, iOS demande où l'enregistrer.
3. Choisis un dossier dans Fichiers, par exemple dans iCloud Drive, et enregistre le fichier. Si tu annules, rien n'est enregistré.

> **Avertissement :** une sauvegarde contient tous tes chats et tous tes personnages. Ne la partage jamais.

La sauvegarde contient aussi tes clés API, mais chiffrées et sans la clé qui les déverrouille. Après un import, saisis à nouveau tes clés API.

### Passer à un nouvel iPhone

Le transfert d'un iPhone à l'autre et une sauvegarde de l'iPhone entier transfèrent aussi tes données. Fais d'abord une sauvegarde avec **Download backup**, et garde l'ancien iPhone jusqu'à ce que tu voies tes chats sur le nouveau. Sur le nouvel iPhone, tu auras peut-être à t'occuper de deux choses :

- **Les clés API.** Elles suivent avec le transfert d'un iPhone à l'autre et avec une sauvegarde chiffrée sur un ordinateur. Une sauvegarde iCloud ne les remet que sur l'iPhone où elle a été faite. Sur un autre, Marinara affiche **Some API keys are needed again** (certaines clés API sont à nouveau nécessaires) avec les noms des comptes.
- **Les agents.** **Agent organizer** (organisateur d'agents) affiche "Not downloaded on this device. Get it again to use it." (pas téléchargé sur cet appareil, à télécharger à nouveau pour l'utiliser). Télécharge-les à nouveau. Leurs données sont toujours là.

<a id="move-your-data-over-from-another-marinara"></a>

## Reprendre tes données depuis un autre Marinara

Tu transfères tes données vers l'application à l'aide d'un fichier de sauvegarde. L'autre Marinara garde ses données : rien n'est donc perdu si tu dois recommencer.

Si tu veux continuer à utiliser le Marinara de ton ordinateur ou de ton serveur domestique, tu n'as rien à transférer. [Connecte l'application à ce Marinara](#connect-to-marinara-on-another-device) et tu vois les mêmes chats sur les deux. Cela vaut aussi si tu utilisais jusqu'ici Marinara dans Safari ou depuis une icône de l'écran d'accueil : tes chats sont sur l'appareil qui fait tourner Marinara.

Avant de commencer, libère de la place sur l'iPhone. L'import a besoin de plus de place que le fichier de sauvegarde lui-même.

1. Sur l'appareil qui fait tourner Marinara, attends qu'il ait terminé ses réponses et ses images. Ouvre ensuite **Settings → Data → Backup & restore** et clique sur **Download backup**. Tu obtiens un fichier dont le nom est `marinara-backup-` suivi de la date. Sur tout autre appareil, Marinara demande d'abord le secret admin. Voir [Sauvegarder et restaurer Marinara](../data/backup-and-restore.md).
2. Mets le fichier à un endroit que l'application Fichiers de ton iPhone affiche, par exemple dans iCloud Drive.
3. Ouvre l'application et touche **Start Marinara Engine**. Va dans **Settings → Data → Backup & restore**, touche **Import profile (JSON/ZIP)** (importer un profil) et choisis le fichier. L'application liste ce qu'elle a trouvé. Touche **Import** (importer) et attends **Profile import complete with warnings** (import du profil terminé avec des avertissements). Les avertissements indiquent les éléments importés qui sont désactivés.
4. Saisis à nouveau tes clés API, active ce que tu veux utiliser et réinstalle tes agents.
5. Avant de supprimer l'autre Marinara, vérifie que tout a été importé. Regarde tes chats et tes images. Ouvre ensuite le fichier de sauvegarde sur l'ordinateur et lis le `RESTORE.txt` qu'il contient. Si Marinara n'a pas pu lire un fichier ou un dossier, la note se termine par un avertissement qui le nomme, et cette partie n'a pas été importée. Quand rien ne manque, supprime le fichier de sauvegarde ou déplace-le en lieu sûr. Il peut contenir tes clés API enregistrées et le fichier qui les déverrouille.

Si ça n'a pas marché :

- **L'application dit qu'il manque un fichier de ressource dans le ZIP.** Touche **Cancel** (annuler) et fais une nouvelle sauvegarde. Si l'application nomme à nouveau le même fichier, l'autre Marinara n'arrive pas à le lire. Importe quand même. Tout le reste est importé.
- **`Import failed: ENOSPC: no space left on device`.** L'iPhone est plein. Libère de la place, puis relance l'import.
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
- Les extensions. Tu ne peux pas les activer tant que Marinara tourne sur l'iPhone, même si Professor Mari les a écrites pour toi. Marinara traite chaque extension importée comme celle de quelqu'un d'autre.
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
4. Sous **Phone system** (système du téléphone), l'application indique iOS sans sa version. Ajoute la version si tu la connais.
5. Touche **Check before sending** (vérifier avant l'envoi). L'application affiche tout ce que contient le signalement. Pour modifier ou retirer quelque chose, touche **Go back** (retour).
6. Touche **Send** (envoyer).

Si ça n'a pas marché, l'application te dit pourquoi et garde ce que tu as écrit. Touche **Try again** (réessayer).

Le signalement est envoyé à l'équipe de Marinara sur Discord et supprimé après 90 jours. Personne ne peut y répondre, car il ne contient pas tes coordonnées. Si tu veux une réponse, écris à marinara_spaghetti@proton.me.

Comme pour tout site web que tu ouvres, la requête montre aussi ton adresse internet. Quand l'application affiche un Marinara qui tourne sur un autre appareil, la requête montre aussi l'adresse de ce Marinara.

## Guides associés

- [Installation de Marinara Engine](../INSTALLATION.md)
- [Mettre à jour Marinara Engine](../UPGRADING.md)
- [Sauvegarder et restaurer Marinara](../data/backup-and-restore.md)
- [Accès à distance : connexion et liste d'autorisation d'IP](../REMOTE_ACCESS.md)
