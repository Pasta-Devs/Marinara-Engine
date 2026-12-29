# HUD et trackers en Roleplay

Le HUD (heads-up display, affichage tête haute) montre en direct les détails de l'histoire dans un chat Roleplay : l'heure, la météo, qui est présent, tes caractéristiques, tes objets et tes quêtes. Tu peux corriger n'importe quelle valeur à la main, verrouiller une valeur pour que l'IA arrête de la changer, et relancer un tracker à la demande.

Les valeurs viennent des agents trackers. Un agent est une aide qui tourne en parallèle des réponses. Un agent tracker observe l'histoire et met à jour une partie du HUD après chaque message. Un widget n'apparaît que si son agent est activé pour le chat, ou un [agent personnalisé](../agents/custom-agents.md) qui met à jour le même tracker.

## Activer le HUD

Avant de commencer : installe les agents trackers que tu veux, comme **World State**, depuis **Agents → Agent Organizer**.

1. Ouvre **Chat Settings** (réglages du chat) avec le bouton de curseurs dans le chat.
2. Va dans **Agents** et active **Enable Agents** (activer les agents).
3. Ajoute les agents depuis les listes sous l'interrupteur. Pour un HUD de base, ajoute d'abord **World State**. Ajoute **Persona Stats**, **Character Tracker** ou **Quest Tracker** pour en avoir plus.
4. Envoie un message.

Après la réponse, le tracker apparaît. Sur téléphone, tu vois le bouton **World State**. Sur ordinateur, tu vois le **Tracker Panel** ou la fenêtre **Trackers** (voir plus bas). Le tableau des widgets indique quel agent alimente quel widget.

Si ça n'a pas marché : sans agent tracker activé, le HUD n'affiche aucun widget. Vérifie que l'interrupteur **Enable Agents** est activé.

## Où le HUD apparaît

Sur téléphone, les trackers sont les boutons déplaçables **World State** et **Player & Tracker**. Appuie sur l'un d'eux pour ouvrir son panneau, et sur **X** pour le fermer. Dès que World State a des détails, son bouton affiche une petite bannière avec le lieu, le jour, l'heure, la météo et la température. Fais glisser un bouton flottant où tu veux. Ton chat mémorise l'endroit où tu l'as placé. Ils suivent ton **Chat widget style** (style des widgets du chat) dans **Settings → Appearance → App Style** (Paramètres → Apparence → Style de l'application). Si tu ne veux pas que le bouton World State flotte au-dessus du chat, active **World State in the top bar** (World State dans la barre du haut) dans **Settings → Appearance → Tracker Panel**. Le bouton est alors dans la barre du haut et ne peut pas être déplacé.

Sur ordinateur, les mêmes trackers apparaissent à l'un de ces deux endroits :

- Le **Tracker Panel** : un panneau latéral à côté de tes messages. Il est activé par défaut. Le bouton en forme de dé dans la barre de titre de **Chat Settings** l'active et le désactive.
- La fenêtre **Trackers** : une fenêtre déplaçable qui contient les trackers quand le Tracker Panel est désactivé.

