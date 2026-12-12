# Vue d'ensemble des paramètres

Trouve quelle partie de **Settings** (Paramètres) contient un contrôle, configure l'onglet **General** (Général) et apprends comment tes réglages se synchronisent entre tes appareils.

## Le panneau Settings et ses six onglets

Ouvre **Settings** avec l'icône d'engrenage de la barre du haut. Le champ **Search settings** (rechercher dans les paramètres) en haut trouve un réglage par son nom. Saisis un mot comme `delete`, `streaming` ou `quotes`, et Marinara saute à la section correspondante. La recherche trouve les noms dans la langue de ton interface et en anglais.

Le panneau a six onglets. Chaque onglet a ses propres sections.

### Je veux…

| Je veux… | Où aller |
| --- | --- |
| Changer la langue | **Settings → General → App Behavior → Language** |
| Agrandir le texte | **Settings → Appearance → App → Text & Scale** |
| Changer le thème ou les couleurs | **Settings → Appearance → App → App Style** |
| Définir un son de notification | **Settings → General → Notifications** |
| Arrêter la confirmation de suppression | **Settings → General → App Behavior** |
| Ajouter des réponses rapides | **Settings → General → Input & Editing** |
| Faire une sauvegarde | **Settings → Advanced → Backup & Export** |
| Supprimer mes données | **Settings → Advanced → Danger Zone** |
| Mettre Marinara à jour | **Settings → Advanced → Updates** |

### Ce que contient chaque onglet

**General** (Général, ce guide)

