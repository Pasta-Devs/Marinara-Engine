# Où Marinara enregistre tes données

Trouve le dossier où Marinara Engine garde tes données, et sache quelles parties conserver quand tu les déplaces ou les copies.

Marinara s'exécute sur ton propre ordinateur et y enregistre tes personnages, tes chats et tes réglages. Quand tu génères une réponse, Marinara envoie quand même le contenu de ton chat au service d'IA que tu as connecté.

<a id="find-the-data-folder"></a>

## Trouve le dossier de données

Tout ce que tu crées vit dans un seul dossier sur l'ordinateur qui exécute le serveur. C'est le dossier de données. Son réglage est `DATA_DIR`, une valeur que tu donnes au serveur avant son démarrage (une variable d'environnement). Il n'est pas dans **Settings** (Paramètres).

- Dans l'application de bureau, c'est `%APPDATA%\Marinara Engine\data` sous Windows, `~/Library/Application Support/Marinara Engine/data` sous macOS et `~/.config/Marinara Engine/data` sous Linux, sauf si tu l'as déplacé.
- Dans l'application Android, il est dans le stockage privé de l'application, que tu ne peux pas ouvrir. Voir [Copier tes données depuis Android](#copy-your-data-from-android).
- Dans l'application pour iPhone et iPad, il est dans le stockage propre à l'application. L'application Fichiers ne le montre pas. La sauvegarde de l'appareil lui-même, dans iCloud ou sur un ordinateur, le contient. Voir [Garder une copie de tes données](../installation/iphone-app.md#keep-a-copy-of-your-data).
- Dans les autres installations, c'est par défaut un dossier nommé `data` à côté des fichiers du serveur. Si `DATA_DIR` est défini, c'est le dossier que `DATA_DIR` indique.
- Dans le conteneur Docker officiel, c'est `/app/data`.
- Pour voir le chemin exact, regarde la fenêtre où tu as démarré Marinara (le terminal ou la console). Au démarrage, elle affiche une ligne qui commence par `[storage] DATA_DIR=` suivie du chemin. Si tu ne trouves pas cette fenêtre, cherche un dossier nommé `data` dans le dossier Marinara.

Pour déplacer le dossier dans l'application de bureau, voir [Déplacer le dossier de données](../installation/desktop-app.md#move-the-data-folder). Dans les autres installations, définis `DATA_DIR` et redémarre Marinara. Voir la [référence de configuration du serveur](../CONFIGURATION.md).

L'application de bureau garde aussi dans son dossier de données deux choses que les autres installations rangent ailleurs : le fichier `.env` des réglages du serveur, et le log dans le dossier `logs`.

## Ce que contient le dossier

Tes données texte sont dans le dossier `storage` : personnages, chats, messages, lorebooks, presets et connexions. Marinara les enregistre dans autant de petits fichiers que nécessaire. Après une mise à jour depuis l'ancienne organisation, tu peux avoir d'anciennes copies dans `storage/tables/` avec des noms qui finissent par `.pre-shard`. Marinara ne les supprime jamais. Tu peux les supprimer toi-même pour libérer de la place, quand tout fonctionne.

Tes images, ton audio et tes autres fichiers sont dans leurs propres dossiers, à côté de `storage`. Les noms des dossiers sont :

| Dossier | Ce qu'il contient |
| --- | --- |
| `avatars` | Avatars de personnages et de personas |
| `sprites` | Sprites de personnages |
| `avatar-models` | Fichiers des agents **2D Avatars** et **3D Avatars**, comme des images PNGTuber et des modèles 3D |
| `backgrounds` | Arrière-plans de chat que tu as téléversés |
| `gallery` | Images de la galerie |
| `fonts` | Polices personnalisées que tu as ajoutées |
| `knowledge-sources` | Fichiers que tu as téléversés pour les agents de connaissances |
| `game-assets` | Ressources du Game mode |
| `game-scene-videos` | Vidéos de scène du Game mode |
| `package-data` | Fichiers des agents installés, un dossier par agent, comme les clips et sons d'appel et la mémoire à long terme |
| `custom-emojis` | Images d'emojis personnalisés |
| `custom-stickers` | Images de stickers personnalisés |
| `notification-sounds` | Ton son de notification personnalisé |
| `conversation-call-character-videos`, `long-term-memory` | Clips d'appel et mémoire à long terme des anciennes versions de ces agents |
| `lorebooks/images`, `prompts/images`, `agents/images`, `connections/images` | Images attachées aux lorebooks, presets, agents et comptes |

Le dossier de données contient aussi `backups/` (tes [sauvegardes automatiques](backup-and-restore.md#automatic-backups)), le fichier de clé de chiffrement et `capability-packages/`, qui contient les agents que tu as installés depuis **Agent organizer** (voir [Dépôts d'agents et extensions externes](../agents/agent-repositories.md#how-installed-agent-packages-are-kept)). L'identification et les navigateurs connectés se trouvent dans `.remote-login.json` et `.remote-sessions.json`, et l'empreinte du secret d'administration dans `.admin-secret.json`. **Télécharger la sauvegarde** inclut chaque dossier du tableau, le dossier `storage` et le fichier de clé. Les développeurs peuvent lire le [stockage par fichiers](../development/file-storage.md).

<a id="keep-the-encryption-key-file"></a>

## Garde le fichier de clé de chiffrement

Marinara chiffre tes clés API enregistrées. La clé pour cela est le fichier `.encryption-key` dans le dossier de données.

Si tu copies tes données vers un nouvel ordinateur sans ce fichier, Marinara ne peut pas lire tes clés API enregistrées. Tu dois les saisir à nouveau. Copie-le avec le reste du dossier de données.

Certaines installations donnent la clé par la variable d'environnement `ENCRYPTION_KEY`. Dans ce cas, il n'y a pas de fichier à copier. Garde cette valeur en lieu sûr, à part. Voir la [référence de configuration du serveur](../CONFIGURATION.md).

Dans l'application pour iPhone et iPad, la clé se trouve dans le trousseau de l'appareil, là où iOS garde les mots de passe. Il n'y a pas de fichier de clé. Si tu transfères tes données vers un autre iPhone et que la clé ne suit pas, une bannière nomme les comptes qui ont de nouveau besoin de leur clé API. Saisis chaque clé dans **Connections** (Connexions).

<a id="copy-your-data-from-android"></a>

## Copier tes données depuis Android

Sur Android, le dossier de données est dans le stockage de l'application, auquel tu ne peux pas accéder sans accès root. Tu ne peux donc pas le copier. C'est vrai pour l'application Android comme pour Termux. Utilise **Settings → Data → Backup & restore → Download backup** (Paramètres → Données → Sauvegarde et restauration → Télécharger la sauvegarde). Le `.zip` inclut le fichier `.encryption-key` quand il existe. Voir [Sauvegarder et restaurer Marinara](backup-and-restore.md).

Les sauvegardes automatiques sont enregistrées dans le même stockage de l'application. Si tu désinstalles ou réinitialises l'application, tu peux les perdre avec les données actives. Garde donc une copie ailleurs.

Pour faire passer tes données de Termux dans l'application Android, voir [Reprendre tes données depuis Termux](../installation/android-app.md#move-your-data-over-from-termux).

## Guides associés

- [Sauvegarder et restaurer Marinara](backup-and-restore.md)
- [Effacer ou réinitialiser tes données](clearing-data.md)
- [Référence de configuration du serveur](../CONFIGURATION.md)
- [Stockage par fichiers](../development/file-storage.md)
