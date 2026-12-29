# Connecter un chat Conversation à un chat Roleplay ou Game

Relie un chat Conversation à un chat Roleplay ou Game pour que les deux partagent le contexte. Avec un Roleplay, tu choisis ce qu'est la Conversation : un endroit pour parler de l'histoire hors personnage (OOC), ou tes messages texte avec les personnages à l'intérieur de l'histoire.

La section **Chats connectés** des **Réglages du chat** contient deux fonctionnalités distinctes. Un lien **Chats connectés** relie deux chats, et tu le crées à la main. **Conscience entre chats** n'a pas besoin de lien : elle permet à un personnage de se souvenir de ses autres chats Conversation. Voir [Conscience entre chats](#cross-chat-awareness).

## Fonctionnement d'un lien

Un lien joint un chat Conversation à un chat Roleplay ou Game. Chaque chat ne peut avoir qu'un seul lien à la fois.

- La Conversation lit automatiquement les messages récents du chat d'histoire lié, à chaque tour, avec sa scène actuelle issue du tracker World State (lieu, heure, date, météo). Pour un Roleplay, [Détails de l'histoire](#story-details) partage aussi des informations sur les personnages et permet de masquer à la fois la scène et les personnages.
- Les personnages transmettent des informations dans l'autre sens avec des commandes. Voir [Transmettre des informations par le lien](#passing-information-across-the-link). Quand le lien fait partie de l'histoire d'un Roleplay, tes nouveaux messages rejoignent aussi cette histoire. Sinon, le chat de l'histoire ne lit pas la Conversation en retour.

## Relier une Conversation à un chat Roleplay ou Game

Avant de commencer : prépare les deux chats. Voir [Gérer ta liste de chats](managing-chats.md).

1. Ouvre le chat Conversation, puis **Chat Settings**. Voir [Chat Settings](chat-settings.md).
2. Ouvre la section **Connected Chats**.
3. Clique sur **Link to Roleplay or Game** (relier à un Roleplay ou un Game).
4. Cherche le chat dans le sélecteur, puis clique dessus.

La section affiche alors le nom et le mode du chat lié, avec un petit bouton de déliaison. Clique sur le nom pour ouvrir ce chat. Pour un Roleplay, elle demande aussi [ce qu'est la Conversation](#out-of-character-or-part-of-the-story).

Si ça n'a pas marché : seuls les chats qui ne sont pas déjà liés apparaissent dans le sélecteur. Délie d'abord l'autre chat.

Pour partir plutôt du chat Roleplay ou Game, ouvre **Chat Settings → Connected Chats** dans ce chat, clique sur **Link to Conversation** (relier à une Conversation) et choisis la Conversation.

### Supprimer un lien

Ouvre **Chat Settings → Connected Chats** et clique sur le bouton de déliaison (libellé **Disconnect**). Cela efface aussi les influences en attente et les notes enregistrées rattachées au lien. Supprimer un chat le déconnecte également.

<a id="out-of-character-or-part-of-the-story"></a>

## Hors personnage ou partie de l'histoire

Sous le chat lié, **Connected Chats** affiche l'option **The Conversation is** (la Conversation est). Le choix est le même dans les réglages des deux chats, tu peux donc le changer depuis l'un ou l'autre :

- **Out of character** (hors personnage) : tu parles du roleplay de l'extérieur. L'histoire et la Conversation restent séparées : ce que tu y écris ne fait pas partie de l'histoire, et les messages entre toi et un personnage vont dans des chats privés. Un nouveau lien commence ainsi.
- **Part of the story** (partie de l'histoire) : toi et les personnages, vous vous envoyez des messages texte dans la Conversation, à l'intérieur du roleplay. Voir [Quand le lien fait partie de l'histoire](#when-the-link-is-part-of-the-story).

Tu peux changer à tout moment. Ce qui a été dit pendant que la Conversation était hors personnage reste en dehors de l'histoire après le changement.

Certains liens démarrent autrement ou n'offrent pas de choix :

- Si tu lies un chat privé au Roleplay qui l'a ouvert, ce chat reste partie intégrante de l'histoire, comme auparavant.
- Un lien avec un Game n'offre pas ce choix, pas plus qu'une scène en cours.

<a id="time-together"></a>

## Temps passé ensemble

**Temps passé ensemble** est un interrupteur de la section **Connected Chats** d'une Conversation liée à un Roleplay ou à un Game. Un chat privé ouvert depuis un Roleplay l'affiche aussi et compte alors le temps passé dans ce Roleplay. L'interrupteur est désactivé par défaut.

Quand il est activé, ton temps passé avec les personnages du chat lié compte comme du temps passé avec eux dans la Conversation :

- Les messages autonomes attendent pendant que tu joues dans le chat lié. Un nouveau tour là-bas met fin à une série de messages de relance en cours, comme le ferait une réponse dans la Conversation. Les délais, les temps d'attente et la limite quotidienne ne changent pas.
- Les messages autonomes ne disent pas aux personnages que tu es resté silencieux ou absent.
- **Last contact** sur la carte de présence compte les messages des personnages dans le chat lié.

Il fonctionne de la même façon, que la Conversation soit hors personnage ou qu'elle fasse partie de l'histoire.

<a id="when-the-link-is-part-of-the-story"></a>

## Quand le lien fait partie de l'histoire

La Conversation devient alors un échange de messages texte entre toi et les personnages de l'histoire, et non une discussion sur l'histoire menée de l'extérieur :

- Le Roleplay reçoit ce que la Conversation lui transmet sous forme de messages texte que les personnages connaissent, et non de notes hors personnage.
- Le Roleplay ne propose pas la balise `<ooc>` à ses personnages.
- Un message privé du Roleplay, celui du narrateur ou le tien avec `/dm`, attache les deux chats l'un à l'autre pour un temps. Cela dure jusqu'à 8 échanges, un échange étant ton message et les réponses qu'il reçoit. Dès que le chat transmet quelque chose avec `[influence]`, ou que tu écris de nouveau dans le Roleplay, cela se termine après 2 échanges de plus. Chaque `[influence]` suivant ramène le nombre d'échanges restants à 2, sans jamais dépasser 8 échanges au total. Le message privé suivant le relance.
- Pendant ce temps, les personnages de la Conversation suivent le temps de l'histoire : l'heure et la date du tracker World State du Roleplay, ou ce que montrent ses derniers messages. L'horloge réelle et les emplois du temps des personnages pour aujourd'hui restent hors du prompt (le texte que Marinara envoie à l'IA). Un personnage occupé ou hors ligne d'après son emploi du temps répond à ton message sans attente. Un statut que tu définis toi-même reste pris en compte. Quand les deux chats ne sont plus attachés l'un à l'autre, le prompt utilise de nouveau l'heure réelle et les emplois du temps. Les heures des messages du chat, la présence et les messages autonomes restent toujours en temps réel.
- Une horloge à côté du nom du personnage, en haut de la Conversation, indique que ton prochain message suit le temps de l'histoire. Sélectionne le nom pour voir quelle heure il est là-bas et pour combien d'échanges encore.
- Les messages texte que vous échangez pendant ce temps rejoignent l'historique du Roleplay à ton prochain tour là-bas, sous forme de carte **Texts with**. Ce dont vous parlez ensuite reste dans la Conversation. Voir [Les messages texte rejoignent l'histoire](#texts-join-the-story).
- Les personnages de la Conversation apprennent que leurs messages texte font partie de l'histoire, et sont encouragés à transmettre avec `[influence]` ce qui y compte.

Un chat privé qu'un Roleplay a ouvert (voir [Écrire à un personnage depuis l'histoire](#text-a-character-from-the-story)) fait toujours partie de l'histoire.

<a id="what-the-other-chat-knows"></a>

## Ce que sait l'autre chat

Une Conversation liée, ou un chat privé ouvert depuis un Roleplay, lit les 20 derniers messages du Roleplay avant chaque réponse. Marinara les présente comme des événements : le texte du narrateur, avec les messages texte que le narrateur a envoyés intégrés dedans, et des lignes comme "Ylli texted Raven privately" pour les cartes. La narration de l'histoire parvient à chacun de ces chats. Un message texte, une réponse ou ce qui a été transmis n'arrive que dans un chat où l'un de ses personnages l'a envoyé ou reçu : un message privé à Raven n'apparaît donc jamais dans un chat de groupe où Raven n'est pas. **Peek Prompt** montre le même texte que celui utilisé pour générer la réponse.

<a id="story-details"></a>

### Détails de l'histoire

Tu trouveras l'interrupteur **Story details** (détails de l'histoire) dans la section **Connected Chats** des deux chats liés et de tout chat privé ouvert depuis un Roleplay. Il est activé par défaut. Tant qu'il reste activé, la Conversation dispose des informations suivantes.

- **La scène** comprend le lieu, l'heure, la date et la météo que le tracker World State indique dans le Roleplay.
- **Les personnages** apparaissent tels que le [Character Tracker](../agents/built-in-agents.md#character-tracker) du Roleplay les a enregistrés la dernière fois. Il indique leur humeur, leur tenue, s'ils sont dans la scène et où ils s'y trouvent. Pour les absents, il précise où et quand ils sont apparus pour la dernière fois dans l'histoire.
- **Les pensées et les objectifs** restent propres à chaque personnage dans un chat à deux ou un groupe où chacun répond séparément (**Individuel**). Chaque personnage ne reçoit que les siens. Dans un groupe en mode **Grouped** (groupé), une seule réponse est rédigée pour tout le monde. Le prompt contient donc les pensées et les objectifs de chacun, avec son nom. Quand tu régénères l'un de tes propres messages, le prompt ne contient ni les pensées ni les objectifs d'aucun personnage.

Dans une Conversation hors personnage, Marinara précise que toutes ces informations appartiennent à l'histoire. Les personnages savent donc ce que la personne qu'ils incarnent y porte, ressent et pense.

Si tu désactives **Détails de l'histoire**, la Conversation ne reçoit plus ces détails, même si tu la lies plus tard à un autre Roleplay. Elle sait toujours ce qui s'est passé dans le Roleplay. Elle continue aussi à suivre le temps de l'histoire quand elle répond à un message privé.

L'objectif vient d'un champ personnalisé nommé **Goal** ou **Goals** sur la fiche du personnage dans le tracker. Pour le lieu et l'heure, il faut le tracker World State.

Aucun tracker ne tourne dans la Conversation et Marinara n'envoie aucune requête supplémentaire. Les champs que tu masques sur une fiche du tracker ou que tu désactives dans les réglages du Character Tracker restent exclus. Si le Character Tracker est désactivé dans le Roleplay, la Conversation reçoit uniquement la scène. Un lien avec un Game ne propose pas cet interrupteur.

### Cross-Chat Awareness

Sans aucun lien, une Conversation peut aussi connaître les autres chats de ses personnages. **Conscience entre chats** est un interrupteur de la section **Connected Chats** d'un chat Conversation. Sa description indique "Characters know what happens in their other chats". Quand un personnage est présent dans plusieurs chats Conversation, il peut se souvenir de ce qui s'est passé dans les autres et en parler. Marinara rapproche ces chats par personnage partagé, pas par utilisateur partagé. L'interrupteur est activé par défaut.

Dans le prompt, chaque ligne venant d'un autre chat indique qui a parlé. Une réponse dans un chat de groupe en mode **Grouped** est découpée en une ligne par personnage, une carte **From** venant d'un Roleplay est présentée comme un événement de l'histoire, et ce qu'une réponse a transmis avec `[influence]` est signalé comme une information transmise. Les messages masqués à un personnage restent masqués pour ce personnage dans ses autres chats aussi.

<a id="passing-information-across-the-link"></a>

## Faire passer des informations dans le lien

Les personnages écrivent ces commandes dans leurs messages, et Marinara les retire du texte que tu vois. Tu n'as rien à faire. Les balises `<influence>` et `<note>` fonctionnent aussi.

| Commande | Ce qu'elle fait |
| --- | --- |
| `[influence]` | Une orientation ponctuelle de la Conversation vers le chat d'histoire lié, ou d'un chat privé vers le Roleplay qui l'a ouvert. La prochaine réponse de l'histoire l'utilise. Un Roleplay la garde dans l'historique de cette réponse, pour qu'elle reste connue aux tours suivants. Quand le lien fait partie de l'histoire, l'historique précise aussi si elle venait de messages texte privés ou d'un chat de groupe. Si tu régénères cette réponse, elle l'utilise de nouveau, et si la réponse échoue, la suivante la reçoit. Un Game l'utilise une seule fois, pour la réponse suivante. |
| `[note]` | Enregistre un fait durable de la Conversation, ou d'un chat privé, dans le chat d'histoire. Il reste dans le prompt du chat d'histoire à chaque tour, jusqu'à ce que tu l'effaces. |
| `<ooc>` | Permet à un personnage Roleplay de sortir de l'histoire et de répondre à la Conversation liée. Marinara y publie le texte. |

### Conversation Notes

Les faits enregistrés avec `[note]` apparaissent dans une section **Conversation Notes** (notes de la Conversation) de la fenêtre **Chat Settings** du chat d'histoire. Chaque note a son bouton de suppression. **Clear all notes** (tout effacer) les supprime toutes après ta confirmation, et l'opération est irréversible. Sans note, la section indique que les notes enregistrées avec `[note]` apparaîtront à cet endroit.

<a id="texts-join-the-story"></a>

### Les messages texte rejoignent l'histoire

Quand le lien fait partie de l'histoire, et dans tout chat privé qu'un Roleplay a ouvert, les messages texte qui suivent un message privé comptent comme des événements de cette histoire, [aussi longtemps que les deux chats restent attachés l'un à l'autre](#when-the-link-is-part-of-the-story). Ton prochain tour dans le Roleplay ajoute d'abord les nouveaux à son historique :

- Chaque chat reçoit une carte, au-dessus de ton message : **Texts with Raven**, **Private texts with Raven** pour un chat privé, ou **Texts in** et le nom du chat pour un groupe. Si des messages texte attendent dans plusieurs chats, ils arrivent tous en même temps. Le narrateur lit les messages texte mot pour mot, et les résumés et les souvenirs les incluent comme le reste de l'histoire. Cela ne demande aucune requête supplémentaire au modèle.
- Une carte contient les 20 messages les plus récents depuis le dernier tour et indique combien de messages plus anciens elle a laissés de côté. Les messages longs sont raccourcis.
- Les autres messages ne sont pas ajoutés à l'histoire. Quand un personnage en transmet quelque chose avec `[influence]`, ton message et les réponses qu'il a reçues sont aussi ajoutés, et rien d'autre. Cela fonctionne aussi si tu as joué un tour dans le Roleplay entre ton message et cette réponse.
- La première fois, seuls les messages texte plus récents que la dernière réponse du Roleplay sont ajoutés, pour qu'un vieux chat ne remplisse pas l'histoire.
- Les messages texte que l'histoire montre déjà ne sont pas ajoutés une deuxième fois : un message privé envoyé par le narrateur, un message que tu as envoyé avec `/dm` et sa réponse **Text from**. Les messages masqués à l'IA, ou à l'un des personnages du Roleplay, ne sont pas ajoutés.
- La carte garde les messages texte tels qu'ils étaient. Modifier ou supprimer ensuite un message dans le chat ne la change pas. Tu peux supprimer la carte, et ces messages texte ne sont pas ajoutés de nouveau.
- Régénérer ou poursuivre une réponse n'ajoute rien ; les nouveaux messages texte sont ajoutés à ton prochain tour. Les scènes et les salons hébergés n'ont pas de carte.

Un lien utilisé pour parler hors personnage n'ajoute aucun message texte à l'histoire.

<a id="seeing-what-crossed-the-link"></a>

### Voir ce qui a traversé le lien

Des cartes montrent ce qui est passé d'un chat à l'autre. Chacune a un bouton **Open chat** (ouvrir le chat) vers l'autre chat, et un texte long a **Tout afficher**. Quand l'autre chat est supprimé, la carte reste comme trace, sans le bouton.

- **Text from Raven**, dans une réponse Roleplay : un message privé envoyé par le narrateur, avec l'image de Raven, affiché là où il a été écrit dans l'histoire. La carte nomme le chat quand c'est un groupe (**Text from Raven in GalChat**) et indique **Private text from Raven** quand il est allé dans un chat privé.
- **From** et le nom du Roleplay, au-dessus d'un message privé dans la Conversation : le message du Roleplay auquel répond le message privé.
- **Passed to** et le nom du Roleplay, sous une réponse de la Conversation : ce que cette réponse a transmis avec `[influence]`.
- **You texted Raven**, dans le Roleplay d'où tu l'as envoyé : un message texte envoyé depuis l'histoire avec **Text a character** ou `/dm`. Il indique **privately** pour un chat privé, ou nomme le chat où il est allé.
- **Text from Raven**, dans le Roleplay après ton message : la première réponse de Raven, intitulée de la même façon. Régénérer cette réponse met la carte à jour.
- **Texted from** et le nom du Roleplay, au-dessus de ce message texte dans la Conversation : l'endroit d'où tu l'as envoyé, avec **Open chat** pour y retourner.
- **From your texts with Raven**, dans le Roleplay juste après la dernière réponse du narrateur : ce que la Conversation a transmis. Un chat de groupe en mode **Grouped** est nommé à la place du personnage qui a répondu. La carte apparaît dès que la Conversation transmet l'information. Ta prochaine réponse Roleplay l'utilise.
- **Texts with Raven**, dans le Roleplay au-dessus de ton message : les nouveaux messages texte de ce chat. Voir [Les messages texte rejoignent l'histoire](#texts-join-the-story).

<a id="text-a-character-from-the-story"></a>

## Envoyer un message à un personnage depuis l'histoire

Pour écrire à un personnage sans quitter le Roleplay, ouvre le menu plus à côté de la zone de message et choisis **Text a character** (écrire à un personnage), ou tape `/dm`. Choisis la personne à qui tu écris et rédige le message. Avec une Conversation liée, la liste commence aussi par **Everyone in the linked chat** (tout le monde dans le chat lié) : le message arrive comme un message normal et le groupe répond comme d'habitude. Quand tu choisis un personnage et que le chat lié en compte plusieurs, le message commence par `@Name`, pour que ce personnage réponde. **Send to** (envoyer à) te laisse choisir **Chat lié** ou **Private chat** (chat privé). Sans Conversation liée, ou quand ce personnage n'y est pas, le message va dans un chat privé avec lui, que Marinara crée la première fois.

Quand la Conversation liée est [hors personnage](#out-of-character-or-part-of-the-story), un message à un seul personnage va toujours dans le chat privé, et il n'y a pas de **Send to**. Un message à **Everyone in the linked chat** est alors un message hors personnage ordinaire : le groupe y répond comme d'habitude, le Roleplay n'affiche aucune carte et le narrateur ne le lit pas.

Pour tout autre message :

- Le message arrive comme ton message dans ce chat, sous une carte **From** avec le nom du Roleplay et l'endroit où en est l'histoire.
- Le personnage répond tout de suite, même si son emploi du temps indique qu'il est occupé ou hors ligne. L'histoire suit son propre temps, donc la réponse laisse de côté l'emploi du temps en temps réel du personnage et le statut qu'il définit. Si tu le mets en **Hors ligne** avec `/status`, il répond aussi, comme s'il avait regardé son téléphone. Dans une Conversation de groupe, le personnage que tu as choisi répond : le `@Name` oriente le groupe vers lui. Un message à **Everyone in the linked chat** fait répondre les intervenants habituels.
- Le Roleplay ne répond pas. Il affiche une carte **You texted**, et le narrateur lit le message à son prochain tour.
- La première réponse du personnage revient dans le Roleplay sous forme de carte **Text from**. Tant qu'elle n'est pas revenue, on dit au narrateur, pour ses deux réponses suivantes, que le personnage n'a pas encore répondu, pour qu'il n'écrive pas la réponse lui-même.
- Un chat privé lit les messages récents et la scène du Roleplay comme une Conversation liée. Ses personnages peuvent renvoyer des informations à ce Roleplay avec `[influence]` et `[note]`, et seulement à celui-là, avec les mêmes cartes qu'un chat lié. Les messages texte suivants de ce chat rejoignent l'histoire à ton prochain tour.
- Supprimer la carte **You texted** supprime le message dans le chat, et supprimer le message supprime la carte. La réponse du personnage et la carte **From** restent, mais la carte **Text from** de la réponse disparaît aussi. Supprimer la réponse supprime sa carte **Text from** ; supprimer cette carte laisse la réponse.

```text
/dm Raven "Running late, save me the window seat."
/dm private Raven Just between us.
/dm group Who wants to come hang out?
```

Avec `group`, le message va à tout le monde dans le chat lié, sans qu'aucun personnage soit choisi. Quand ce chat est hors personnage, le message y est un message ordinaire et ne fait pas partie de l'histoire.

<a id="switching-between-connected-chats"></a>

## Passer d'un chat connecté à l'autre

Une fois le lien en place, un bouton **Connected chat** (chat connecté), avec une icône en double flèche, apparaît dans les deux chats. Sur ordinateur, il se trouve d'abord en haut à droite, et tu peux le faire glisser. Sur téléphone, ouvre le menu à trois points **Chat tools** (outils du chat), ouvre **Connected chat**, puis choisis **Switch to** (passer à) et le nom de l'autre chat.

Pour garder la commande dans Chat Settings, choisis **Put back in Chat Settings** (remettre dans Chat Settings). Elle apparaît alors comme une section **Connected chat** à part entière. Utilise le bouton de détachement de cette section pour en refaire une fenêtre séparée.

## Les autres réglages de cette section

- **Discord Mirror** : un champ dont l'espace réservé commence par `https://discord.com/api/webhooks/`. Colle une URL de webhook pour reproduire les messages du chat dans un salon Discord. Voir [Miroir des messages Discord](../integrations/discord-mirror.md).
- **Allow Noodle references** (autoriser les références Noodle) : permet à la timeline Noodle de récupérer les messages récents de ce chat. Désactivé par défaut, ce réglage n'apparaît que si Noodle est installé.
- **Allow character DMs** (autoriser les messages privés des personnages), côté Roleplay : permet à un personnage Roleplay de t'ouvrir un nouveau message privé en mode Conversation depuis l'histoire. Désactivé par défaut, ce réglage fonctionne même sans lien. Si le Roleplay est lié à une Conversation qui fait partie de l'histoire et que le personnage est dans cette Conversation, le message arrive là-bas à la place. Tous les autres personnages t'écrivent dans un chat privé. Au-dessus du message, une carte **From** avec le nom du Roleplay montre le message du Roleplay auquel il répond. Le personnage lit cette carte comme un contexte venu de l'histoire, et non comme quelque chose que tu aurais écrit dans le message privé. La réponse du Roleplay affiche une carte **Text from** à l'endroit où le message privé a été envoyé, et le narrateur s'en souvient aux tours suivants. Le narrateur peut aussi envoyer un message privé à un chat privé avec ce personnage plutôt qu'au chat lié.

Pendant que tu réponds au message privé d'un personnage, la Conversation apprend qu'il s'agit d'échanger des messages texte et que rencontrer ce personnage en personne se poursuit dans le Roleplay. Le personnage transmet le résultat de ces échanges avec `[influence]` quand cette commande est activée, au lieu de lancer une scène avec `[scene]`. Les projets avec d'autres personnages du même chat peuvent encore lancer une scène.

## Guides associés

- [Mode Conversation : premiers pas](../conversation/getting-started.md) : messages autonomes et emplois du temps.
- [Mode Roleplay : premiers pas](../roleplay/getting-started.md) : le côté histoire d'un lien.
- [Peek Prompt : voir ce que l'IA a reçu](peek-prompt.md) : voir ce qu'un chat a lu de l'autre.
- [Référence des commandes slash](slash-commands.md) : `/dm` et les autres commandes.
