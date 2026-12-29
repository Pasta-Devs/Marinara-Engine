# Sauvegarder et restaurer Marinara

Fais une copie de tes données Marinara Engine, puis remets-la en place plus tard. Fais-le avant une mise à jour, un changement d'appareil ou [l'effacement de tes données](clearing-data.md).

## Laquelle choisir

| Option | Ce qu'elle crée | À utiliser pour |
| --- | --- | --- |
| **Download backup** (télécharger la sauvegarde) | Un `.zip` avec toutes tes données et tes fichiers. | Une copie complète de tout. |
| **Export profile** (exporter le profil) | Un fichier plus petit avec les données de ton compte (personnages, chats, lorebooks et plus). | Une copie sans secrets, ou des fichiers pour d'autres outils. |

Un `.zip` est un seul fichier qui en contient beaucoup d'autres. Tu peux télécharger, exporter et restaurer dans **Settings → Data → Backup & restore** (Paramètres → Données → Sauvegarde et restauration).

**Avant de commencer :** sur l'ordinateur qui exécute Marinara, ces outils fonctionnent sans configuration supplémentaire. Depuis un téléphone, une tablette ou tout autre appareil, définis le secret d'administration sur le serveur et saisis la même valeur dans **Paramètres → Avancé → Serveur et mises à jour → Accès administrateur**. Le secret d'administration est un mot de passe dans le fichier `.env` du serveur, sous le nom `ADMIN_SECRET`. Voir la section "Privileged APIs (ADMIN_SECRET)" de la [référence de configuration du serveur](../CONFIGURATION.md) et l'[accès à distance](../REMOTE_ACCESS.md).

## Download backup

1. Ouvre **Settings → Data → Backup & restore**.
2. Clique sur **Download backup**. Le bouton affiche **Creating backup…**.
3. Enregistre le fichier quand ton navigateur le demande, ou trouve-le dans ton dossier Téléchargements.

Le `.zip` contient :

