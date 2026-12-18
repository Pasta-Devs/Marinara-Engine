# Connecter un chat Conversation à un chat Roleplay ou Game

Relie un chat Conversation à un chat Roleplay ou Game pour que les deux partagent le contexte. Un usage courant : tu mènes une histoire dans un chat et tu en parles hors personnage (OOC) dans un chat Conversation qui reste au courant de l'histoire.

La section **Connected Chats** (chats connectés) de **Chat Settings** (réglages du chat) regroupe deux fonctionnalités différentes. Un lien **Connected Chats** est un à un, et tu le crées à la main. **Cross-Chat Awareness** (conscience entre chats) est un interrupteur qui fonctionne tout seul et permet à un personnage de se souvenir de ses autres chats Conversation.

## Fonctionnement d'un lien

Un lien joint un chat Conversation à un chat Roleplay ou Game. Chaque chat ne peut avoir qu'un seul lien à la fois.

- La Conversation lit automatiquement les messages récents du chat d'histoire lié, à chaque tour, avec sa scène actuelle issue du tracker World State (lieu, heure, date, météo).
- Le chat d'histoire ne lit pas la Conversation en retour. Les personnages font passer des informations dans l'autre sens avec des balises, décrites plus bas.

## Relier une Conversation à un chat Roleplay ou Game

Avant de commencer : prépare les deux chats. Voir [Gérer ta liste de chats](managing-chats.md).

1. Ouvre le chat Conversation, puis **Chat Settings**. Voir [Chat Settings](chat-settings.md).
2. Ouvre la section **Connected Chats**.
3. Clique sur **Link to Roleplay or Game** (relier à un Roleplay ou un Game).
4. Cherche le chat dans le sélecteur, puis clique dessus.

La section affiche alors le nom et le mode du chat lié, avec un petit bouton de déliaison.

Si ça n'a pas marché : seuls les chats qui ne sont pas déjà liés apparaissent dans le sélecteur. Délie d'abord l'autre chat.

Pour partir d'un chat Game, ouvre **Chat Settings → Connected Chats** dans ce chat, clique sur **Link to Conversation** (relier à une Conversation) et choisis la Conversation. Un chat Roleplay n'a pas de bouton de liaison. Il affiche le lien une fois celui-ci créé : crée-le donc du côté Conversation.

### Supprimer un lien

Ouvre **Chat Settings → Connected Chats** et clique sur le bouton de déliaison (libellé **Disconnect**). Cela efface aussi les influences en attente et les notes enregistrées rattachées au lien. Supprimer un chat le déconnecte également.

<a id="follow-roleplay-time"></a>

## Suivre le temps du Roleplay

**Follow roleplay time** (suivre le temps du Roleplay) est un interrupteur de la section **Connected Chats** d'une Conversation liée à un chat Roleplay ou Game. Une Conversation qu'un personnage Roleplay a ouverte avec un message privé l'affiche aussi, et suit alors ce Roleplay. Il est désactivé par défaut, si bien qu'un lien utilisé pour parler hors personnage continue de fonctionner comme avant.

Quand il est activé, ton temps passé avec les personnages du chat lié compte comme du temps passé avec eux dans la Conversation :