- **App Behavior** (comportement de l'application), avec une ligne **Search and Professor Mari settings**
- **Notifications**
- **Responses** (réponses)
- **Input & Editing** (saisie et édition)
- **Text Rules** (règles de texte)
- **Game Playback** (lecture en jeu)

**Appearance** (Apparence) a quatre boutons. Voir [Réglages d'apparence](../appearance/appearance-settings.md).

- **App** : **App Style**, **Text & Scale**, **Atmosphere**, **Backgrounds**
- **Conversation** : **Conversation Display**, **Conversation Theme**
- **Roleplay** : **Tracker Panel**, **Roleplay Presentation**
- **Game** : **Game Presentation**

**Generations** (Générations) a **Overall Generations**, **Image Generation**, **Video Generation** et **Prompt Overrides**. Tant que tu n'as pas installé l'agent Illustrator, cet onglet affiche seulement une invite à le télécharger. Voir [Profils de style](../media/style-profiles.md) et [Vidéo de scène](../media/scene-video.md).

**Addons** (Modules complémentaires) a l'historique des révisions des extensions, **Personal Extensions**, **External Extensions** (seulement quand tu les as déverrouillées) et **Theme Library**. Voir [Extensions personnelles](../extending/personal-extensions.md) et [Thèmes CSS personnalisés](../appearance/custom-css-themes.md).

**Imports** a **Profile & Marinara**, **SillyTavern Import** et **Game Assets**. Voir [Sauvegarder et restaurer Marinara](../data/backup-and-restore.md) et [Importer depuis SillyTavern](../data/importing-from-sillytavern.md).

**Advanced** (Avancé) a ces sections, dans cet ordre. Voir [L'onglet Advanced](#the-advanced-tab).

- **Multiplayer WIP**
- **Access**
- **Admin Access**
- **Features**
- **Updates**
- **Support Diagnostics**
- **Request timeouts**
- **Parameters**
- **Message Tools**
- **Backup & Export**
- **Storage Optimization**
- **Danger Zone**

<a id="float-a-panel-beside-your-work-computer"></a>

### Faire flotter un panneau à côté de ton travail (ordinateur)

Settings, **Chats**, **Characters**, **Personas**, **Lorebooks**, **Presets**, **Connections** et **Agents** peuvent chacun flotter dans leur propre fenêtre. Tous fonctionnent de la même façon ; Settings sert ici d'exemple.

Settings s'ouvre dans la barre latérale. Pour lui donner plus de place, clique sur **Float Settings** (faire flotter Settings) dans son en-tête (le bouton image dans l'image). Le bouton s'affiche quand la fenêtre de l'application fait au moins 1 024 pixels de large et que l'application n'utilise pas sa mise en page mobile. Settings s'ouvre dans sa propre fenêtre, près du centre de l'écran la première fois, puis là où tu l'as déplacé en dernier. Pendant quelques secondes, son en-tête affiche **Drag and drop it** (fais-le glisser et dépose-le).

Tu peux aussi sortir Settings directement de la barre latérale : tire fermement sur son en-tête. Il résiste d'abord, puis se détache en fenêtre sous ton pointeur. Relâche avant qu'il se détache, et il revient à sa place. Détaché par erreur ? Tant que tu le tiens encore, ramène-le à l'endroit où tu as commencé à tirer et relâche, ou dépose-le sur le bord de la barre latérale : il retourne dans la barre latérale. Si tu l'y fais glisser plus tard, ce bord l'ancre plutôt à côté de la barre latérale.

Tu peux aussi sortir un panneau de son bouton dans la barre supérieure : appuie sur le bouton et tire fermement en t'en éloignant. Le bouton s'étire d'abord derrière ton pointeur, puis le panneau en sort sous forme de fenêtre sous ton pointeur, où qu'il ait été avant, et tu peux le déposer sur un bord pour l'ancrer. Un geste rapide doit aller plus loin, pour qu'effleurer la barre supérieure ne sorte pas un panneau. Un clic sur le bouton ouvre et ferme toujours le panneau. Tu as changé d'avis ? Dépose la fenêtre sur son bouton, tout de suite ou plus tard tant qu'elle est ouverte : le panneau s'y range et se ferme. Clique sur le bouton pour le rouvrir dans la barre latérale.

- Fais glisser son en-tête pour le déplacer. Fais glisser un bord ou un coin pour le redimensionner. Une fenêtre flottante passe par-dessus les panneaux ancrés, comme par-dessus la barre latérale.
- Pendant que tu fais glisser un panneau, son propre bouton dans la barre supérieure s'illumine. Approche le pointeur de ce bouton : il brille plus fort et se trémousse (avec la réduction des animations activée, il brille seulement plus fort). Relâche là, et le panneau se range sur son bouton, fermé. La barre latérale continue d'afficher ce qu'elle affichait. Clique sur le bouton pour rouvrir le panneau dans la barre latérale. Si tu commences à faire glisser juste à côté de ce bouton, éloigne-toi d'abord de lui.
- Dépose-le sur le bord gauche ou droit de l'écran pour l'y ancrer : l'application lui fait de la place. Fais glisser son bord intérieur pour changer sa largeur. Dépose-le sur le bord supérieur pour qu'il occupe l'écran sous la barre supérieure, jusqu'à la barre latérale tant qu'elle est ouverte. Fais glisser son bord par-dessus la barre latérale si tu veux l'agrandir. Un contour montre où il va se placer. Les bords sont ceux de l'écran, même avec des panneaux ancrés dessus. Si [Prof. Mari](../home/professor-mari.md#float-her-beside-your-work-computer) est ancrée du même côté, elle garde le bord et Settings s'ancre à côté d'elle.
- Une fenêtre large affiche les six onglets sur une seule rangée et les sections sur deux colonnes. Les listes de Characters, Personas, Lorebooks et Presets affichent leurs lignes sur deux colonnes, et sur trois dans une fenêtre très large. Agents affiche aussi ses fiches en colonnes. Connections s'ouvre assez large pour afficher ce que tu ouvres (la page **Jobs** (tâches), un appareil ou une autre liste de modèles) à côté de sa liste. Chats garde une seule colonne.
- Chats flotte de la même façon : fais glisser l'en-tête de la liste des chats, ou sors-le de son bouton **Chats**. Tant qu'il flotte, le bouton **Chats** ouvre et ferme sa fenêtre, et un chat que tu choisis dans la fenêtre s'ouvre derrière elle, tandis qu'elle reste ouverte. Rangé sur son bouton, il se ferme ; le bouton **Chats** le rouvre ensuite dans la barre latérale.
- Ouvre un personnage, un persona, un lorebook, un preset, un modèle ou un agent (ou une regex ou une fonction dans **Presets**, ou **Browse agents** (parcourir les agents) dans **Agents**) depuis sa fenêtre flottante, ou crée un personnage, un persona ou un preset dedans, et la fenêtre s'écarte pendant que tu modifies l'élément : elle rejoint la barre latérale pour ne pas cacher l'éditeur, et la liste reste visible pour changer d'élément. Ferme l'éditeur, et la liste revient dans sa fenêtre, ouverte là où tu l'avais laissée ; la barre latérale affiche ce qu'elle affichait avant. Si tu as ouvert autre chose dans la barre latérale pendant la modification, cet élément y reste, et la fenêtre reste fermée jusqu'à ce que tu cliques sur son bouton. Une fenêtre ancrée, ou un panneau dans la barre latérale, reste à sa place.
- Plusieurs panneaux peuvent flotter en même temps. Clique sur une fenêtre pour la mettre au premier plan. Les panneaux ancrés restent sous les fenêtres flottantes. Prof. Mari fait exception : ancrée, elle reste au-dessus d'elles.
- Chaque bord de l'écran porte un seul panneau. Dépose un panneau sur un bord déjà occupé par un autre, ou ouvre un panneau qui y était ancré, et l'autre panneau glisse hors du bord dans sa propre fenêtre. Prof. Mari garde son bord : un panneau s'ancre à côté d'elle.
- Les fenêtres ancrées laissent toujours de la place pour chaque bouton de la barre supérieure. Une fenêtre ancrée cesse de s'élargir à cet endroit, et un bord sans place reste sombre : la fenêtre reste là où tu l'as relâchée. Si la place devient plus tard trop petite pour les fenêtres ancrées, même à leur largeur minimale (une fenêtre d'application plus petite, ou la barre latérale s'ouvre), le dernier panneau ancré glisse hors du bord dans sa propre fenêtre.
- L'icône d'engrenage et chaque lien vers Settings ouvrent la fenêtre flottante, là où tu l'as laissée. Les boutons des autres panneaux dans la barre supérieure font de même. Appuie sur <kbd>Esc</kbd> dans la fenêtre, ou clique sur **X**, pour la fermer. Dans un champ de texte qui contient du texte, <kbd>Esc</kbd> s'applique au champ : clique sur **X**, ou quitte d'abord le champ. Fermée ainsi, ou avec son bouton dans la barre supérieure, la fenêtre se réduit dans ce bouton pour que tu voies où elle est allée. Un panneau dans la barre latérale fait de même quand tu le fermes ; avec la réduction des animations activée, les deux se ferment immédiatement.
- Clique sur **Dock Settings back into the sidebar** (réancrer Settings dans la barre latérale), le même bouton, pour le remettre dans la barre latérale. **Reset Appearance** (réinitialiser l'apparence ; dans **Settings → Appearance**) le fait pour tous les panneaux.
- Flotter et s'ancrer conservent ta place : la recherche, les dossiers ouverts et la position de défilement restent comme avant.
- Dans une fenêtre de moins de 1 024 pixels de large, ou quand l'application utilise sa mise en page mobile, les panneaux s'ouvrent dans la barre latérale. Ils flottent de nouveau quand la fenêtre refait au moins 1 024 pixels de large et que l'application n'utilise plus sa mise en page mobile.
- Clique sur **Home** (Accueil, le logo) pour dégager l'écran. Toutes les fenêtres qui flottent librement se ferment, ainsi que les éditeurs ouverts en pleine page ou dans une fenêtre qui flotte librement. Les fenêtres ancrées à un bord ou qui occupent tout l'écran restent ouvertes, comme la barre latérale. Il en va de même pour un éditeur ancré de cette façon. Une bibliothèque passée dans la barre latérale pour laisser de la place à l'éditeur revient dans sa fenêtre. Les éditeurs de personnages, personas, lorebooks et préréglages enregistrent tes modifications en se fermant. Si une fonction, un script regex ou un agent a des modifications non enregistrées, une confirmation s'affiche. **Cancel** (annuler) laisse tout en place.

### Faire flotter un éditeur au-dessus du chat (ordinateur)

Les éditeurs de personnages, de personas, de lorebooks, de préréglages, de fonctions, de scripts regex et d'agents s'ouvrent en pleine page, tout comme la page de réglages d'un agent fournie par son paquet. Une page de paquet qui affiche son propre en-tête n'a pas de bouton **Float** (faire flotter). Elle ne flotte que si le dernier éditeur que tu as ouvert flottait. Pour continuer à lire le chat pendant que tu modifies quelque chose, clique sur **Float** dans l'en-tête (le bouton image dans l'image, nommé selon l'éditeur, par exemple **Float Character** ou **Float Agent**) ou tire fermement l'en-tête vers le bas. L'éditeur se détache dans une fenêtre au-dessus du chat, qui reste actif en dessous. Le texte que tu as saisi reste en place.

- Déplace, redimensionne et ancre la fenêtre au bord de l'écran comme un panneau flottant. Elle s'empile avec les fenêtres des panneaux. Clique sur une fenêtre pour la placer au premier plan. Une fenêtre étroite utilise une mise en page compacte. Dans les éditeurs à sections, choisis une section dans la liste en haut. L'éditeur d'agents affiche ses réglages dans une seule colonne.
- Comme l'en-tête d'un panneau, celui de l'éditeur indique lequel est ouvert (**Character**, **Persona**, etc.). Il contient **Back to a full page** (revenir en pleine page), le bouton image dans l'image, et **Close the editor** (fermer l'éditeur). Quand tu fermes la fenêtre avec **Close the editor** ou avec <kbd>Esc</kbd> à la dernière étape, elle se rétracte dans le bouton de son panneau dans la barre du haut, comme la fenêtre d'un panneau.
- Tous ces éditeurs partagent une fenêtre. Ouvre un lorebook depuis un personnage et il s'ouvre dans la même fenêtre. Au prochain éditeur que tu ouvres, l'application se souvient que la fenêtre flottait et de l'endroit où elle se trouvait.
- Choisis un autre chat pendant que l'éditeur flotte et l'éditeur reste ouvert au-dessus du nouveau chat. Ancré à un bord ou en plein écran, il reste aussi ouvert quand tu cliques sur **Home**.
- Dépose la fenêtre sur le bouton de son panneau dans la barre du haut pour la fermer : **Characters**, **Personas**, **Lorebooks**, **Presets** pour les préréglages, les fonctions et les scripts regex, ou **Agents** pour les agents. Le prochain éditeur s'ouvre de nouveau en pleine page. Tu ne peux pas y déposer une fonction, un script regex ou un agent si ses modifications ne sont pas enregistrées. Enregistre-les ou utilise **Close the editor**.
- Dans la fenêtre, <kbd>Esc</kbd> revient d'une étape en arrière, comme le bouton **Back** (retour) de l'éditeur.
- Prof. Mari ne s'ancre pas à côté d'un éditeur flottant. Elle garde sa propre fenêtre.
- Dans la mise en page mobile, les éditeurs s'ouvrent toujours dans un volet.


## L'onglet General

Chaque section de l'onglet **General** est dans **Settings → General**.

| Section | Ce qu'elle contrôle |
| --- | --- |
| **App Behavior** | La langue, la sécurité de suppression, les interrupteurs d'affichage et la ligne **Search and Professor Mari settings**. Voir [App Behavior](#app-behavior). |
| **Notifications** | Les sons de notification, les notifications du navigateur et d'Android, et les notifications push via ntfy. Voir [Notifications](#notifications). |
| **Responses** | Le streaming, la coupe des phrases et **Messages per page**. Voir [Envoyer des messages et le streaming](../chats/sending-and-streaming.md). |
| **Input & Editing** | **Send on Enter**, **Quick replies**, les raccourcis de swipe et d'édition. Voir [Saisie et édition](#input-and-editing). |
| **Text Rules** | La mise en forme du texte du chat. Voir [Text Rules](#text-rules). |
| **Game Playback** | La lecture et la navigation en Game Mode. Voir [Game Mode : premiers pas](../game/getting-started.md). |

### App Behavior

| Réglage | Ce qu'il fait |
| --- | --- |
| **Language** | Définit la langue de l'interface. Il ne change ni les prompts du modèle ni le contenu des chats. Le texte pas encore traduit s'affiche en anglais. L'arabe s'affiche de droite à gauche. Par défaut : anglais. |
| **Documentation Language** | Définit la langue des guides intégrés. Voir plus bas. Par défaut : anglais. |
| **Confirm before deleting** | Demande confirmation avant que Marinara supprime définitivement un chat, un personnage ou un autre élément. Par défaut : activé. |
| **Hide chat Help button** | Masque le bouton **Help** dans les chats Conversation, Roleplay et Game. Par défaut : désactivé. |
| **Show Android status bar** | Garde l'heure, la batterie et les icônes de notification visibles au-dessus de Marinara. Fonctionne seulement dans l'application Android. Par défaut : désactivé. |
| **Achievements** | Suit les succès, affiche les avis de déblocage, le marque-page Home et le widget. Voir [Succès](../home/achievements.md). Par défaut : activé. |
| **Disable seasonal ME themes** | Désactive les thèmes saisonniers de Marinara. Par défaut : désactivé. |
| **Music Player** | Affiche le lecteur de musique compact. Il a besoin de l'agent **Music DJ** de **Agents → Agent Organizer**, et reste grisé tant que tu ne l'as pas installé. Voir [Musique](../media/music.md). Par défaut : activé. |

**Search and Professor Mari settings** est une ligne au bas de **App Behavior**. Sélectionne **Open** pour aller à la page de réglages de Search, des réponses rapides et de Professor Mari. Voir [Professor Mari](../home/professor-mari.md).

Les langues de l'interface sont l'arabe, le chinois simplifié, l'anglais, le français, l'allemand, l'hindi, le japonais, le coréen, le polonais, le portugais brésilien, le russe et l'espagnol. Pour améliorer une traduction ou ajouter une langue, voir [Localisation de l'interface](../development/localization.md).

Pour **Documentation Language**, l'anglais est intégré. Choisis une autre langue et clique sur **Download & Replace** (télécharger et remplacer). Marinara télécharge ce pack de langue une fois et supprime le précédent, donc il garde une seule langue téléchargée. Les guides pas encore traduits s'ouvrent en anglais avec un petit badge `EN`. La recherche dans la documentation fonctionne dans la langue active. Ton choix survit aux mises à jour, et le pack se rafraîchit après une mise à jour quand ses traductions ont changé. Si les guides téléchargés disparaissent ou sont endommagés, un bouton **Fix documentation** apparaît. Il retélécharge le pack, ou remet les guides en anglais quand la source de téléchargement est injoignable.

### Notifications

Marinara joue une tonalité intégrée pour les notifications. Pour utiliser ton propre son :

1. Ouvre **Settings → General → Notifications**.
2. Téléverse un **Custom sound** (son personnalisé) : MP3, WAV, OGG, M4A, MP4 ou WebM, jusqu'à 10 Mo.

Le son se joue sur chaque appareil connecté à ce serveur. Tu peux l'écouter, le remplacer ou le supprimer. Si Marinara ne peut pas lire le fichier, il joue la tonalité intégrée. Le fichier fait partie des sauvegardes et des exports de profil.

**Background Notifications** couvre les messages de Conversation que les personnages envoient d'eux-mêmes. **Generation Completion Notifications** couvre les réponses que tu lances toi-même en Conversation, en Roleplay et en Game Mode. Les deux fonctionnent quand Marinara est ouvert mais pas au premier plan. Elles n'affichent jamais le contenu des messages.

#### Recevoir des notifications sur ton téléphone quand Marinara est fermé

Avec **Push notifications (ntfy)** (notifications push), les notifications arrivent sur ton téléphone même quand tous les onglets de Marinara et l'application Android sont fermés. Ton serveur Marinara les envoie via ntfy, un service de notifications gratuit qui a une application pour Android et pour iPhone.

Avant de commencer, installe l'application ntfy sur ton téléphone. Il faut ouvrir Marinara sur l'ordinateur qui le fait tourner, ou avoir enregistré le secret d'administration sur cet appareil. Voir [Accès à distance](../REMOTE_ACCESS.md).

1. Ouvre **Settings → General → Notifications** et active **Send push notifications** (envoyer des notifications push). Marinara crée un **Topic** (sujet) aléatoire, le canal privé où arrivent tes notifications.
2. Sur ton téléphone, clique sur **Open in ntfy** (ouvrir dans ntfy), ou clique sur **Copy** (copier) et abonne-toi au sujet dans l'application ntfy.
3. Clique sur **Send test notification** (envoyer une notification de test). Ton téléphone affiche la notification "Marinara test notification".

Deux interrupteurs choisissent ce qui déclenche une notification :

- **Messages characters send on their own** (messages que les personnages envoient d'eux-mêmes) : les messages de Conversation que les personnages écrivent sans toi. Le serveur en écrit aussi quand aucun appareil n'a Marinara ouvert.
- **Replies you started, when you closed Marinara before they finished** (réponses que tu as lancées, quand tu as fermé Marinara avant qu'elles soient terminées) : une réponse ne déclenche une notification que si tu as fermé Marinara ou quitté la page avant son enregistrement. Tant que Marinara est ouvert, ses propres notifications s'en chargent.

Une notification indique qui a écrit et affiche "Open Marinara to read it.", une invitation à ouvrir Marinara pour lire le message. Active **Show a message preview** (afficher un aperçu du message) pour envoyer à la place le début de la réponse, jusqu'à 200 caractères. Quand tu touches une notification, le chat s'ouvre à l'adresse de **Address to open** (adresse à ouvrir), c'est-à-dire l'adresse que tu utilisais quand tu as activé les notifications. Change-la si ton téléphone atteint Marinara à une autre adresse.

> **Remarque :** avec `ntfy.sh`, les titres et les aperçus des notifications passent par un serveur public, et toute personne qui connaît le sujet peut les lire. Si le sujet a fuité, clique sur **New topic** (nouveau sujet). Pour que tout reste sur tes propres machines, fais tourner ton propre serveur ntfy et saisis son adresse dans **ntfy server** (serveur ntfy). Un serveur sur ton réseau local convient.

Si le test échoue, Marinara affiche un message qui en donne la raison. La cause la plus fréquente : ton serveur Marinara ne peut pas joindre l'adresse saisie dans **ntfy server**.

<a id="input-and-editing"></a>

### Saisie et édition

Réglages de **Settings → General → Input & Editing** :

| Réglage | Ce qu'il fait |
| --- | --- |
| **Send on Enter** | Choisit quels modes envoient quand tu appuies sur Enter. |
| **Keep guidance after regenerating** | Laisse ta consigne dans le champ de message après une régénération guidée. Activé par défaut. |
| **Add CYOA choices to the message box instead of sending them** | Met un choix cliqué dans ton champ de message pour que tu puisses le modifier d'abord. |
| **Quick replies** | Ajoute des actions de brouillon à côté du bouton d'envoi. Voir [Génération guidée et Impersonate](../chats/guided-and-impersonate.md). |
| **Speech-to-text microphone** | Affiche un bouton de microphone dans les champs de saisie du chat. |
| **Intuitive swipe navigation** | Passe d'un swipe à l'autre (plusieurs réponses gardées sur un message) avec les touches fléchées ou un balayage tactile. |
| **Reroll past the newest swipe** | Génère une nouvelle réponse quand tu dépasses le swipe le plus récent. |
| **Up Arrow edits last message** | Appuie sur Up Arrow dans un champ vide pour modifier ton dernier message. |
| **Double-click edits messages** | Double-clique sur un message Roleplay pour le modifier. |

La section **Responses** a **Enable streaming**, **Streaming speed**, **Trim incomplete sentences from the response**, **Add a new line before /continue text** (activé par défaut) et **Messages per page**. Voir [Envoyer des messages et le streaming](../chats/sending-and-streaming.md). Pour les actions sur les messages, voir [Actions sur les messages](../chats/messages.md).

### Text Rules

Ces règles changent le traitement du texte du chat dans **Settings → General → Text Rules**. **Bold dialogue in quotes** et **Convert LaTeX symbols** changent seulement l'apparence du texte, donc tes messages enregistrés restent identiques. **Quote style** réécrit les guillemets du texte que tu saisis et enregistres.

| Réglage | Ce qu'il fait |
| --- | --- |
| **Bold dialogue in quotes** | Affiche en gras le texte entre guillemets. Activé par défaut. |
| **Convert LaTeX symbols** | Affiche les commandes mathématiques LaTeX sous forme de symboles. Le code n'est pas touché. Activé par défaut. |
| **Quote style** | **Straight** garde les guillemets simples (par défaut). **Typographic** les réécrit en guillemets et apostrophes courbes. |
| **Load images from other websites in messages** | Contrôle les images hébergées sur d'autres sites. Désactivé par défaut. |

#### Dialogues entre guillemets en gras

Quand ce réglage est activé, les mots entre guillemets dans `"I missed you," she said.` apparaissent en gras. Désactive-le pour garder la couleur du dialogue sans le gras.

#### Convertir les symboles LaTeX

Certains modèles écrivent les maths en commandes LaTeX. Quand ce réglage est activé, `\rightarrow`, `\neq`, `\times` et `\alpha` s'affichent comme `→`, `≠`, `×` et `α`.

#### Charger les images d'autres sites dans les messages

Quand ce réglage est désactivé, une image d'un autre site dans un message, une salutation ou l'aperçu d'une fiche affiche le nom du site et un bouton **Load image**. Cela empêche un message de contacter d'autres sites de lui-même. Sélectionne **Load image** pour afficher cette image. Marinara garde ton choix sur tous tes appareils. Active le réglage pour afficher toutes les images tout de suite. Les images stockées dans Marinara, comme les images de galerie, les avatars et les sprites, s'affichent toujours.

<a id="the-advanced-tab"></a>

## L'onglet Advanced

| Section | Pour en savoir plus |
| --- | --- |
| **Admin Access** | [Accès à distance](../REMOTE_ACCESS.md) |
| **Features** | [Interrupteurs de fonctions](../configuration/features.md) |
| **Updates** | [Mettre à jour Marinara Engine](../UPGRADING.md) |
| **Message Tools** | [Message Tools](#message-tools) |
| **Backup & Export** | [Sauvegarder et restaurer Marinara](../data/backup-and-restore.md) |
| **Danger Zone** | [Effacer ou réinitialiser tes données](../data/clearing-data.md) |

### Message Tools

Ces interrupteurs sont dans **Settings → Advanced → Message Tools**. Tous sont désactivés par défaut, sauf **Show context usage** et **Show "older messages not sent" note**.

| Interrupteur | Ce qu'il fait |
| --- | --- |
| **Show message timestamps** | Affiche la date et l'heure sur chaque message. |
| **Show characters in Persona pickers** | Liste tes personnages dans les sélecteurs de persona pour que tu puisses en incarner un. |
| **Show model name on messages** | Indique quel modèle a écrit chaque réponse. |
| **Show token usage on messages** | Affiche le nombre de tokens du prompt et de la réponse pour chaque message. |
| **Show context usage** | Indique à quel point la fenêtre de contexte était pleine lors de la dernière requête mesurée, dans les sélecteurs de connexion et les réglages des chats Game. |
| **Show message numbers** | Affiche un numéro sur chaque message. |
| **Show "older messages not sent" note** | Affiche une note sous la réponse la plus récente quand des messages plus anciens n'ont pas tenu dans le prompt. Une réponse coupée ou vide affiche toujours sa propre note. |
| **Guide swipes/regens with chat input** | Utilise ton brouillon comme consigne quand tu régénères. |
| **Include reasoning in exports** | Ajoute le raisonnement masqué du modèle aux exports de chat. |
| **Include private notes in exports** | Ajoute tes notes privées de message aux exports JSONL et texte. Laisse-le désactivé quand tu partages une transcription. |
| **Debug mode** | Enregistre les données envoyées au modèle dans la console du serveur, pour le support. |
| **Ouvrir la console** | Ouvre les lignes récentes du journal du serveur dans une fenêtre déplaçable, en lecture seule. Fonctionne depuis n'importe quel appareil sur cet ordinateur, ou avec le secret administrateur enregistré dans **Accès administrateur**. Active **Mode débogage** à l'intérieur pour voir tes prompts et les réponses, ou définis `LOG_LEVEL=debug` dans `.env` pour tout voir. Sur ordinateur, son bouton de détachement la déplace dans une fenêtre de navigateur séparée, pour la garder à côté de Marinara ou sur un autre écran ; appuie à nouveau dessus pour la remettre dans l'application. |

Pour en savoir plus, voir [Actions sur les messages](../chats/messages.md), [Personas](../characters/personas.md), [Choisir un modèle pour un seul chat](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat), [Peek Prompt](../chats/peek-prompt.md), [Génération guidée et Impersonate](../chats/guided-and-impersonate.md), [Exporter et importer des chats](../chats/export-import.md) et [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md).

## Synchronisation des réglages entre appareils

Marinara enregistre la plupart des réglages sur le serveur, donc ils te suivent d'un navigateur et d'un appareil à l'autre.

1. Tu changes un réglage dans **Settings**.
2. Environ une seconde plus tard, Marinara l'enregistre sur le serveur.
3. Un autre navigateur qui ouvre le même serveur charge ces réglages.

La modification la plus récente gagne. Si tu ouvres Marinara sur un deuxième appareil peu après un changement, sa copie plus ancienne peut remplacer ta modification. Attends un moment avant de changer d'appareil.

Certains réglages d'apparence ne se synchronisent jamais, car ils dépendent de la taille de l'écran. Définis-les à nouveau sur chaque appareil :

- **Display Size** et **Chat Font Size**, dans **Settings → Appearance → Text & Scale**
- **Roleplay Avatars** et **Message avatar scale**, dans **Settings → Appearance → Roleplay**

Voir [Réglages d'apparence](../appearance/appearance-settings.md). Si le serveur est injoignable, l'application continue de fonctionner avec tes réglages locaux et réessaie à ta prochaine modification.

## Guides associés

- [Réglages d'apparence](../appearance/appearance-settings.md)
- [Actions sur les messages](../chats/messages.md)
- [Où Marinara enregistre tes données](../data/where-data-is-stored.md)
- [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md)