- tes données texte enregistrées (personnages, chats, lorebooks, presets, connexions, réglages) ;
- tes fichiers téléversés et générés, comme les avatars, les sprites, les arrière-plans, les images de la galerie, les polices, les emojis et stickers personnalisés, et ton son de notification personnalisé ;
- le fichier `.encryption-key` (clé de chiffrement), quand il existe. L'application pour iPhone et iPad n'en a pas (voir [Garde le fichier de clé de chiffrement](where-data-is-stored.md#keep-the-encryption-key-file)) ;
- une note `RESTORE.txt` sur la restauration manuelle des fichiers (voir [Restaurer à la main](#restore-by-hand)).

Pour les noms des dossiers, voir [Où Marinara enregistre tes données](where-data-is-stored.md).

> **Avertissement :** une sauvegarde contient tes clés API enregistrées et le fichier `.encryption-key` qui les déverrouille. Ne la partage jamais. Garde-la dans un endroit privé.

Sur Android, iPhone et iPad, tu ne peux pas atteindre le dossier de données de l'application. **Download backup** est donc le moyen de sortir une copie de l'appareil.

Si ça n'a pas marché : si tu vois "Backup preparation timed out after one hour.", réessaie. Si un autre appareil ne peut pas télécharger, vérifie **Admin access** (voir plus haut).

<a id="automatic-backups"></a>

## Sauvegardes automatiques

Marinara peut faire une sauvegarde complète selon un calendrier, sur l'ordinateur qui l'exécute.

1. Ouvre **Settings → Data → Backup & restore**.
2. Active **Automatic backups**.
3. Choisis **Daily**, **Weekly** ou **Monthly**.
4. Règle **Automatic backups kept** sur une valeur de 1 à 9999.

Marinara fait la première sauvegarde peu après l'activation. Après chaque exécution, il garde les sauvegardes les plus récentes jusqu'à ton nombre et supprime les plus anciennes. Il ne supprime jamais les sauvegardes que tu as faites avec **Download backup**.

Les sauvegardes automatiques sont dans le dossier `backups/` à l'intérieur du dossier de données. La plus récente s'appelle `marinara-automatic-backup.zip`. Les plus anciennes ont une date et une heure dans leur nom. Elles ont le même format que **Download backup**.

Chaque exécution a besoin d'assez d'espace libre pour une archive complète de plus, parce que la sauvegarde précédente est conservée jusqu'à ce que la nouvelle soit terminée. Si la place manque, Marinara saute l'exécution et affiche la raison à côté du réglage. Il réessaie quand de l'espace se libère.

> **Astuce :** garde une deuxième copie en dehors du dossier de données. Un disque perdu ou une application effacée supprime aussi les sauvegardes automatiques.

<a id="export-a-profile"></a>

## Exporter un profil

1. Ouvre **Settings → Data → Backup & restore**.
2. Clique sur **Export profile**. Une fenêtre avec le même titre s'ouvre.
3. Choisis un format.
4. Ton navigateur télécharge le fichier.

- **Marinara native** garde tes personnages, personas, chats, lorebooks, presets, agents, thèmes, le code des Personal extensions et les médias. Il ne restaure pas les clés API, les liens de webhook, certains réglages de chat ni les réglages propres à une installation (voir [Saisis à nouveau tes clés](#enter-your-keys-again)). Tu peux le restaurer dans Marinara.
- **Compatible JSON** crée un `.zip` de fichiers simples de personnages, de personas et de lorebooks pour d'autres outils. Tu ne peux pas le restaurer dans Marinara.

Un profil natif se télécharge sous le nom `marinara-profile.json`. S'il est trop gros, Marinara propose une archive ZIP à la place. Clique sur **Export ZIP** pour télécharger `marinara-profile.zip`.

Un profil natif garde le code des Personal extensions, mais pas le fait qu'elles soient activées ou approuvées. Chaque extension restaurée arrive désactivée. Vérifie-la à nouveau dans **Settings → Addons**.

Un profil natif conserve les scripts regex, leurs dossiers et le réglage de pause de chaque dossier. Pour partager des scripts individuels en JSON, voir [Scripts regex](../extending/regex-scripts.md#import-and-replace-scripts).

## Restaurer avec Import profile

**Import profile** (importer un profil) charge un profil enregistré ou un `.zip` de **Download backup**.

1. Ouvre **Settings → Data**.
2. Dans **Backup & restore**, clique sur **Import profile (JSON/ZIP)**.
3. Choisis `marinara-profile.json`, `marinara-profile.zip` ou un `.zip` de sauvegarde. Le bouton affiche **Scanning profile...**.
4. Lis la fenêtre **Import profile**. Elle liste ce que Marinara a trouvé. Les éléments déjà présents dans Marinara sont remplacés par les versions du fichier, sauf si tu [ajoutes seulement ce qui manque](#only-add-whats-missing).
5. Clique sur **Import**, ou sur **Cancel** pour arrêter. Le bouton affiche **Importing profile...**. Marinara enregistre d'abord une copie de sécurité de tes données, puis une barre de progression suit. Quand c'est fini, un message indique que le profil a été importé.

Si ça n'a pas marché :

- Sauf si tu ouvres Marinara à `localhost`, `127.0.0.1` ou `[::1]`, l'import de profil a besoin de HTTPS. L'erreur est "Profile import requires HTTPS outside local development." Ouvre Marinara avec une adresse HTTPS.
- Si un `.zip` n'a pas quelques fichiers média, l'import se termine quand même. Un avertissement liste ce qui manque, et Marinara importe le reste.
- S'il n'y a pas assez de place sur le disque pour la copie de sécurité, rien n'est importé. L'erreur commence par "Nothing was imported, because a safety copy could not be saved first." Libère à peu près autant d'espace qu'en prend une sauvegarde complète, puis importe à nouveau.
- Si la copie de sécurité n'a pas pu inclure un fichier que l'import remplacerait, rien n'est importé. L'erreur nomme le fichier. Ferme toute application qui l'a ouvert, puis importe à nouveau.

Si tu importes deux fois le même profil, Marinara met à jour tes éléments et ne les copie pas. Les profils de versions bien plus anciennes peuvent créer des doublons.

<a id="only-add-whats-missing"></a>

### Ajouter seulement ce qui manque

Pour récupérer quelque chose que tu as supprimé sans perdre les modifications faites depuis, active **Garder mes versions actuelles** au-dessus de **Importer un profil (JSON/ZIP)**, puis importe comme ci-dessus. Chaque élément et chaque fichier déjà présent dans Marinara reste tel quel, et seul ce que Marinara n'a pas est ajouté. Cela inclut tout ce que tu as supprimé depuis l'enregistrement du fichier, comme des messages isolés ou des entrées de lorebook, pas seulement l'élément que tu voulais récupérer. La mémoire à long terme compte comme un seul élément. Si Marinara possède déjà une mémoire à long terme, celle du fichier n'est pas ajoutée.

Rien n'est remplacé : Marinara n'enregistre donc aucune copie de sécurité, et **Undo last import** (annuler le dernier import) continue d'annuler l'import qui précède celui-ci.

Les profils de versions bien plus anciennes ne peuvent pas faire cela : ils ajoutent toujours leurs éléments à côté des tiens, et la fenêtre **Import profile** le signale.

### Annuler un import

Avant chaque import qui remplace des éléments, Marinara enregistre une copie complète de tes données dans le dossier `backups/` du dossier de données, sous la forme d'un fichier dont le nom commence par `marinara-before-import-` suivi de la date et de l'heure. Quand l'import se termine, la copie de l'import précédent est supprimée : seule la plus récente est gardée.

1. Ouvre **Settings → Data → Backup & restore**.
2. Clique sur **Undo last import**. La ligne en dessous indique quand la copie de sécurité a été enregistrée.
3. Clique sur **Undo last import** dans la fenêtre pour confirmer.

L'annulation remet en place tes versions des éléments et des fichiers que le dernier import a remplacés. Si tu as modifié l'un de ces éléments après l'import, cette modification est perdue. Le reste ne change pas, y compris les éléments que l'import a ajoutés. Tu peux annuler un import une seule fois, puis la copie de sécurité est supprimée.

L'import désactive certains éléments par sécurité, et l'annulation ne les réactive pas. Réactive ces éléments à la main :

- ton thème actif ;
- les Personal extensions (vérifie-les à nouveau dans **Settings → Addons**) ;
- les outils personnalisés qui lancent un script ou un webhook ;
- les souvenirs de Professor Mari.

Si l'import a vidé la clé API d'une connexion, saisis la clé à nouveau (voir [Saisis à nouveau tes clés](#enter-your-keys-again)). Redéfinis cette connexion comme connexion par défaut ou de secours si elle l'était.

Les branches que l'import a remplacées restent détachées du chat dont elles proviennent. L'import a déjà retiré ce lien, et l'annulation ne peut pas le rétablir.

Les profils de versions bien plus anciennes ajoutent seulement des éléments : Marinara n'enregistre donc aucune copie de sécurité pour eux, et il n'y a rien à annuler.

Si Marinara s'arrête au milieu d'un import ou d'une annulation, par exemple lors d'une coupure de courant, certains de tes éléments peuvent être remplacés et d'autres non. La prochaine fois que tu ouvres Marinara, un message indique "The last profile import or undo did not finish". Clique sur **Open Backup & restore** (ouvrir la sauvegarde et la restauration) dans ce message, puis utilise **Undo last import** comme ci-dessus pour remettre tes versions en place.

La copie de sécurité prend autant de place qu'une sauvegarde complète. Pour libérer cette place sans annuler l'import, clique sur **Delete safety copy** (supprimer la copie de sécurité) dans **Backup & restore**, puis confirme. Tes données restent telles quelles, mais tu ne peux plus annuler cet import. Si une version plus ancienne de Marinara s'est arrêtée au milieu d'un import, **Delete safety copy** peut apparaître tout seul ; la copie ne peut alors pas servir à annuler l'import, mais tu peux quand même la supprimer.

<a id="enter-your-keys-again"></a>

## Saisis à nouveau tes clés

**Import profile** ne ramène jamais les clés API ni les liens de webhook, même depuis un `.zip` de **Download backup**. Une clé API est le code secret que te donne un service. Le fichier de profil et le profil dans une sauvegarde ont ces valeurs vides. Après un import sur un nouvel ordinateur, tu dois donc saisir tes clés à nouveau :

1. Ouvre **Connections** (connexions) dans la barre du haut.
2. Ouvre chaque compte que tu utilises, saisis sa clé API et enregistre. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).
3. Saisis à nouveau le lien de webhook sur chaque outil personnalisé qui en utilise un.

Certains réglages de chat avec des adresses ou des clés (Discord, DeepL, Intiface) reviennent aussi vides. Saisis-les à nouveau dans les **Chat settings** (réglages du chat) de chaque chat.

Certains réglages appartiennent à l'installation où tu les as définis. Un profil les laisse de côté, et un import garde ceux que cette installation a déjà. Définis-les à nouveau sur un nouvel ordinateur :

- les notifications push (voir [Notifications](../settings/settings-overview.md#notifications)) : **Send push notifications** (envoyer des notifications push), le **ntfy server** (serveur ntfy) et le **Topic** (sujet) ;
- le **Permissions mode** (mode de permissions), le **Runtime** (environnement d'exécution) et **Read the handbook before the first write** (lire le manuel avant la première écriture) de Professor Mari ;
- **Allow custom agent imports** (autoriser l'import d'agents personnalisés) et **Allow third-party extension imports** (autoriser les imports d'extensions tierces) ;
- l'adresse et la clé API de ton service de synthèse vocale et de ton serveur de reconnaissance vocale. Les voix et les autres réglages vocaux viennent toujours avec le profil.

L'import ne vide jamais les clés que tu as déjà sur la même installation.

<a id="move-to-a-new-computer"></a>

## Déménager vers un nouvel ordinateur

1. Installe Marinara sur le nouvel ordinateur et démarre-le. Voir [Installation](../INSTALLATION.md).
2. Ouvre **Settings → Data → Backup & restore** et clique sur **Import profile (JSON/ZIP)**.
3. Choisis le `.zip` de **Download backup** ou ton fichier de profil, puis clique sur **Import**.
4. Saisis à nouveau tes clés API, comme décrit plus haut.

Le fichier de clé dans une sauvegarde ne sert que si tu copies tout le dossier de données à la main, comme ci-dessous.

<a id="restore-by-hand"></a>

## Restaurer à la main

Utilise ceci seulement si **Import profile** ne peut pas être utilisé. Le `.zip` contient un dossier, par exemple `marinara-backup-...`, avec une note `RESTORE.txt`.

1. Arrête Marinara.
2. Dézippe la sauvegarde.
3. Copie les dossiers et le fichier `.encryption-key` du dossier dézippé dans ton dossier de données. Voir [Où Marinara enregistre tes données](where-data-is-stored.md).
4. Démarre Marinara.

Garde le fichier `.encryption-key` avec le dossier `storage`, sinon les clés API enregistrées ne peuvent pas être lues. Une sauvegarde de l'application pour iPhone ou iPad ne contient pas ce fichier. Saisis alors à nouveau tes clés API.

La liste **Existing backups** (sauvegardes existantes) dans **Backup & restore** affiche les dossiers de sauvegarde que **Save a backup first** (faire d'abord une sauvegarde) a créés quand tu as [effacé des données](clearing-data.md). Marinara les garde jusqu'à ce que tu les supprimes à cet endroit.

## Guides associés

- [Où Marinara enregistre tes données](where-data-is-stored.md)
- [Effacer ou réinitialiser tes données](clearing-data.md)
- [Mettre à jour Marinara Engine](../UPGRADING.md)
- [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md)
- [Accès à distance : connexion et liste d'autorisation d'IP](../REMOTE_ACCESS.md)