- Les messages autonomes attendent pendant que tu joues dans le chat lié. Un nouveau tour là-bas met fin à une série de messages de relance en cours, comme le ferait une réponse dans la Conversation. Les délais, les temps d'attente et la limite quotidienne ne changent pas.
- Les messages autonomes ne disent plus aux personnages que tu es resté silencieux ou absent.
- **Last contact** sur la carte de présence compte les messages des personnages dans le chat lié.
- Le lien fait partie de l'histoire. Voir [Quand le lien fait partie de l'histoire](#when-the-link-is-part-of-the-story).

<a id="when-the-link-is-part-of-the-story"></a>

## Quand le lien fait partie de l'histoire

Un lien entre une Conversation et un Roleplay fait partie de l'histoire quand **Follow roleplay time** est activé dans la Conversation, ou quand **Allow character DMs** est activé dans le Roleplay. La Conversation devient alors un échange de messages texte entre toi et les personnages de l'histoire, et non un chat sur l'histoire vu de l'extérieur :

- Le Roleplay reçoit ce que la Conversation lui transmet sous forme de messages texte que les personnages connaissent, et non de notes hors personnage.
- Le Roleplay ne propose plus la balise `<ooc>` à ses personnages.
- Les personnages de la Conversation apprennent que leurs messages texte font partie de l'histoire quand ils transmettent quelque chose avec `<influence>`.

Un chat privé qu'un Roleplay a ouvert (voir [Écrire à un personnage depuis l'histoire](#text-a-character-from-the-story)) fait toujours partie de l'histoire.

<a id="what-the-other-chat-knows"></a>

## Ce que sait l'autre chat

Une Conversation liée, ou un chat privé ouvert depuis un Roleplay, lit les 20 derniers messages du Roleplay avant chaque réponse. Elle les lit comme des événements : le texte du narrateur, avec les messages texte que le narrateur a envoyés intégrés dedans, et des lignes comme "Ylli texted Raven privately" pour les cartes. La narration de l'histoire parvient à chacun de ces chats. Un message texte, une réponse ou ce qui a été transmis n'arrive que dans un chat où l'un de ses personnages l'a envoyé ou reçu : un message privé à Raven n'apparaît donc jamais dans un chat de groupe où Raven n'est pas. **Peek Prompt** montre le même texte que celui que reçoit la réponse.

## Cross-Chat Awareness

**Cross-Chat Awareness** est un interrupteur de la section **Connected Chats** d'un chat Conversation. Sa description indique "Characters know what happens in their other chats". Quand un personnage est présent dans plusieurs chats Conversation, il peut se souvenir de ce qui s'est passé dans les autres et en parler. Marinara rapproche ces chats par personnage partagé, pas par utilisateur partagé. L'interrupteur est activé par défaut et ne demande aucun lien.

Chaque ligne indique qui a parlé. Une réponse dans un chat de groupe en mode Merged est découpée en une ligne par personnage, une carte **From** venant d'un Roleplay se lit comme ce que l'histoire a dit, et ce qu'une réponse a transmis avec `<influence>` se lit comme transmis. Les messages masqués à un personnage restent masqués pour ce personnage dans ses autres chats aussi.

## Faire passer des informations dans le lien

Les personnages écrivent ces balises dans leurs messages. Tu n'as rien à faire. C'est ainsi que les deux chats communiquent.

| Balise | Ce qu'elle fait |
| --- | --- |
| `<influence>` | Une orientation ponctuelle de la Conversation vers le chat d'histoire lié, ou d'un chat privé vers le Roleplay qui l'a ouvert. La prochaine réponse de l'histoire l'utilise. Un Roleplay la garde dans l'historique de cette réponse, donc les tours suivants la connaissent encore ; si tu régénères cette réponse, elle l'utilise de nouveau, et si la réponse échoue, la suivante la reçoit. Un Game l'utilise une seule fois, au début de la réponse suivante. |
| `<note>` | Enregistre un fait durable de la Conversation, ou d'un chat privé, dans le chat d'histoire. Il reste dans le prompt (le texte que Marinara envoie à l'IA) du chat d'histoire à chaque tour, jusqu'à ce que tu l'effaces. |
| `<ooc>` | Permet à un personnage Roleplay de sortir de l'histoire et de répondre à la Conversation liée. Marinara y publie le texte. |

<a id="seeing-what-crossed-the-link"></a>

### Voir ce qui a traversé le lien

Des cartes montrent ce qui est passé d'un chat à l'autre. Chacune a un bouton **Open chat** (ouvrir le chat) vers l'autre chat, et un texte long a **Show all** (tout afficher). Quand l'autre chat est supprimé, la carte reste comme trace, sans le bouton.

- **Text from Raven**, dans une réponse Roleplay : un message privé envoyé par le narrateur, avec l'image de Raven, affiché là où il a été écrit dans l'histoire.
- **From** et le nom du Roleplay, au-dessus d'un message privé dans la Conversation : le message du Roleplay auquel répond le message privé.
- **Passed to** et le nom du Roleplay, sous une réponse de la Conversation : ce que cette réponse a transmis avec `<influence>`.
- **You texted Raven**, dans le Roleplay d'où tu l'as envoyé : un message texte envoyé depuis l'histoire avec **Text a character** ou `/dm`. Il indique **privately** pour un chat privé, ou nomme le chat où il est allé.
- **Text from Raven**, dans le Roleplay après ton message : la première réponse de Raven. Régénérer cette réponse met la carte à jour.
- **Texted from** et le nom du Roleplay, au-dessus de ce message texte dans la Conversation : l'endroit d'où tu l'as envoyé, avec **Open chat** pour y retourner.
- **From your texts with Raven**, dans le Roleplay juste après la dernière réponse du narrateur : ce que la Conversation a transmis. Un chat de groupe en mode Merged est nommé à la place du personnage qui a répondu. La carte apparaît dès l'envoi. Ta prochaine réponse Roleplay l'utilise et voit les derniers messages texte qui y ont mené, jusqu'au message privé de Raven quand la Conversation répond à un message privé.

<a id="text-a-character-from-the-story"></a>

### Écrire à un personnage depuis l'histoire

Pour écrire à un personnage sans quitter le Roleplay, ouvre le menu plus à côté de la zone de message et choisis **Text a character** (écrire à un personnage), ou tape `/dm`. Choisis la personne à qui tu écris et rédige le message. Avec une Conversation liée, la liste commence aussi par **Everyone in the linked chat** (tout le monde dans le chat lié) : le message arrive comme un message normal et le groupe répond comme d'habitude. Quand tu choisis un personnage et que le chat lié en compte plusieurs, le message commence par `@Name`, pour que ce personnage réponde. Avec une Conversation liée, **Send to** (envoyer à) te laisse choisir **Linked chat** (chat lié) ou **Private chat** (chat privé). Sans lien, ou quand ce personnage n'est pas dans le chat lié, le message va dans un chat privé avec lui, que Marinara crée la première fois.

- Le message arrive comme ton message dans ce chat, sous une carte **From** avec le nom du Roleplay et l'endroit où en est l'histoire.
- Le personnage répond tout de suite, même si son emploi du temps indique qu'il est occupé ou hors ligne. L'histoire suit son propre temps, donc la réponse laisse de côté l'emploi du temps en temps réel du personnage et le statut qu'il définit. Si tu le mets en **Offline** avec `/status`, il répond aussi, comme s'il avait regardé son téléphone. Dans une Conversation de groupe, le personnage que tu as choisi répond : le `@Name` oriente le groupe vers lui. Un message à **Everyone in the linked chat** fait répondre les intervenants habituels.
- Le Roleplay ne répond pas. Il affiche une carte **You texted**, et le narrateur lit le message à son prochain tour.
- La première réponse du personnage revient dans le Roleplay sous forme de carte **Text from**. Tant qu'elle n'est pas revenue, on dit au narrateur, pour ses deux réponses suivantes, que le personnage n'a pas encore répondu, pour qu'il n'écrive pas la réponse lui-même.
- Un chat privé lit les messages récents et la scène du Roleplay comme une Conversation liée. Ses personnages peuvent renvoyer des choses à ce Roleplay avec `<influence>` et `<note>`, et seulement à celui-là, avec les mêmes cartes qu'un chat lié.
- Supprimer la carte **You texted** supprime le message dans le chat, et supprimer le message supprime la carte. La réponse du personnage et la carte **From** restent, mais la carte **Text from** de la réponse disparaît aussi. Supprimer la réponse supprime sa carte **Text from** ; supprimer cette carte laisse la réponse.

```text
/dm Raven "Running late, save me the window seat."
/dm private Raven Just between us.
/dm group Who wants to come hang out?
```

Avec `group`, le message va à tout le monde dans le chat lié, sans qu'aucun personnage soit choisi.

### Conversation Notes

Les faits enregistrés avec `<note>` apparaissent dans une section **Conversation Notes** (notes de la Conversation) de la fenêtre **Chat Settings** du chat d'histoire. Chaque note a son bouton de suppression. **Clear all notes** (tout effacer) les supprime toutes après ta confirmation, et l'opération est irréversible. Sans note, la section indique que les notes encadrées par une balise `<note>` apparaîtront à cet endroit.

<a id="switching-between-connected-chats"></a>

## Passer d'un chat connecté à l'autre

Une fois le lien en place, un bouton **Connected chat** (chat connecté), avec une icône en double flèche, apparaît dans les deux chats. Sur ordinateur, il se trouve d'abord en haut à droite, et tu peux le faire glisser. Sur téléphone, ouvre le menu à trois points **Chat tools** (outils du chat), ouvre **Connected chat**, puis choisis **Switch to** (passer à) et le nom de l'autre chat.

Pour garder la commande dans Chat Settings, choisis **Put back in Chat Settings** (remettre dans Chat Settings). Elle apparaît alors comme une section **Connected chat** à part entière. Utilise le bouton de détachement de cette section pour en refaire une fenêtre séparée.

## Les autres réglages de cette section

- **Discord webhook URL** : un champ sans étiquette, avec seulement un texte indicatif qui commence par `https://discord.com/api/webhooks/`. Colle l'URL d'un webhook pour recopier les messages du chat dans un salon Discord. Cette fonctionnalité a son propre guide.
- **Allow Noodle references** (autoriser les références Noodle) : permet à la timeline Noodle de récupérer les messages récents de ce chat. Désactivé par défaut, ce réglage n'apparaît que si Noodle est installé.
- **Allow character DMs** (autoriser les messages privés des personnages), côté Roleplay : permet à un personnage Roleplay de t'ouvrir un nouveau message privé en mode Conversation depuis l'histoire. Désactivé par défaut, ce réglage fonctionne même sans lien. Si le Roleplay est lié à une Conversation et que le personnage en fait partie, le message arrive là-bas à la place ; un personnage qui n'en fait pas partie t'écrit dans un chat privé. Au-dessus du message, une carte **From** avec le nom du Roleplay montre le message du Roleplay auquel il répond. Le personnage lit cette carte comme un contexte venu de l'histoire, et non comme quelque chose que tu aurais écrit dans le message privé. La réponse du Roleplay affiche une carte **Text from** à l'endroit où le message privé a été envoyé, et le narrateur s'en souvient aux tours suivants. Le narrateur peut aussi envoyer un message privé à un chat privé avec ce personnage plutôt qu'au chat lié.

Pendant que tu réponds au message privé d'un personnage, la Conversation apprend qu'il s'agit d'échanger des messages texte et que rencontrer ce personnage en personne se poursuit dans le Roleplay. Elle le transmet avec `<influence>` quand cette balise est activée, au lieu de lancer une scène avec `[scene]`. Les projets avec d'autres personnages du même chat peuvent encore lancer une scène.
