# Vue d'ensemble des paramètres

Trouve quelle partie de **Settings** (Paramètres) contient un contrôle, configure l'onglet **General** (Général) et apprends comment tes réglages se synchronisent entre tes appareils.

## Le panneau Settings et ses six onglets

Ouvre **Settings** avec l'icône d'engrenage de la barre du haut. Le champ **Search all settings** (rechercher dans tous les paramètres) en haut du panneau trouve un réglage par son nom. Saisis un mot comme `delete`, `streaming` ou `quotes`, puis choisis un résultat pour ouvrir la rubrique correspondante. La recherche reconnaît les noms dans la langue de ton interface et en anglais.

Le panneau a six onglets. Choisis une rubrique dans un onglet ou sélectionne **All settings** (tous les paramètres) pour parcourir toutes les sections.

### Je veux…

| Je veux… | Où aller |
| --- | --- |
| Changer la langue | **Settings → General → App behavior → Language** |
| Agrandir le texte | **Settings → Appearance → Text & scale** |
| Changer le thème ou les couleurs | **Settings → Appearance → App style** |
| Définir un son de notification | **Settings → General → Notifications** |
| Ajouter des réponses rapides | **Settings → General → Input & editing** |
| Faire une sauvegarde | **Settings → Data → Backup & restore** |
| Supprimer mes données | **Settings → Advanced → Danger zone** |
| Mettre Marinara à jour | **Settings → Advanced → Server & updates** |

### Ce que contient chaque onglet

- L'onglet **General** regroupe **App behavior**, **Search and Professor Mari**, **Notifications**, **Responses** et **Input & editing**.
- L'onglet **Appearance** (Apparence) regroupe neuf rubriques sur le style de l'application, les thèmes, le texte, chaque mode de chat et les arrière-plans. Voir [Réglages d'apparence](../appearance/appearance-settings.md).
- L'onglet **Images & video** (Images et vidéo) regroupe **Overall generations**, **Style profiles**, **Canvases**, **Video generation** et **Prompt overrides**. Tu peux utiliser ces réglages sans installer Illustrator.
- L'onglet **Addons** (Modules complémentaires) contient **Revision history** (Historique des révisions) et **Personal extensions**. Tu y trouves aussi **External extensions** après les avoir déverrouillées. Voir [Extensions personnelles](../extending/personal-extensions.md).
- L'onglet **Data** (Données) regroupe **Backup & restore**, **Game assets**, **SillyTavern import** et **Storage optimization**. Voir [Sauvegarder et restaurer Marinara](../data/backup-and-restore.md).
- **Avancé** : accès, multijoueur, interrupteurs de fonctionnalités, mises à jour, diagnostics, délais d'attente, paramètres, outils de message et suppression des données. Voir [L'onglet Advanced](#the-advanced-tab).

### Faire flotter un panneau à côté de ton travail (ordinateur)

<a id="float-an-editor-over-the-chat-computer"></a>

Sur un ordinateur, clique sur **Float Settings** (faire flotter Settings) dans l'en-tête de Settings (le bouton image dans l'image) pour ouvrir Settings dans une fenêtre que tu peux déplacer, redimensionner ou ancrer au bord de l'écran. Les autres panneaux et les éditeurs flottent de la même façon : voir [Faire flotter un panneau à côté de ton travail](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer) et [Faire flotter un éditeur au-dessus du chat](../chats/windows-and-layouts.md#float-an-editor-over-the-chat-computer).

## L'onglet General

Chaque section de l'onglet **General** est dans **Settings → General**.

