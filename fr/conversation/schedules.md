# Emplois du temps des personnages et messages autonomes

Les messages autonomes sont des messages qu'un personnage t'envoie en premier, après que tu es resté silencieux un moment. Un emploi du temps est le plan hebdomadaire d'un personnage, qui lui donne l'air d'être éveillé, occupé ou endormi à différents moments. Les deux ne fonctionnent qu'en mode Conversation.

Les emplois du temps sont facultatifs. Quand ils sont désactivés, les personnages te contactent quand même selon leur sociabilité (la fréquence à laquelle un personnage lance une conversation) et ta présence.

Si tu veux seulement un emploi du temps, va à [Activer les emplois du temps](#turn-on-schedules).

## Activer les messages autonomes

**Avant de commencer :** ouvre un chat Conversation. Les nouveaux chats démarrent avec cette option activée (voir [Mode Conversation : premiers pas](getting-started.md)).

1. Ouvre **Chat Settings** (réglages du chat) dans le chat.
2. Trouve la section **Autonomous Messaging** (messages autonomes).
3. Active **Autonomous Messages**.

Si ça n'a pas marché : les personnages restent silencieux tant que ta présence est **Do Not Disturb** (voir [Ton statut de présence](getting-started.md#your-presence-status)).

### Définir la limite de check-ins

Dans **Chat Settings → Autonomous Messaging**, **Chat Check-In Cap** limite le nombre de check-ins que les personnages peuvent envoyer par jour dans ce chat.

- **Plafond par défaut du chat (selon la loquacité)** définit la limite selon la loquacité de chaque personnage (tableau ci-dessous).
- **Numeric value** affiche un champ numérique. Saisis un nombre entier de 1 ou plus. Les nombres élevés peuvent signifier beaucoup de requêtes au modèle et de notifications.

Un personnage peut aussi avoir sa propre **Daily safety limit** (définie dans son emploi du temps). La limite d'un personnage fonctionne ainsi :

- Si le plafond du chat est sur **Numeric value** et qu'une **Daily safety limit** est définie, le nombre le plus bas gagne.
- Si un seul des deux est défini, ce nombre s'applique, même s'il est plus haut que le nombre de sociabilité ci-dessous.
- Si aucun n'est défini, le nombre vient de la sociabilité du personnage.

| Sociabilité du personnage | Check-ins par jour |
| --- | --- |
| 80 ou plus | 8 |
| 60 à 79 | 6 |
| 40 à 59 | 5 |
| 20 à 39 | 3 |
| moins de 20 | 2 |

<a id="turn-on-schedules"></a>

## Activer les emplois du temps

**Avant de commencer :** active **Autonomous Messages**.

1. Dans **Réglages du chat → Messages autonomes**, active **Emplois du temps**. (Dans l'assistant de nouveau chat, la même option s'appelle **Générer les emplois du temps**.) Les emplois du temps qui existent déjà apparaissent tout de suite.
2. Choisis ton fuseau horaire dans le champ en dessous.
3. Clique sur **Generate** pour créer des emplois du temps pour les personnages qui n'en ont pas. Le bouton affiche **Regenerate** une fois que des emplois du temps existent.
4. Attends la fin. Une liste **Edit schedules** apparaît alors, avec une ligne par personnage. Une ligne indique combien de jours sont remplis (par exemple **3 days scheduled**) ou **Create schedule**. La liste s'affiche seulement une fois que des emplois du temps existent.
5. Clique sur la ligne d'un personnage pour ouvrir son éditeur d'emploi du temps (section suivante).

Un emploi du temps appartient au personnage et sert dans chaque chat Conversation. Si tu désactives **Emplois du temps** dans un chat, ce réglage reste désactivé pour ce chat, mais l'emploi du temps est conservé.

Chaque requête d'emploi du temps utilise le modèle de la tâche **Schedules** dans **Connections → Jobs**. Tant que cette tâche n'a pas de modèle, elle utilise le modèle du chat, ou Main quand aucun chat n'est ouvert. Le modèle **If it fails** de la tâche répond une fois quand le premier renvoie une erreur. Le **Character Schedule Manager** (gestionnaire des emplois du temps des personnages) et l'éditeur d'emploi du temps ont chacun une liste **Generation model** qui remplace la tâche pour cette fenêtre seulement ; ce choix n'est pas enregistré. Les renouvellements et les autres endroits qui génèrent des emplois du temps utilisent la tâche.

Le renouvellement hebdomadaire automatique est désactivé, sauf si tu actives **Renew weekly** (renouveler chaque semaine) pour ce personnage dans le **Character Schedule Manager**. Ouvre-le avec le bouton calendrier en bas de **Chats**, dans l'onglet **CONVO**, à côté de la zone de statut.

Marinara tente un renouvellement une fois pour chaque chat à chaque chargement de la page de l'application. S'il échoue, il ne réessaie pas avant que tu recharges la page. Clique sur **Generate** pour réessayer.

**Schedule generation preferences**, sous le fuseau horaire dans **Chat Settings → Autonomous Messaging**, contient des consignes en texte libre sur la façon d'écrire les emplois du temps. Elles s'appliquent à chaque chat Conversation la prochaine fois que des emplois du temps sont générés. Exemple :

```text
Make everyone go to sleep before midnight. I work 9-5 on weekdays.
```

## L'éditeur d'emplois du temps

Le titre de l'éditeur affiche **Edit**, plus le nom du personnage et **Schedule**.

En haut, **Routine profile** montre un résumé de la semaine en langage simple. Clique sur **Generate summary** pour le créer, ou sur **Refresh summary** pour le mettre à jour. Après une modification de l'emploi du temps, **Summary may be stale** apparaît. **Generation model** choisit le modèle qui écrit les emplois du temps. Il démarre sur **Schedules job (→ model)**, le modèle de la tâche **Schedules** dans **Connections → Jobs** ; choisis un autre modèle dans cette liste pour l'utiliser dans cet éditeur seulement.

### Réglages fins

Ouvre **Tuning** pour les contrôles principaux.

- **Loquacité dans le chat** : un curseur avec **Rare**, **Quiet**, **Balanced**, **Social** et **Very frequent**. La valeur par défaut est **Balanced**. Il règle la fréquence à laquelle le personnage prend l'initiative d'écrire et se joint aux discussions de groupe, ainsi que sa limite quotidienne par défaut.
- **Wait before checking in** : les minutes de silence avant que le personnage puisse faire un check-in. La valeur par défaut est 120. Tu peux utiliser de 15 à 360.
- **Check-in moments** : des pastilles pour **Morning**, **Goodnight**, **Meal breaks**, **After busy** et **Long absence**. Toutes sont activées. Clique sur l'une pour la désactiver.

Ouvre **Advanced timing** dans **Tuning** pour trois contrôles de plus.

- **Daily safety limit** : le maximum de check-ins par jour pour ce personnage. Laisse **Default**, ou saisis un nombre entier de 1 ou plus. Si le chat a aussi un plafond numérique, le nombre le plus bas gagne. Sinon, ce nombre remplace le nombre de sociabilité.
- **Delay while you're away** : des minutes en plus avant que le personnage réponde quand son statut est **Away**. Laisse vide pour un délai aléatoire de 1 à 3 minutes. Tu peux utiliser de 0 à 120.
- **Delay while you're busy** : la même chose quand son statut est **Busy**. Laisse vide pour un délai aléatoire de 2 à 5 minutes. Tu peux utiliser de 0 à 120.

Une réponse déclenchée par une `@mention` attend aussi ces délais : avec 0, le personnage répond donc tout de suite. Si tu laisses un champ vide, une réponse à une `@mention` arrive plus vite : de 5 à 15 secondes quand le statut est **Absent**, de 30 à 90 secondes quand il est **Occupé**.

<a id="shared-time-link-characters-schedules"></a>

### Temps partagé : lier les emplois du temps des personnages

Lie les personnages qui partagent leur quotidien, par exemple des colocataires, les membres d'une escouade ou un couple. **IA de l'emploi du temps** planifie alors la semaine de ce personnage en fonction des semaines des personnages liés. Un lien ne modifie jamais l'emploi du temps de l'autre personnage.

1. Ouvre **Shared time** (temps partagé) dans l'éditeur d'emploi du temps.
2. Clique sur **Link characters** (lier des personnages) et choisis un ou plusieurs personnages. Chacun a sa propre ligne. Les personnages du chat ouvert s'affichent en premier, sous **In this chat** (dans ce chat).
3. Choisis un **Link type** (type de lien) pour chaque ligne (voir le tableau).
4. Facultatif : indique ce que les personnages partagent dans **What they share** (ce qu'ils partagent), par exemple `roommates; breakfast together at 7`.
5. Clique sur **Save schedule** (enregistrer l'emploi du temps). Les liens sont enregistrés avec l'emploi du temps.

| Type de lien | Résultat |
| --- | --- |
| **Together** (ensemble) | Les deux personnages tiennent compte de l'emploi du temps de l'autre. |
| **Follows** (suit) | L'emploi du temps de ce personnage est planifié en fonction de celui de l'autre. |
| **Leads** (mène) | L'emploi du temps de l'autre personnage est planifié en fonction de celui-ci. |

Chaque paire de personnages a un seul lien. Leurs deux éditeurs le montrent de leur propre point de vue : **Follows** d'un côté correspond à **Leads** de l'autre. Tu peux modifier ou retirer le lien des deux côtés. Si des liens **Follows** forment une boucle entre trois personnages ou plus (A suit B, B suit C et C suit A), les deux personnages de chaque paire directement liée tiennent compte de l'emploi du temps de l'autre, comme avec **Together**.

Quand tu génères les emplois du temps de plusieurs personnages à la fois avec **Generate** dans **Chat Settings** ou dans le **Character Schedule Manager**, les personnages liés sont planifiés en groupe :

1. **IA de l'emploi du temps** décide d'abord ce que chaque groupe lié fait ensemble, comme un entraînement d'équipe ou un dîner, à la même heure pour tout le groupe. Dans le **Gestionnaire des emplois du temps des personnages**, les lignes affichent **Planning shared time** pendant cette étape.
2. La semaine de chaque personnage est ensuite préparée autour de ces activités. Les emplois du temps des personnages que d'autres suivent sont préparés en premier, puis ceux des personnages qui les suivent sont planifiés en fonction de ces nouveaux emplois du temps.

Les activités de groupe prévues dans un emploi du temps sont indiquées dans son éditeur sous **Shared time**, après **Planned with the group** (prévu avec le groupe). Elles sont en lecture seule. Génère à nouveau les emplois du temps du groupe pour les modifier.

La carte **Weekly schedule** du **Character Editor** (section **Conversation**) nomme sous le résumé les personnages liés, après **Shared time with** (temps partagé avec). Les lignes de **Edit schedules** dans **Chat Settings** et dans le **Character Schedule Manager** les nomment aussi.

<a id="out-of-date-schedules"></a>

#### Emplois du temps à mettre à jour

Un emploi du temps garde la trace des emplois du temps liés dont il a tenu compte. Si l'un d'eux change plus tard, il affiche **Out of date** (à mettre à jour) avec le nom du personnage dont l'emploi du temps a changé :

- un badge dans sa ligne dans le **Character Schedule Manager**, où **Select out of date** (sélectionner ceux à mettre à jour) permet de les régénérer ensemble ;
- une mention dans la ligne de ce personnage sous **Shared time** dans l'éditeur ;
- une mention sur la carte **Weekly schedule** dans le **Character Editor**.

Ajouter un lien après la préparation de l'emploi du temps, ou lier un personnage sans emploi du temps, ne signale aucun emploi du temps comme obsolète.

<a id="redraft-linked-schedules"></a>

#### Refaire les emplois du temps liés

Quand tu enregistres un emploi du temps modifié auquel d'autres personnages s'adaptent, l'éditeur propose **Redraft N linked schedules** (refaire N emplois du temps liés) avant de se fermer. Il refait leurs semaines autour de l'emploi du temps enregistré et les enregistre directement, comme **Generate**, avec un suivi de la progression pour chaque personnage. Clique sur **Done** pour passer cette étape. Si l'emploi du temps d'un personnage lié est à mettre à jour à cause de cette modification, tu peux aussi le refaire seul avec **Redraft** (refaire) sur sa ligne sous **Shared time**.

> **Remarque :** chaque lien **Together** ou **Follows** ajoute l'emploi du temps de l'autre personnage à la requête de Schedule AI. Plus de liens utilisent donc plus de tokens. Un lien **Leads** n'ajoute rien à la requête de ce personnage, sauf si les liens forment une boucle. La boucle compte alors comme **Together**. Un personnage lié qui n'a pas encore d'emploi du temps est décrit par **What they share** et le résumé de sa fiche (ou le début de sa description). Générer plusieurs personnages liés à la fois nécessite une requête supplémentaire à Schedule AI par groupe pour prévoir les activités communes.

### Schedule AI : réécrire la semaine

Ouvre **Schedule AI** pour que le modèle réécrive l'emploi du temps. Choisis une **Week action** :

| Action | Résultat |
| --- | --- |
| **Rewrite** | Un nouveau brouillon de semaine complète. |
| **Adjust** | Garde l'essentiel de l'emploi du temps actuel et applique tes consignes. |
| **Vary** | Une semaine nettement différente mais toujours crédible. |
| **Repair** | Corrige les trous et les problèmes évidents par de petits changements. |

1. Choisis une **Week action**.
2. Sous **Weekly generation**, choisis **Entire week in one request** ou **One request per day**. Une requête par jour fait sept requêtes plus petites et peut utiliser plus de tokens (les petits morceaux de texte que comptent les modèles).
3. Saisis des indications facultatives dans **Week guidance**, par exemple `make weekdays more nocturnal, keep weekends social`.
4. Clique sur le bouton qui nomme ton action, comme **Rewrite week**.
5. Clique sur **Save schedule** pour garder le résultat. Jusque-là, c'est un brouillon (**Unsaved draft**).

Si ça n'a pas marché : ton brouillon est conservé. Si l'appel échoue encore après le modèle **En cas d'échec**, clique à nouveau sur le bouton. Une réponse que le modèle a écrite dans le mauvais format n'est pas envoyée au modèle **En cas d'échec**. Clique sur **Arrêter** ou ferme l'éditeur pour annuler une requête en cours. Si l'éditeur affiche **Modifier le JSON de l'emploi du temps généré**, le modèle a renvoyé un texte que Marinara n'a pas pu lire. Corrige-le dans ce champ et clique sur **Appliquer au brouillon**.

### Blocs quotidiens

Chaque jour, du lundi au dimanche, a sa propre ligne. Un jour vide affiche **No blocks scheduled for this day**. Chaque bloc a un statut, une plage horaire comme `09:00-11:30` et une courte activité comme `at work`.

1. Clique sur **Add block** sous un jour.
2. Choisis un statut : **Online**, **Away**, **Busy** ou **Offline**.
3. Saisis la plage horaire et l'activité.
4. Clique sur **Save schedule**. **Cancel** ferme l'éditeur sans enregistrer.

Utilise l'icône de corbeille pour supprimer un bloc. Pour réécrire un seul jour, saisis une indication dans **Guide Monday** (ou le jour voulu) et clique sur **Regenerate Monday**.

Pendant un bloc **Hors ligne**, le personnage n'écrit jamais en premier et laisse tes messages sans réponse. Pendant un bloc **Occupé**, il attend trois fois plus longtemps que d'habitude.

### Déplacer un emploi du temps entre des personnages

Clique sur **Export schedule** pour télécharger le brouillon comme fichier JSON (blocs hebdomadaires, résumé, sociabilité, moments de check-in et délais). Dans l'éditeur d'un autre personnage, clique sur **Import schedule** pour le charger. Marinara vérifie le fichier et déplace l'emploi du temps vers la semaine en cours. Rien n'est enregistré avant que tu cliques sur **Save schedule**.

## Obtenir une réponse quand un personnage est hors ligne

Quand un personnage est **Hors ligne**, ton message reste sans réponse. Une carte en dessous dit qui est hors ligne, ce qu'il fait et quand il est de retour selon son emploi du temps, par exemple "Mira is offline" et, juste en dessous, "sleeping · back around 7:00 AM". Elle reste jusqu'à l'arrivée d'une réponse, même après un rechargement du chat.

Clique sur **Get reply now** (obtenir une réponse maintenant) pour que le personnage réponde quand même. Il répond comme s'il avait regardé son téléphone.

Quand les messages autonomes sont activés, la carte ajoute "they'll reply when they're back" : le personnage répond alors de lui-même dès qu'il est de retour selon son emploi du temps. Quand les messages autonomes sont désactivés, personne ne répond tant que tu n'as pas cliqué sur **Get reply now** ou envoyé un autre message une fois le personnage de retour.

Quand un personnage est **Busy** ou **Away**, la même carte dit qu'il répondra à son retour, et **Get reply now** met fin à l'attente. Choisir un personnage dans le sélecteur **Trigger Response** (déclencher une réponse) fonctionne de la même façon : il répond aussitôt, même s'il est **Offline**.

Un personnage qui se trouve dans une scène en cours ne peut pas répondre, même avec **Get reply now**.

## Définir un statut avec /status

`/status` définit ou efface un statut temporaire pour un personnage sans changer son emploi du temps enregistré. Il ne fonctionne qu'en mode Conversation. Le statut appartient au personnage, donc il s'applique dans chaque chat où ce personnage se trouve.

Tape l'une de ces lignes dans le champ de message :

```text
/status dnd Mira
/status clear Mira
```

La première rend Mira occupée. La seconde la remet sur son emploi du temps. Avec un seul personnage dans le chat, tu peux omettre le nom. `/status` seul liste les personnages et l'usage.

La forme complète est ci-dessous. `idle` veut dire **Away** et `dnd` veut dire **Busy**. Les crochets veulent dire que le nom est facultatif.

```text
/status online|idle|dnd|offline|clear [character name]
```

Un statut que tu définis reste jusqu'à ce que tu l'effaces, et un personnage ne peut pas le remplacer.

## Laisser les personnages changer leur propre statut

Avec **Schedule Updates** activé dans **Chat Settings → Agents → Commands**, un personnage peut définir son propre statut et sa propre activité temporaires. Par exemple, si tu lui demandes de se concentrer pendant une heure, il peut passer à **Busy** avec l'activité "Studying".

- Le changement dure aussi longtemps que le personnage le dit, ou une heure s'il ne le dit pas. Le maximum est de sept jours.
- Quand le temps est écoulé, le personnage revient à son emploi du temps, ou à **Online** s'il n'en a pas.
- Il ne modifie jamais l'emploi du temps enregistré.

## Rythme des check-ins

| Règle | Détail |
| --- | --- |
| Premier check-in | Le personnage attend que tu aies été silencieux pendant son délai **Wait before checking in** (120 minutes par défaut). |
| Réaction | Si tu réagis sans envoyer de nouveau message, le délai avant une prise de nouvelles est plus court. |
| Statut **Offline** | Pas de check-in. |
| Statut **Busy** | L'attente est trois fois plus longue. |
| Relances | Jusqu'à deux de plus pendant que tu restes silencieux, trois au total. La première relance vient après deux fois l'attente, la seconde après quatre fois l'attente. |
| Ta réponse | Le compte repart à zéro. |
| Plusieurs personnages prêts | Celui qui a la plus haute sociabilité et le meilleur timing passe en premier. Un personnage **Online** passe avant. |

Dans un chat de groupe où chaque personnage répond dans sa propre réponse (voir [Chats de groupe](../chats/group-chats.md)), les personnages partagent une limite quotidienne et un même rythme de prise de nouvelles. Après le check-in d'un personnage, le check-in suivant de n'importe qui attend comme une relance. Tout personnage dont l'attente est écoulée peut l'envoyer, et celui qui a le moins de check-ins ce jour-là passe en premier. Après une longue absence, un seul personnage fait un check-in.

<a id="let-group-characters-talk-to-each-other"></a>

## Laisser les personnages du groupe parler entre eux

Active **Échanges entre personnages** dans **Réglages du chat → Messages autonomes** pour laisser les personnages parler entre eux, pas seulement avec toi. Cette option est désactivée par défaut et n'apparaît que dans un chat de groupe. Elle fonctionne avec ou sans emplois du temps des personnages.

- **Après ton message.** Dans un chat **Individuel**, une fois que les personnages t'ont répondu, un autre personnage répond au dernier après une courte pause. Plus un personnage est sociable, plus il a de chances d'être celui qui répond. Jusqu'à deux autres réponses peuvent suivre, chacune selon la sociabilité du personnage qui répond. Envoyer un nouveau message ou appuyer sur **Arrêter** met fin à l'échange. Cela fonctionne que **Messages autonomes** soit activé ou non, uniquement dans le chat ouvert, et ne compte pas dans la limite quotidienne de messages. Dans un chat **Groupé**, les personnages parlent déjà entre eux dans une seule réponse.
- **De leur propre initiative.** Seulement si **Messages autonomes** est aussi activé. Quand le chat reste silencieux pendant le délai de prise de nouvelles d'un personnage, celui-ci peut lancer une conversation avec les autres. Les personnages plus sociables le font plus souvent. Un personnage hors ligne, occupé, mis en pause dans le groupe ou dans une scène ne participe pas. Les personnages ne commencent à discuter qu'après que tu as écrit au moins une fois dans le chat.
- **La forme des échanges.** Dans un chat **Groupé**, le personnage qui commence et les autres parlent dans une seule réponse. Dans un chat **Individuel**, les autres répondent un à un, jusqu'à trois réponses par échange. Après une prise de nouvelles, les autres peuvent aussi y répondre de la même façon.
- **Quand ils font une pause.** Après deux échanges que tu n'as pas vus, les personnages attendent que tu ouvres le chat. Après six échanges depuis ton dernier message, ils attendent que tu écrives quelque chose, que tu les aies lus ou non. Chaque échange sans réponse de ta part allonge aussi un peu l'attente avant le suivant.
- **Limites.** Les échanges qui commencent de leur propre initiative et les réponses à une prise de nouvelles partagent la limite quotidienne de messages autonomes. Dans un groupe **Individuel**, les échanges et les réponses à une `@mention` n'utilisent jamais la dernière prise de nouvelles du jour du groupe.
- **Où cela fonctionne.** Les échanges qui commencent de leur propre initiative se font tant que Marinara est ouvert, dans ce chat ou en arrière-plan, ainsi que sur le serveur quand aucun navigateur n'a Marinara ouvert.
- **Avec un Roleplay lié.** Quand le chat suit le temps de son Roleplay, les personnages ne commencent pas d'échange pendant que tu joues ce Roleplay.

## Guides associés

- [Mode Conversation : premiers pas](getting-started.md)
- [Profils du mode Conversation](profiles.md)
- [Vue d'ensemble des réglages du chat](../chats/chat-settings.md)
- [Chats de groupe et conversations de groupe](../chats/group-chats.md)