Tu n'utilises que l'un des deux à la fois. Voir [Le panneau Tracker Panel](#the-tracker-panel) et [La fenêtre Trackers](#the-trackers-window).

<a id="the-hud-widgets"></a>

## Les widgets du HUD

| Widget | Agent requis | Contenu affiché |
| --- | --- | --- |
| **World State** | World State | Le lieu, la date, l'heure, la météo, la température et tes champs de monde personnalisés |
| **Persona Stats** | Persona Stats | Les barres d'état de ton persona et une ligne de statut. Si tu les actives, les réserves de RPG, une tenue et des champs personnalisés |
| **Present Characters** | Character Tracker | Qui est dans la scène, avec l'humeur, l'apparence et les champs personnalisés |
| **Inventory** | Inventory Tracker | Des listes séparées pour les monnaies, l'équipement porté et les objets transportés |
| **Active Quests** | Quest Tracker | Ton objectif actuel |
| **Custom** | Custom Tracker | Tes propres champs nommés, comme des compteurs ou une monnaie |

Le widget **Inventory** range les entrées en trois groupes, **Currencies** (monnaies), **Equipped** (équipé) et **Inventory** (inventaire), et ne liste jamais deux fois l'équipement porté.

Chaque entrée est une petite pastille. Une quantité ne s'affiche sous la forme `×4` que si elle dépasse un. Pour changer une quantité qui vaut un, active le mode ajout ou le mode verrouillage : les deux font apparaître le contrôle de quantité sur chaque entrée. Le mode ajout correspond au bouton **+** derrière l'icône de curseurs dans l'en-tête du Tracker Panel. Le [mode verrouillage](#lock-mode) est expliqué plus bas.

Un [agent personnalisé](../agents/custom-agents.md#what-a-tracker-agent-may-return) peut afficher un widget sans l'agent du tableau. Son **Result Type** (type de résultat) décide duquel. **Game State** affiche **World State**. **Persona Stats**, **Character Tracker**, **Inventory Tracker** et **Custom Tracker** affichent le widget de l'agent du même nom.

Une section que tu replies dans la fenêtre Trackers affiche un petit aperçu : **Inventory** affiche le nombre d'entrées, et **Custom** affiche ses champs un par un.

## Modifier une valeur de tracker

Tous les champs sont modifiables : tu peux donc corriger une valeur sur laquelle l'IA s'est trompée. Ta modification est enregistrée tout de suite. La réponse suivante part de ta valeur corrigée, y compris quand tu régénères la réponse que tu as corrigée ou que tu en demandes un swipe (une réponse alternative).

1. Ouvre le tracker : appuie sur son bouton sur téléphone, ou ouvre sa section dans le Tracker Panel ou la fenêtre Trackers sur ordinateur.
2. Clique sur la valeur et tape la nouvelle. Sur téléphone, appuie deux fois sur la valeur dans **Player & Tracker**.
3. Pour un texte long, clique sur **Expand editor** (agrandir l'éditeur, les deux flèches au-dessus du champ) et écris dans un grand éditeur. Sur téléphone, il remplit l'écran. Ferme-le pour enregistrer.

**Expand editor** apparaît pendant que tu modifies un texte comme **Look**, **Outfit**, **Thinks**, une valeur de monde, un champ personnalisé ou une quête. Quand le champ n'a qu'une ligne, un texte avec des retours à la ligne s'ouvre tout de suite dans le grand éditeur. Si une réponse change le champ pendant que l'éditeur est ouvert, le texte que tu as tapé est gardé à la fermeture, ou celui de la réponse si tu n'as rien tapé. Quand une réponse reformule ou supprime l'objectif de quête que tu modifies, l'éditeur se ferme sans enregistrer. Un tracker détaché dans sa propre fenêtre de navigateur n'a pas de bouton **Expand editor**.

- **World State** : **Location**, **Date**, **Time**, **Weather**, **Temperature** et les champs de monde personnalisés. Pour choisir la date dans un calendrier, clique sur l'icône de calendrier à côté, choisis un jour et clique sur **Set date** (définir la date). Marinara l'enregistre en anglais avec le jour de la semaine, par exemple "Wednesday, October 14, 2026".
- **Persona Stats** : une ligne **Status**, et des barres nommées avec une valeur actuelle et une valeur maximale. Ajoute ou supprime des barres. Une barre avec des [plages sur la fiche du persona](../characters/colors-and-stats.md#say-what-a-status-bar-means) affiche aussi le nom de sa plage actuelle. Une barre avec son propre minimum affiche ses deux extrémités, et sa valeur reste entre les deux. Si les **Persona fields** (champs du persona) correspondants sont activés dans l'agent, une ligne **Outfit**, tes champs personnalisés et tes réserves de RPG, comme les HP et les MP, s'affichent aussi sous les barres. Modifie-les et verrouille-les comme les barres. Les réserves viennent du persona et les noms des champs personnalisés, des réglages de l'agent.
- **Present Characters** : ajoute ou supprime des personnages. Modifie pour chacun l'emoji, le nom, **Mood** (humeur), **Look** (apparence), **Outfit** (tenue), **Thinks** (les pensées privées) et les champs personnalisés. Tu peux téléverser un avatar pour chacun. Dans le Tracker Panel et la fenêtre Trackers, le bouton avec l'icône Sparkles active ou désactive les avatars automatiques.
- **Inventory** : ajoute ou supprime des entrées sous **Currencies**, **Equipped** et **Inventory**. Modifie les noms et les quantités. Pour déplacer un objet vers un autre groupe, retire-le et ajoute-le dans cet autre groupe.
- **Active Quests** : ajoute ou supprime des quêtes. Chaque quête a des objectifs avec des cases à cocher.
- **Custom** : ajoute, supprime ou modifie les champs de nom et de valeur.

Pour corriger beaucoup de valeurs d'un coup, utilise le [State Editor](#the-state-editor).

<a id="lock-mode"></a>

## Le mode verrouillage

Les agents trackers écrasent les valeurs du HUD après chaque tour. Le mode verrouillage te permet de protéger une valeur. Quand un champ est verrouillé, l'exécution automatique suivante n'y touche pas. Utilise-le quand l'IA remplace sans cesse une valeur par une valeur fausse.

1. Ouvre le tracker.
2. Clique sur l'interrupteur de verrouillage près du haut du tracker (infobulle **Enter lock mode**). Dans le Tracker Panel, il se trouve derrière l'icône de curseurs de l'en-tête. Un petit bouton de verrouillage apparaît à côté de chaque valeur modifiable.
3. Clique sur le bouton de verrouillage à côté de la valeur (infobulle **Lock field**). Les champs verrouillés sont signalés.

Pour déverrouiller, clique de nouveau sur le même bouton (**Unlock field**). Pour quitter le mode verrouillage, clique de nouveau sur l'interrupteur du haut (**Exit lock mode**). Le mode verrouillage est partagé par tout le HUD : l'activer dans un tracker fait apparaître les boutons de verrouillage partout.

Les verrous valent aussi pour les [agents personnalisés](../agents/custom-agents.md#what-a-tracker-agent-may-return) qui modifient des trackers.

Le tracker liste peut-être déjà quelqu'un comme personnage secondaire. Si tu ajoutes ensuite au chat une fiche de personnage pour lui, la prochaine exécution du tracker relie son entrée à cette fiche et conserve les verrouillages et les champs masqués de l'entrée. La fiche garde son propre portrait. Un nom plus court est relié à la fiche quand elle l'indique dans **Other names** (autres noms), et le tracker continue d'afficher le nom utilisé dans le récit.

## Relancer un tracker

Pour mettre à jour un tracker tout de suite au lieu d'attendre le message suivant, clique sur le bouton en forme de flèche circulaire à l'intérieur. Il relance seulement ce tracker sur le dernier tour. L'infobulle nomme le tracker, par exemple **Re-run world state tracker only**. Un tracker que seul un agent personnalisé met à jour n'a pas ce bouton.

Pour qu'un tracker ne s'exécute que quand tu le demandes, ouvre **Chat Settings → Agents → Trackers Control** (réglages du chat → Agents → contrôle des trackers) et active le tracker sous **Individual tracker schedule** (planification individuelle des trackers). Un tracker manuel ne s'exécute pas après chaque réponse.

Tant qu'au moins un tracker est manuel, un bouton d'actualisation apparaît : en haut du chat sur téléphone, et à côté du titre de la fenêtre Trackers sur ordinateur. Clique dessus pour lancer les trackers manuels sur le tour actuel.

**Agent activity** est l'endroit où relancer tous les trackers, réessayer les agents en échec et utiliser **Clear Trackers** (effacer les trackers). Voir [Agent activity](getting-started.md#agent-activity).

> **Avertissement :** **Clear Trackers** efface tout l'état du monde suivi pour le chat, et c'est irréversible.

<a id="fill-in-trackers-from-earlier-messages"></a>

## Remplir les trackers à partir d'anciens messages

Les trackers ne lisent que les derniers messages. Si tu en actives un dans un long chat, ou si tu ajoutes une barre ou un champ personnalisé, utilise **Backfill Trackers** (rattraper les trackers) pour qu'il lise les messages qu'il a manqués.

Avant de commencer : active les trackers pour ce chat. Un rattrapage envoie beaucoup de requêtes au modèle, regarde donc d'abord le nombre indiqué dans la fenêtre.

1. Ouvre [Agent activity](getting-started.md#agent-activity) et clique sur **Backfill Trackers**, sous **Re-run Trackers** (relancer les trackers).
2. Sous **Trackers**, décoche la case de chaque tracker qui ne doit pas s'exécuter.
3. Sous **Messages**, choisis **Whole chat** (tout le chat), ou **Last messages** (derniers messages) et un nombre. Tout le chat commence au message que tu as marqué avec **Mark as new start** (marquer comme nouveau début), s'il y en a un. Les messages masqués à l'IA sont laissés de côté.
4. Règle **Messages per step** (messages par étape). Les trackers lisent ce nombre de messages à la fois, du plus ancien au plus récent.
5. Vérifie la ligne du bas, par exemple "12 steps, about 12 requests." (12 étapes, environ 12 requêtes), puis clique sur **Start Backfill** (lancer le rattrapage).

La fenêtre indique quels messages les trackers sont en train de lire. Tu peux la fermer et continuer à lire le chat, mais tu ne peux pas envoyer de message avant la fin du rattrapage. Pour la revoir, clique sur **Show Backfill Progress** (afficher la progression) dans Agent activity. À la fin, un message te prévient et les trackers affichent les nouvelles valeurs, enregistrées sur la dernière réponse.

- **Keep values that are already filled in** (garder les valeurs déjà remplies ; activé par défaut) : remplit seulement ce qui est vide ou encore à sa valeur de départ. Désactive cette option pour remplacer les valeurs actuelles. Les [champs verrouillés](#lock-mode) gardent leur valeur dans les deux cas.
- **Messages per step** : de 5 à 100, 20 par défaut. Moins de messages par étape permet de relever plus de détails et convient aux modèles dont la fenêtre de contexte (la quantité de texte qu'un modèle peut lire en une fois) est petite. Plus de messages par étape demande moins de requêtes.

Rien n'est enregistré avant la fin. Si tu cliques sur **Stop** (arrêter), si tu fermes Marinara ou si une étape échoue deux fois, les trackers restent comme ils étaient.

Si ça n'a pas fonctionné : l'erreur indique les messages que les trackers n'ont pas pu lire. Recommence avec moins de **Messages per step**, ou utilise un modèle avec une plus grande fenêtre de contexte pour les agents trackers.

<a id="the-trackers-window"></a>

## La fenêtre Trackers

Sur ordinateur, les trackers utilisent la fenêtre **Trackers** quand le Tracker Panel est désactivé. S'il y a de la place à côté de tes messages, elle s'ouvre à gauche. Sinon, elle commence sous forme d'un petit bouton **Trackers** en haut à gauche du chat. Clique sur le bouton pour l'ouvrir. Un chat avec une disposition enregistrée garde ton agencement.

Déplace la fenêtre par sa barre de titre et redimensionne-la par ses bords. Ses boutons en haut à droite sont :

- **Pin** (épingler) : la garde ouverte quand tu cliques ailleurs. Elle commence épinglée.
- **Lock** (verrouiller) : l'empêche d'être déplacée ou redimensionnée, et fixe son bouton en place. Le bouton ouvre toujours la fenêtre.
- **Close** (fermer) : la réduit au bouton déplaçable **Trackers**.

**Reset View** (réinitialiser la vue) dans Chat Settings efface l'agencement enregistré. Marinara affiche ensuite la fenêtre ou le bouton, selon la place disponible.

Chaque tracker a une section repliable. Clique sur son en-tête pour la réduire à un petit aperçu, puis à nouveau pour l'ouvrir. Marinara mémorise celles que tu as repliées.

Pour donner à un tracker sa propre fenêtre, clique sur le bouton de détachement à côté de sa flèche, ou fais glisser son titre hors de la fenêtre Trackers. La nouvelle fenêtre n'est pas épinglée au départ. Épingle-la pour la garder ouverte. **X** la réduit à un petit bouton portant l'icône du tracker. **World State**, lui, se réduit plutôt en bannière, avec le même lieu, la même date, la même heure, la même météo et la même température que sur téléphone : tu peux donc la faire glisser où tu veux, par exemple en haut au centre du chat. Passe le curseur sur une icône de la bannière pour voir sa valeur. Pour la ranger, clique sur **Put back in Trackers** (la flèche courbe à gauche de **X**) ou fais-la glisser sur la fenêtre Trackers. Chaque chat mémorise quels trackers sont détachés et où.

<a id="the-tracker-panel"></a>

## Le panneau Tracker Panel

Le **Tracker Panel** est un panneau latéral plus grand, avec les mêmes données. Il affiche aussi les portraits et les pensées des personnages.

1. Ouvre **Chat Settings**.
2. Clique sur le bouton **Tracker Panel** (le dé) dans sa barre de titre, à côté de l'épingle et du verrou. Il reste mis en évidence tant que le panneau est activé.
3. Clique à nouveau dessus pour masquer le panneau. Sur ordinateur, les trackers s'affichent alors dans la fenêtre Trackers.

Sur ordinateur, le panneau tient à côté de tes messages, jusqu'à la largeur définie par **Desktop size** (taille sur ordinateur). Quand la fenêtre est trop étroite pour les deux, par exemple quand la barre latérale des chats est ouverte, tes messages et la zone de saisie se rétrécissent un peu. Sur téléphone ou tablette, l'activer ajoute un bouton Tracker Panel que tu peux faire glisser. Appuie dessus pour ouvrir le panneau, et appuie de nouveau pour le fermer. Tant que le panneau ou un autre écran recouvre le chat, les boutons déplaçables du chat sont masqués, puis ils reviennent aux mêmes endroits.

### Personnaliser les champs des trackers

Clique sur l'icône de curseurs (**Open tracker settings**) dans l'en-tête du panneau. Ses boutons changent la structure du tracker :

- **+** passe en mode ajout. La section World gagne **Add world field** (ajouter un champ de monde), et la carte de chaque personnage présent gagne **Add custom field** (ajouter un champ personnalisé). Les noms des champs restent visibles en mode normal.
- L'icône de corbeille passe en mode suppression, où tu retires des champs de monde ou de personnage personnalisés. Retirer un champ retire aussi ses verrouillages.
- L'icône de cadenas passe en mode verrouillage. Les champs personnalisés se verrouillent de la même façon que les champs intégrés.
- L'icône d'œil barré passe en mode masquage. Choisis **Mood**, **Look**, **Outfit** ou **Thoughts** (pensées) sur la carte d'un personnage. Un champ masqué disparaît du Tracker Panel et du HUD, est vidé et reste verrouillé, pour que les agents ne le remplissent pas de nouveau. Repasse en mode masquage pour l'afficher de nouveau, sous forme de champ vide. Pour empêcher le tracker de remplir un champ pour tous les personnages dans tous les chats, désactive-le sous **Character fields** (champs de personnage) dans les réglages de [Character Tracker](../agents/built-in-agents.md#character-tracker).

Les agents mettent à jour les valeurs de tes champs personnalisés. Un agent peut aussi supprimer un champ de monde ou un champ **Custom Tracker** en le nommant sous `removed` dans sa réponse. Pour garder un champ, [verrouille-le](#lock-mode).

<a id="bring-card-changes-into-a-chat"></a>

### Reporter les changements d'une carte dans un chat

Un chat garde ses propres barres et champs personnalisés. Si tu en ajoutes sur une carte, ou si tu changes le maximum ou la couleur d'une barre, un chat déjà commencé reste comme il était. **Sync from card** (synchroniser depuis la carte) le met à jour, sans rien envoyer à un modèle.

1. Clique sur l'icône de curseurs (**Open tracker settings**) dans l'en-tête du Tracker Panel.
2. Clique sur le bouton en forme de carte (**Sync from card**). Un message indique ce qui a été ajouté ou mis à jour.

Le [State Editor](#the-state-editor) a le même bouton. Il n'apparaît que si l'agent **Persona Stats** ou **Character Tracker** est activé dans le chat.

- **Barres du persona** : ajoute les barres que le chat n'a pas, et prend sur la carte le maximum et la couleur des autres. Une valeur au-dessus du nouveau maximum descend jusqu'à lui, et une valeur sous le nouveau minimum remonte jusqu'à lui. Une valeur ou un maximum verrouillé ne change pas.
- **Champs personnalisés du persona** : ajoute ceux qui manquent, depuis la carte et les réglages de l'agent **Persona Stats**.
- **Personnages de la scène** : ajoute les champs personnalisés que leur carte a et qu'ils n'ont pas.

Les valeurs actuelles restent, tout comme les barres et les champs que seul le chat possède.

### Créer un nouveau portrait

La grande carte d'un personnage peut créer un nouveau portrait dès que Character Tracker dispose d'une connexion d'images. Sur une carte compacte, clique sur **Feature character card** (mettre en avant la carte du personnage) pour ouvrir la grande carte. La fenêtre Trackers affiche toujours de grandes cartes. Survole le portrait et clique sur le bouton en forme d'œil pour en créer un à partir de **Look**, ou sur le bouton en forme de chemise pour **Look** et **Outfit**. Le bouton en forme de chemise n'apparaît que si le personnage a une tenue. Pour les fiches de personnage, cela enregistre un portrait propre à la scène sans remplacer l'avatar de la fiche, et tu peux cliquer sur **Revert to card portrait** (revenir au portrait de la fiche), dans le coin supérieur droit, pour revenir au portrait de la fiche. L'ancien portrait reste en place jusqu'à ce que le nouveau soit prêt ; si la création échoue, tu gardes l'ancien. Les personnages actuellement affichés avec un sprite d'expression masquent ces boutons jusqu'à ce que tu désactives **Use expression sprites for tracker portraits** (utiliser les sprites d'expression pour les portraits des trackers) ou qu'aucun sprite correspondant n'existe.

Active **Rewrite portrait prompts with AI** (réécrire les prompts de portrait avec l'IA) dans les réglages de l'agent Character Tracker pour que le modèle de l'Illustrator combine **Look**, **Mood** et la partie de **Outfit** qui couvre le haut du corps en un seul prompt de portrait, avec un champ de prompt modifiable si tu veux ajuster ses instructions.

### Choisir une image toi-même

C'est utile quand tu as déjà une image du personnage, par exemple sur son entrée de lorebook.

1. Clique sur l'image ronde du personnage sur une carte compacte, ou sur le bouton de téléversement dans le coin inférieur droit du portrait d'une grande carte.
2. Choisis d'où vient l'image :
   - **Lorebook** montre les images des entrées des lorebooks que ce chat utilise. Les entrées qui portent le nom du personnage viennent en premier.
   - **Gallery** (galerie) montre les images du chat lui-même, ainsi que les galeries et les sprites de ses personnages et de son persona.
   - **Upload from this device** (téléverser depuis cet appareil) ouvre tes fichiers.
3. Clique sur une image. Elle remplace celle du personnage dans le tracker.

Marinara enregistre une copie, tu peux donc supprimer l'original plus tard. Pour les fiches de personnage, l'image ne s'applique qu'à la scène actuelle, et **Revert to card portrait** ramène celui de la fiche.

Tant qu'un personnage est affiché avec un sprite d'expression, la grande carte n'a pas de bouton de téléversement et ne montre pas l'image que tu as choisie. Désactive **Use expression sprites for tracker portraits** pour l'y voir.

### Réglages du Tracker Panel

Ouvre **Settings → Appearance → Tracker Panel** (Paramètres → Apparence → Panneau des trackers).

| Réglage | Ce qu'il fait |
| --- | --- |
| **Tracker Panel** | Active ou désactive le panneau, comme le bouton en forme de dé. Activé par défaut. Quand il est activé, l'étiquette indique "Shown in the Roleplay HUD". |
| **Dock Tracker Panel to edge** (ancrer le Tracker Panel au bord) | Place le panneau contre le bord de l'écran et empêche les contrôles du chat voisins de le chevaucher. |
| **Use expression sprites for tracker portraits** | Utilise le sprite d'expression actuel d'un personnage au lieu du simple avatar, quand il en existe un. Voir [Sprites de personnage](../characters/sprites.md). |
| **Panel background** (arrière-plan du panneau) | Une couleur ou un dégradé pour le panneau. |
| **Desktop size** | La largeur du panneau : **Compact**, **Standard** ou **Expanded**. |
| **Thought display mode** (mode d'affichage des pensées) | **Docked** ouvre les pensées dans la carte du personnage. **Floating** les ouvre dans une bulle à côté du portrait. |
| **Always show Docked thoughts** (toujours afficher les pensées Docked) | Avec **Docked**, garde visible la pensée de chaque personnage mis en avant, au lieu de la cacher derrière un bouton. |
| **Stat display mode** (mode d'affichage des caractéristiques) | Affiche les caractéristiques sous forme de barres ou de jauges circulaires. |
| **Temperature unit** (unité de température) | **°C** (par défaut) ou **°F**. Cela ne change que l'affichage, pas la valeur enregistrée. |

<a id="the-state-editor"></a>

## Le State Editor

Le **State Editor** affiche toutes les valeurs des trackers du tour en cours dans une seule fenêtre, pour que tu puisses retrouver une valeur et la corriger sans ouvrir chaque tracker. Il fonctionne aussi sur téléphone.

Ouvre-le depuis l'un de ces endroits :

- L'icône de curseurs (**Open tracker settings**) dans l'en-tête du Tracker Panel, puis le bouton **{ }** (**Open in State Editor**).
- Le bouton **{ }** dans la barre de titre de la fenêtre **Trackers**, ou d'un tracker que tu as détaché.
- Sur téléphone, le bouton **{ }** dans les panneaux **World State** et **Player & Tracker**.
- Le lien **Open in State Editor** sous **Tracker Data** dans **Agent Suite**.

Il s'ouvre sur la section du tracker d'où tu viens. World State s'ouvre sur **Scene**, par exemple.

- **Ligne du tour** : sous le champ de recherche. Elle nomme le message et le swipe que tu modifies, par exemple "Editing message #12 · swipe 2 of 3". **Latest** (le plus récent) marque le tour le plus récent. Chaque swipe a son propre état : change donc de swipe d'abord pour en modifier un autre.
- **Sections** : **Scene**, **Present Characters**, **Persona Stats**, **Inventory Tracker**, **Custom Tracker Fields** et **Active Quests**. Sur téléphone, ce sont des pastilles au-dessus de l'éditeur. Un point signale une section modifiée. **Persona Stats** affiche aussi les champs désactivés dans les réglages de l'agent.
- **Sync from card** : apporte dans ce tour les nouvelles barres et les nouveaux champs personnalisés des cartes. Voir [Reporter les changements d'une carte dans un chat](#bring-card-changes-into-a-chat).
- **Recherche** : tape une clé ou une valeur, comme `mood`. Clique sur un résultat pour y aller directement.
- **Fields** (champs) : chaque section s'ouvre en **Fields**, avec des champs pour le texte, les nombres et les valeurs activé/désactivé.
- **No value** (aucune valeur) : un champ vide propose un choix entre **Text** (texte), **Number** (nombre) ou **On/off** (activé/désactivé).
- **Add item** (ajouter un élément) : ajoute une entrée, en copiant celle du dessus.
- **Add** (ajouter) : ajoute un champ nommé à une section, à une carte vide ou aux champs personnalisés d'un personnage.
- **×** : retire une entrée, ou vide une valeur.
- **JSON** : modifie les données brutes. **Format** (mettre en forme) les remet en ordre. Une section au JSON invalide ne peut pas être enregistrée tant que tu ne l'as pas corrigée.
- **Revert** (annuler) : défait tes changements dans une section.

Tu ne peux pas ajouter ici de nouvelles cartes de personnage ou de quête, car c'est l'histoire qui les crée. Tu peux modifier les listes qu'elles contiennent, comme les caractéristiques d'un personnage.

Pour enregistrer :

1. Clique sur **Review changes** (relire les changements) pour voir chaque changement, ligne par ligne.
2. Clique sur **Save changes** (enregistrer les changements). Cela écrit toutes les sections d'un coup dans le tour que tu modifiais.

Tant que tu n'as pas enregistré, tes modifications restent dans la fenêtre. Si tu fermes la fenêtre, Marinara demande confirmation avant de les jeter.

Si ça n'a pas marché : si l'histoire a avancé pendant que tu modifiais, l'éditeur n'écrase pas les nouvelles valeurs. Une nouvelle réponse ou un nouveau swipe, ou une mise à jour d'un tracker sur une section que tu as changée, fait refuser l'enregistrement avec un bouton **Reload** (recharger). **Reload** affiche l'état le plus récent et abandonne tes brouillons.

## Guides associés

- [Référence des agents téléchargeables](../agents/built-in-agents.md)
- [Agents : des aides IA pour tes chats](../agents/agents-overview.md)
- [Couleurs des personnages et Caractéristiques de Roleplay](../characters/colors-and-stats.md) : la section **Game stats** (statistiques de jeu) définit les barres et les attributs avec lesquels un persona ou un personnage commence.
- [Mode Roleplay : premiers pas](getting-started.md)
- [Game Mode : les widgets du HUD](../game/hud-widgets.md)