| Section | Ce qu'elle contrôle |
| --- | --- |
| **App behavior** | La langue, le bouton **Help** du chat, les succès et le **Music player**. Voir [App behavior](#app-behavior). |
| **Notifications** | Les sons de notification, les notifications du navigateur et d'Android, et les notifications push via ntfy. Voir [Notifications](#notifications). |
| **Responses** | Le streaming, la coupe des phrases et **Messages per page**. Voir [Envoyer des messages et le streaming](../chats/sending-and-streaming.md). |
| **Input & editing** | **Send on Enter**, **Quick replies**, les raccourcis de swipe et d'édition. Voir [Saisie et édition](#input-and-editing). |
| **Search and Professor Mari** | Réglages de la recherche, des réponses rapides et de Mari, également accessibles depuis Search et Mari. |

### App behavior

| Réglage | Ce qu'il fait |
| --- | --- |
| **Language** | Définit la langue de l'interface. Il ne change ni les prompts du modèle ni le contenu des chats. Le texte pas encore traduit s'affiche en anglais. L'arabe s'affiche de droite à gauche. Une nouvelle installation demande d'abord la langue. Par défaut : anglais. |
| **Documentation language** | Définit la langue des guides intégrés. Voir plus bas. Par défaut : anglais. |
| **Chat Help button** | Affiche le bouton **Help** dans les chats Conversation, Roleplay et Game. Par défaut : activé. |
| **Show Android status bar** | Garde l'heure, la batterie et les icônes de notification visibles au-dessus de Marinara. Fonctionne seulement dans l'application Android. Par défaut : désactivé. |
| **Achievements** | Suit les succès, affiche les avis de déblocage, le marque-page Home et le widget. Voir [Succès](../home/achievements.md). Par défaut : activé. |
| **Music player** | Affiche le lecteur de musique compact. Il a besoin de l'agent **Music DJ** ou **Procedural Music** de **Agents → Agent organizer**, et reste grisé tant que tu n'as installé ni l'un ni l'autre. Voir [Musique](../media/music.md). Par défaut : activé. |

Ouvre **General → Search and Professor Mari** pour modifier ces réglages sur place. Les boutons de réglage dans Search et Mari ouvrent les mêmes options dans leurs fenêtres respectives. Voir [Professor Mari](../home/professor-mari.md).

Les langues de l'interface sont l'arabe, le chinois simplifié, l'anglais, le français, l'allemand, l'hindi, le japonais, le coréen, le polonais, le portugais brésilien, le russe et l'espagnol. Pour améliorer une traduction ou ajouter une langue, voir [Localisation de l'interface](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/localization.md) sur GitHub.

Pour **Documentation language**, l'anglais est intégré. Choisis une autre langue et clique sur **Download & replace** (télécharger et remplacer). Marinara télécharge ce pack de langue une fois et supprime le précédent, donc il garde une seule langue téléchargée. Les guides pas encore traduits s'ouvrent en anglais avec un petit badge `EN`. La recherche dans la documentation fonctionne dans la langue active. Ton choix survit aux mises à jour, et le pack se rafraîchit après une mise à jour quand ses traductions ont changé. Si les guides téléchargés disparaissent ou sont endommagés, un bouton **Fix documentation** apparaît. Il retélécharge le pack, ou remet les guides en anglais quand la source de téléchargement est injoignable.

### Notifications

Marinara joue une tonalité intégrée pour les notifications. Pour utiliser ton propre son :

1. Ouvre **Settings → General → Notifications**.
2. Dans **Reply sound** (son de réponse), téléverse un fichier MP3, WAV, OGG, M4A, MP4 ou WebM de 10 Mo maximum.

Le son se joue sur chaque appareil connecté à ce serveur. Tu peux l'écouter, le remplacer ou le supprimer. Si Marinara ne peut pas lire le fichier, il joue la tonalité intégrée. Le fichier fait partie des sauvegardes et des exports de profil.

Sous **System notifications**, choisis **Browser** ou **Android** pour **Automatic Conversation replies** et **Generation completions**. Active **Show notifications when Marinara is focused** pour recevoir ces alertes même quand tu utilises Marinara. Les alertes du navigateur et d'Android n'affichent pas le texte des messages.

Dans l'application Marinara Engine de ton téléphone, les deux types se trouvent sous **This app** (cette application). Ils n'apparaissent que lorsque l'application n'est pas à l'écran. La première fois que tu en actives un, ton téléphone demande si l'application peut t'envoyer des notifications.

<a id="get-notifications-on-your-phone-while-marinara-is-closed"></a>

#### Recevoir des notifications sur ton téléphone quand Marinara est fermé

Avec **Push notifications (ntfy)** (notifications push), les notifications arrivent sur ton téléphone même quand tous les onglets de Marinara et l'application Android sont fermés. Ton serveur Marinara les envoie via ntfy, un service de notifications gratuit qui a une application pour Android et pour iPhone.

Avant de commencer, installe l'application ntfy sur ton téléphone. Il faut ouvrir Marinara sur l'ordinateur qui le fait tourner, ou avoir enregistré le secret d'administration sur cet appareil. Voir [Accès à distance](../REMOTE_ACCESS.md).

1. Ouvre **Settings → General → Notifications** et active **Send push notifications** (envoyer des notifications push). Marinara crée un **Topic** (sujet) aléatoire, le canal privé où arrivent tes notifications.
2. Sur ton téléphone, clique sur **Open in ntfy** (ouvrir dans ntfy), ou clique sur **Copy** (copier) et abonne-toi au sujet dans l'application ntfy.
3. Clique sur **Send test notification** (envoyer une notification de test). Ton téléphone affiche la notification "Marinara test notification".

Deux interrupteurs choisissent ce qui déclenche une notification :

- **Messages characters send on their own** (messages que les personnages envoient d'eux-mêmes) : les messages de Conversation que les personnages écrivent sans toi. Le serveur en écrit aussi quand aucun appareil n'a Marinara ouvert.
- **Replies that finish after I close Marinara** (réponses qui se terminent après la fermeture de Marinara) : une réponse ne déclenche une notification que si tu as fermé Marinara ou quitté la page avant son enregistrement. Tant que Marinara est ouvert, ses propres notifications s'en chargent.

Une notification indique qui a écrit et affiche "Open Marinara to read it.", une invitation à ouvrir Marinara pour lire le message. Active **Show a message preview** (afficher un aperçu du message) pour envoyer à la place le début de la réponse, jusqu'à 200 caractères. Quand tu touches une notification, le chat s'ouvre à l'adresse de **Marinara address** (adresse de Marinara), c'est-à-dire l'adresse que tu utilisais quand tu as activé les notifications. Change-la si ton téléphone atteint Marinara à une autre adresse.

> **Remarque :** avec `ntfy.sh`, les titres et les aperçus des notifications passent par un serveur public, et toute personne qui connaît le sujet peut les lire. Si le sujet a fuité, clique sur **New topic** (nouveau sujet). Pour que tout reste sur tes propres machines, fais tourner ton propre serveur ntfy et saisis son adresse dans **ntfy server** (serveur ntfy). Un serveur sur ton réseau local convient.

Si le test échoue, Marinara affiche un message qui en donne la raison. La cause la plus fréquente : ton serveur Marinara ne peut pas joindre l'adresse saisie dans **ntfy server**.

<a id="input-and-editing"></a>

### Saisie et édition

Réglages de **Settings → General → Input & editing** :

| Réglage | Ce qu'il fait |
| --- | --- |
| **Send on Enter** | Choisit quels modes envoient quand tu appuies sur Enter. |
| **Use drafts to guide replies** | Utilise ton brouillon comme consigne quand tu régénères une réponse ou demandes à un personnage de répondre. |
| **Keep guidance after regenerating** | Laisse ta consigne dans le champ de message après une régénération guidée. Activé par défaut. |
| **Add CYOA choices to draft** | Met un choix cliqué dans ton champ de message pour que tu puisses le modifier d'abord. |
| **Quick replies** | Ajoute des actions de brouillon à côté du bouton d'envoi. Voir [Génération guidée et Impersonate](../chats/guided-and-impersonate.md). |
| **Speech-to-text** | Affiche un bouton de microphone dans les champs de saisie du chat. |
| **Intuitive swipe navigation** | Passe d'un swipe à l'autre (plusieurs réponses gardées sur un message) avec les touches fléchées ou un balayage tactile. |
| **Reroll past the newest swipe** | Génère une nouvelle réponse quand tu dépasses le swipe le plus récent. |
| **Up arrow edits last message** | Appuie sur Up Arrow dans un champ vide pour modifier le message le plus récent, le tien ou celui du personnage. |
| **Double-clic pour modifier les messages en Roleplay** | Double-clique sur un message Roleplay pour le modifier. |

La section **Responses** a **Stream responses**, **Streaming speed**, **Trim incomplete sentences from the response**, **Add a new line before /continue text** (activé par défaut) et **Messages per page**. Voir [Envoyer des messages et le streaming](../chats/sending-and-streaming.md). Pour les actions sur les messages, voir [Actions sur les messages](../chats/messages.md).

### Text rules

<a id="bold-dialogue-in-quotes"></a>
<a id="convert-latex-symbols"></a>

**Dialogues entre guillemets en gras**, **Style de guillemets** et **Convertir les symboles LaTeX** se trouvent dans **Paramètres → Apparence → Texte et échelle**. Voir [Taille de l'affichage et taille de la police du chat](../appearance/appearance-settings.md#display-size-and-chat-font-size).

### Charger automatiquement les images externes

Tu trouveras cet interrupteur dans **Settings → General → App behavior**. Quand ce réglage est désactivé, une image d'un autre site dans un message, une salutation ou l'aperçu d'une fiche affiche le nom du site et un bouton **Load image**. Cela empêche un message de contacter d'autres sites de lui-même. Sélectionne **Load image** pour afficher cette image. Marinara garde ton choix sur tous tes appareils. Active le réglage pour afficher toutes les images tout de suite. Les images stockées dans Marinara, comme les images de galerie, les avatars et les sprites, s'affichent toujours.

<a id="the-advanced-tab"></a>

## L'onglet Advanced

Les sections apparaissent dans cet ordre. Certaines ne s'affichent que dans une application ou sur un ordinateur.

| Section | Ce qu'elle contient | En savoir plus |
| --- | --- | --- |
| **Engine in this app** (Engine dans cette application) | L'Engine qu'ouvre l'application mobile : celui du téléphone ou celui d'un autre appareil. Uniquement dans les applications mobiles. | [Application Android](../installation/android-app.md#switch-between-your-phone-and-another-device), [Application pour iPhone et iPad](../installation/iphone-app.md#switch-between-your-iphone-and-another-device) |
| **Accès** | L'identification qui permet aux autres appareils d'ouvrir Marinara. Absent quand Marinara tourne sur le téléphone lui-même. | [Accès à distance](../REMOTE_ACCESS.md) |
| **Multijoueur** | Héberger et rejoindre des sessions partagées. Absent quand Marinara tourne sur le téléphone lui-même. | [Multijoueur](multiplayer.md) |
| **Fonctionnalités** | Comportements facultatifs du serveur, tous désactivés par défaut. | [Interrupteurs de fonctionnalités](features.md) |
| **Server & updates** (serveur et mises à jour) | Accès administrateur, redémarrage du serveur, mises à jour et **Actualiser l'application**. Quand Marinara tourne sur le téléphone lui-même, cette section s'appelle **App version** (version de l'application). | [Mettre à jour Marinara Engine](../UPGRADING.md) et [Accès administrateur](../REMOTE_ACCESS.md#admin-access-and-privileged-actions) |
| **Source mode** (Mode code source) | Exécute l'application de bureau à partir d'une copie de son code source. Uniquement dans la fenêtre de l'application de bureau. | [Application de bureau](../installation/desktop-app.md#turn-on-source-mode) |
| **Debug & support** (débogage et assistance) | Diagnostics d'assistance, journalisation de débogage et console du serveur. | [Débogage et assistance](#debug-and-support) |
| **Background requests** (requêtes en arrière-plan) | Désactive les avis et l'actualisation des listes de modèles en arrière-plan quand Marinara s'exécute directement sur le téléphone. | [Avis de Marinara](../CONFIGURATION.md#marinara-notices) |
| **Custom script tools** (outils de script personnalisés) | Permet aux outils personnalisés d'exécuter un script quand Marinara s'exécute directement sur le téléphone. | [API privilégiées](../CONFIGURATION.md#privileged-apis-admin_secret) |
| **Délais d'attente des requêtes** | Le temps d'attente du texte, des agents et des médias face à un backend lent. | [Délais d'attente](../CONFIGURATION.md#timeouts) |
| **Model request parameters** (paramètres des requêtes du modèle) | Des champs de requête supplémentaires réutilisables, comme Top A ou une graine. | [Paramètres de génération](../prompts/generation-parameters.md) |
| **Outils de message** | Interrupteurs d'affichage et d'export des messages. | [Outils de message](#message-tools) |
| **Zone de danger** | Suppression des données et interrupteurs qui déverrouillent les imports d'agents et d'extensions personnalisés. | [Effacer ou réinitialiser tes données](../data/clearing-data.md) |

### Message tools

Ces interrupteurs se trouvent dans **Paramètres → Avancé → Outils de message**. Tous sont désactivés par défaut, sauf **Afficher l'utilisation du contexte** et **Signaler quand des messages plus anciens sont laissés de côté**.

| Interrupteur | Ce qu'il fait |
| --- | --- |
| **Show message timestamps** | Affiche l'heure des messages en Conversation et en Classic Roleplay. Les messages regroupés partagent la même heure. |
| **Show characters in persona pickers** | Liste tes personnages dans les sélecteurs de persona pour que tu puisses en incarner un. |
| **Show model name on messages** | Indique quel modèle a écrit chaque réponse. |
| **Show token usage on messages** | Affiche le nombre de tokens du prompt et de la réponse pour chaque message. |
| **Show context usage** | Indique à quel point la fenêtre de contexte était pleine lors de la dernière requête mesurée, dans les sélecteurs de connexion et les réglages des chats Game. |
| **Show message numbers** | Affiche un numéro sur chaque message. |
| **Signaler quand des messages plus anciens sont laissés de côté** | Affiche une note sous la dernière réponse quand les messages anciens ne tenaient pas dans le prompt. Une réponse coupée ou vide affiche toujours sa propre note. |
| **Include reasoning in exports** | Ajoute le raisonnement masqué du modèle aux exports de chat. |
| **Include private notes in exports** | Ajoute tes notes privées de message aux exports JSONL et texte. Laisse-le désactivé quand tu partages une transcription. |

Pour en savoir plus, voir [Actions sur les messages](../chats/messages.md), [Personas](../characters/personas.md), [Choisir un modèle pour un seul chat](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat), [Peek prompt](../chats/peek-prompt.md), [Génération guidée et Impersonate](../chats/guided-and-impersonate.md), [Exporter et importer des chats](../chats/export-import.md) et [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md).

<a id="debug-and-support"></a>

### Débogage et assistance

Ouvre **Settings → Advanced → Debug & support**. **Copy support diagnostics** copie les informations utiles à une demande d'assistance. **Debug mode** enregistre les requêtes envoyées au modèle et ses réponses dans le journal. **Show tap timings** mesure le temps que met cet appareil à réagir aux pressions sur l'écran et aux clics.

**Open console** affiche les dernières lignes du journal du serveur dans une fenêtre déplaçable, en lecture seule. Utilise la console sur l'ordinateur du serveur ou enregistre le secret administrateur sous **Server & updates → Admin access**. Sur ordinateur, le bouton de détachement ouvre la console dans une fenêtre séparée.

<a id="how-settings-sync-across-devices"></a>

## Synchronisation des réglages entre appareils

Marinara enregistre la plupart des réglages sur le serveur, donc les mêmes réglages s'appliquent dans chaque navigateur et sur chaque appareil que tu utilises.

1. Tu changes un réglage dans **Settings**.
2. Environ une seconde plus tard, Marinara l'enregistre sur le serveur.
3. Un autre navigateur qui ouvre le même serveur charge ces réglages.

La modification la plus récente gagne. Si tu ouvres Marinara sur un deuxième appareil peu après un changement, sa copie plus ancienne peut remplacer ta modification. Attends un moment avant de changer d'appareil.

Certains réglages ne se synchronisent jamais. Définis-les à nouveau sur chaque appareil :

- **Display size** et **Chat font size**, dans **Settings → Appearance → Text & scale**
- **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color** et **Marinara mouse pointer**, dans **Settings → Appearance → App style**
- **Roleplay avatars**, **Message avatar scale** et **Simplify Roleplay effects**, dans **Settings → Appearance → Roleplay presentation**
- **Send on Enter**, dans **Settings → General → Input & editing**
- **Debug mode**, dans **Settings → Advanced → Debug & support**

Voir [Réglages d'apparence](../appearance/appearance-settings.md). Si le serveur est injoignable, l'application continue de fonctionner avec tes réglages locaux et réessaie à ta prochaine modification.

## Guides associés

- [Réglages d'apparence](../appearance/appearance-settings.md)
- [Actions sur les messages](../chats/messages.md)
- [Où Marinara enregistre tes données](../data/where-data-is-stored.md)
- [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md)
