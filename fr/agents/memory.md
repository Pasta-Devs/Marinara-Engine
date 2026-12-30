# Mémoire et résumés de chat

Chaque modèle d'IA ne peut lire qu'une quantité limitée de texte à la fois, appelée la fenêtre de contexte. Dans un long chat (une conversation enregistrée), les messages les plus anciens en sortent et l'IA les oublie. Marinara Engine (appelé simplement Marinara dans la suite) a plusieurs façons de ramener cet historique. Ce guide montre comment activer chacune d'elles et comment la réparer quand elle ne fonctionne pas.

## Quelle fonction de mémoire choisir ?

Commence par **Memory recall**. Il fonctionne sans configuration supplémentaire, car Marinara peut utiliser un modèle d'embeddings intégré sur ton ordinateur. Ajoute des résumés quand les chats deviennent très longs.

| Fonction | Ce qu'elle fait | Disponible en |
| --- | --- | --- |
| **Memory recall** | Recherche, dans les anciens messages qui ne tiennent plus dans le prompt, les passages liés à ce que tu viens de dire et les ajoute. | Tous les modes |
| **Chat summary** | Remplace les anciens messages par de courts récapitulatifs. | Roleplay |
| **Automatic summarization** | Résume chaque journée, puis chaque semaine. Toujours actif. | Conversation |
| [**Advanced memory recall**](advanced-memory.md) | Gère ensemble l'historique actuel, les résumés de scènes et les extraits rappelés. Facultatif. | Roleplay et Game mode |

Memory recall et les résumés font des choses différentes et peuvent fonctionner ensemble. Les chats Game mode ont Memory recall et, en option, Advanced memory recall (voir [En Game mode](advanced-memory.md#in-game-mode)). Ils n'ont pas de fonction de résumé propre.

Les agents téléchargeables [Long-Term Memory](built-in-agents.md#long-term-memory) et [Memory Nag](built-in-agents.md#memory-nag) sont des paquets distincts avec leurs propres réserves de souvenirs.

## Memory recall

Memory recall utilise des embeddings. Un embedding est une empreinte numérique du sens d'un message. Marinara stocke les anciens messages en petits groupes appelés blocs (chunks). Marinara compare l'empreinte de ton nouveau message aux empreintes stockées, puis ajoute au prompt les blocs les plus proches.

### Activer Memory recall

1. Ouvre un chat et clique sur **Chat settings** (réglages du chat).
2. Repère la section **Memory recall**.
3. Active **Enable memory recall** (activer Memory recall).

Ce réglage est propre à chaque chat. Il est activé au départ dans les chats Conversation, ainsi que dans les chats Roleplay ou Game qui ont une scène active. Il est désactivé au départ dans les autres chats.

Tant que Memory recall est désactivé, Marinara ne crée aucun nouveau bloc pour le chat, sauf si un de ses agents personnalisés les lit. Les blocs existants sont conservés. Quand tu l'actives, Marinara rattrape son retard en arrière-plan et crée des blocs à partir des messages écrits pendant qu'il était désactivé. Tu peux continuer à discuter. Sur un long chat, cela prend un moment. Avec un compte pour les embeddings, ces anciens messages sont alors envoyés à ce service.

Si ça n'a pas marché : Memory recall a besoin d'une source d'embeddings (section suivante). Si tu n'en définis aucune, Marinara utilise son modèle intégré : la plupart des gens peuvent donc sauter cette section. Vérifie que la section **Memory recall** apparaît bien. Certaines builds pour conteneurs, appelées Marinara Lite, la désactivent complètement.

<a id="set-the-embedding-source-optional"></a>

### Définir la source d'embeddings (facultatif)

Memory recall a besoin d'un modèle qui fabrique les empreintes. Si tu ne définis rien, Marinara utilise le modèle d'embeddings intégré (voir plus bas), la solution simple pour la plupart des gens. Pour utiliser plutôt un service, règle-le sur un compte, pas dans les réglages du chat.

Avant de commencer : il te faut un compte qui propose des embeddings. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

1. Ouvre **Connections** (Connexions) et clique sur le modèle pour ouvrir **Edit model** (modifier le modèle).
2. Clique sur **More** (plus) et repère **Semantic search (embeddings)** (recherche sémantique).
3. Saisis un nom de modèle d'embeddings, par exemple `text-embedding-3-small`.
4. Facultatif : renseigne **Embedding endpoint URL** (URL du point d'accès des embeddings) pour changer l'adresse.
5. Facultatif : utilise le menu **Embedding provider** (fournisseur d'embeddings) pour emprunter la clé et l'adresse d'un autre compte. **Same as this provider** (comme ce fournisseur) garde celles de ce compte.

Certains services ne proposent pas d'embeddings. Marinara te demande alors de choisir un compte d'embeddings dédié, par exemple un compte compatible OpenAI, Google ou le modèle intégré.

Pour utiliser une même source partout, choisis-la pour la tâche **Embeddings** dans l'onglet **Tâches** de **Connections**. Les comptes qui n'ont pas de modèle d'embeddings propre l'utilisent. Le réglage propre à un compte garde la priorité.

Sans compte d'embeddings ni valeur par défaut **Embeddings**, Marinara se rabat sur un modèle d'embeddings intégré. Il le télécharge une seule fois et le fait tourner sur ton ordinateur, sans clé API (un code secret, un peu comme un mot de passe). Voir [Configuration du modèle intégré](../connections/local-model.md).

Ce même réglage alimente aussi la recherche sémantique des lorebooks : tu le configures donc une seule fois pour les deux.

### Voir et gérer les souvenirs stockés

1. Ouvre **Chat settings → Memory recall**.
2. Clique sur **Access memories for this chat** (accéder aux souvenirs de ce chat). La fenêtre **Memories for this chat** s'ouvre. Avec Advanced memory activé, la consultation reste dans le panneau latéral **Chat settings**.

La fenêtre affiche le nombre de blocs stockés et une estimation approximative en tokens (un token est un petit morceau de texte). Chaque carte de bloc indique sa période, son nombre de messages, sa date de création et un statut.

| Statut | Signification |
| --- | --- |
| **Vectorized** | L'empreinte est construite et prête pour la recherche. |
| **Waiting for vector** | L'empreinte est encore en cours de fabrication. |
| **Embedding unavailable** | Aucune source d'embeddings n'a pu la construire. |

La barre d'outils propose des boutons pour exporter, importer, revectoriser et effacer les souvenirs.

- L'icône de corbeille d'un bloc ouvre **Forget memory** (oublier le souvenir). Confirme avec **Forget** (oublier).
- L'icône pour tout effacer ouvre **Clear memories** (effacer les souvenirs). Confirme avec **Clear** (effacer). Ça supprime les souvenirs de rappel, pas les messages du chat.
- **Re-vectorize all** (tout revectoriser) reconstruit tous les blocs à partir des messages actuels. Sers-t'en après avoir changé de modèle d'embeddings.
- L'export enregistre un fichier `.marinara.json`. L'import accepte les fichiers `.json` ou `.marinara` et les fusionne avec les souvenirs existants.

<a id="what-memory-recall-adds"></a>

### Ce que Memory recall ajoute

Memory recall ne rappelle que les messages qui ne sont plus dans le prompt. Tant que tout le chat tient dans la fenêtre de contexte, il n'ajoute rien, car l'IA lit déjà chaque message. Dès que d'anciens messages sont écartés pour que le prompt tienne, le rappel cherche parmi eux.

- Un bloc n'est rappelé que si aucun de ses messages ne figure dans le prompt.
- Les souvenirs prennent aussi de la place. Quand ils sont ajoutés, les messages les plus anciens qui tiendraient encore peuvent être écartés pour leur faire de la place. Le rappel peut aussi les faire revenir.
- Les messages écartés par **Limite de messages du contexte** comptent comme absents du prompt.
- Les souvenirs importés d'un autre chat peuvent être rappelés à tout moment.

Pour permettre au rappel de choisir n'importe quel message antérieur, active **Rappeler des messages de tout le chat** sous **Activer Memory recall**. Les souvenirs répètent alors souvent des messages déjà présents dans le prompt. Ces répétitions coûtent des tokens et, comme les souvenirs se trouvent avant l'historique du chat et changent à chaque tour, le cache de prompt du service ne peut pas réutiliser l'historique.

Les souvenirs rappelés se placent juste avant l'historique du chat. Pour choisir leur emplacement, ajoute un marqueur **Memory recall** au preset du chat. Voir [Ordonner les sections pour le cache de prompt](../prompts/presets.md#order-sections-for-prompt-caching). Dans un prompt Conversation, la macro `{{memories}}` les place.

L'aperçu en direct de [Voir le prompt](../chats/peek-prompt.md) n'exécute pas Memory recall. Quand le rappel est activé, il peut afficher plus d'historique qu'une réponse n'en reçoit.

### Le comportement de Memory recall

- Marinara crée les blocs en arrière-plan après chaque réponse tant que **Enable memory recall** est activé. S'il est désactivé, Marinara n'en crée que si le chat utilise un [agent personnalisé](custom-agents.md) qui a **Access vectors and embeddings** (Accéder aux vecteurs et aux embeddings) et la source **Recalled memories** (souvenirs rappelés).
- Il faut au moins 5 nouveaux messages pour créer un bloc.
- Les correspondances faibles sont écartées : le rappel peut donc ne rien renvoyer alors que des souvenirs existent. Les souvenirs rappelés occupent au maximum 15 % de la fenêtre de contexte.
- Après un changement de modèle d'embeddings, les anciens blocs ne correspondent plus. Reconstruis-les.
- Supprimer les messages d'un chat supprime aussi ses blocs.

## Chat summary (Roleplay)

Chat summary compresse les anciens messages en courts récapitulatifs appelés entrées de résumé. Chaque entrée peut être écrite par l'IA ou par toi, et chacune peut être activée ou désactivée. Cette fonction est réservée aux chats Roleplay.

Ouvre **Chat settings** et déplie **Chat summary**, sous **Lorebooks**. Sur un ordinateur, tu peux l'ouvrir dans sa propre fenêtre. Voir [Détacher une section dans sa propre fenêtre](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Créer une entrée de résumé

1. Sous **Summary scope** (portée du résumé), choisis **Last** (derniers) pour les messages les plus récents, ou **Range** (plage) pour une plage de messages.
2. Clique sur **Generate** (générer) pour que l'IA rédige une entrée, ou sur **Write** (écrire) pour en écrire une toi-même.

Chaque entrée affiche un titre, sa plage source ou son nombre de messages, sa période si elle en a une, et une estimation en tokens. La période indique quand les événements de l'entrée se déroulent dans l'histoire, par exemple "Jour 3, soir". L'IA la renseigne quand son prompt de résumé le demande, ce que fait le prompt intégré. Tu peux aussi la définir avec **Edit** (modifier). Tu peux l'activer ou la désactiver, la déplier, la modifier avec **Edit** ou la supprimer avec **Delete** (supprimer). **Show inactive** (afficher les inactives) et **Hide inactive** (masquer les inactives) changent ce que la liste affiche. **Activate all** (tout activer) et **Deactivate all** (tout désactiver) basculent toutes les entrées d'un coup.

Pour modifier plusieurs entrées, coche-les (sur un ordinateur, clique en maintenant Shift pour sélectionner une plage), puis utilise **Enable selected** (activer la sélection) ou **Disable selected** (désactiver la sélection).

Si **Review agent outputs** (relire les sorties des agents) est activé, les résumés de l'IA attendent ton approbation. Voir [Approbations d'agents et Agent suite](approvals-and-agent-suite.md).

### Automatic summaries

Le panneau **Automatic summaries** (résumés automatiques) maintient les résumés à jour au fil du chat.

1. Active **Enabled** (activé).
2. Règle **Every** sur le nombre de messages, les tiens et ceux de l'IA, entre deux résumés. La valeur par défaut est 5. La plage va de 1 à 200.
3. Règle **Read behind** sur le nombre de réponses récentes de l'IA qu'un résumé attend. La valeur par défaut est 1 : la réponse la plus récente est résumée quand la suivante arrive, pour qu'un swipe ne modifie jamais une réponse déjà couverte par un résumé. 0 inclut la réponse la plus récente. La plage va de 0 à 20.
4. Facultatif : clique sur **Backfill summary** (rattraper le résumé) pour résumer un ancien chat qui n'a jamais eu de résumés. Une barre de progression s'affiche. Clique sur **Stop** (arrêter) pour l'interrompre avant la fin.

Chaque résumé automatique couvre uniquement les messages qu'aucun résumé ne couvre encore. Le décompte commence après le message le plus récent couvert par un résumé : après un **Backfill** ou un résumé que tu as créé toi-même, le prochain résumé automatique attend donc le nombre de nouveaux messages défini dans **Every**. Dans un chat sans résumés, le premier résumé automatique ne couvre que les messages les plus récents. Utilise **Backfill summary** pour le reste.

### Prompt, fournisseur et taille de sortie des résumés

- **Summary prompt** (prompt de résumé) : choisis un prompt enregistré dans la liste. **Edit** ouvre les prompts : tu peux y changer les instructions que l'IA suit, en ajouter un avec **New template** (nouveau modèle), ou dupliquer, modifier et supprimer ceux qui sont enregistrés. Les modèles sont globaux : en choisir un dans un chat Roleplay change le prompt de tous les chats Roleplay.
- **Summary provider** (fournisseur de résumés) : le compte qui rédige les résumés. Il utilise d'abord ton compte d'agent par défaut, puis celui du chat.
- **Maximum output size** (taille de sortie maximale) : la longueur maximale d'un résumé. La valeur par défaut est 4096 tokens. La plage va de 1 à 32768.

### Sources de contexte

Ce que le modèle de résumé reçoit en plus du prompt et des messages qu'il résume, choisi comme les sources de contexte d'un agent. Chaque requête de résumé liste aussi par leur nom tous les personnages du chat, y compris ceux qui ne sont pas dans la scène actuelle, pour que le résumé utilise les bons noms. Cela s'applique à **Generate**, **Range**, **Backfill** et aux Automatic summaries ; **Combine** n'en reçoit rien.

- **Personnages** : les fiches de tous les personnages du chat. **Profil public** n'envoie que le nom et le profil public de chacun. Activé par défaut, sur **Profil public**.
- **Persona** : la fiche de ton persona, sur **Profil public** ou **Fiche complète**. Activé par défaut, sur **Profil public**.
- **Tracker data** : le tracker tel qu'il était au dernier message résumé, ou seulement les sections que tu choisis, plus la date, l'heure et le lieu là où ils ont changé dans ces messages. Désactivé par défaut.
- **Lorebook entries** : les entrées toujours actives et les entrées dont les mots-clés apparaissent n'importe où dans les messages résumés, quelle que soit la profondeur d'analyse du lorebook. Désactivé par défaut.
- **Author notes** (notes de l'auteur) : les notes de l'auteur actuelles du chat. Désactivé par défaut.

Comme les options d'affichage ci-dessous, ces réglages s'appliquent à tous les chats Roleplay tant que tu ne les modifies pas dans un chat. **Save as default** (enregistrer par défaut) fait alors du choix de ce chat la valeur par défaut, et **Reset** (réinitialiser) revient à cette valeur.

### Options d'affichage

- **Summary headers & present range** : indique pour chaque entrée dans le prompt de réponse ses messages, sa période et son titre, par exemple `Messages #40–#55 · Day 3 — The harbor`, et précise quels messages le prompt envoie en entier. Cette ligne va dans le bloc `<context>`, juste avant le message le plus récent, avec les données de tracker, parce qu'elle change à chaque message. Désactivé par défaut. Ce réglage s'applique à tous les chats Roleplay, sauf si tu le modifies dans un chat. **Save as default** fait alors du choix de ce chat la valeur par défaut, et **Reset** revient à cette valeur.
- **Private notes** : permet aux résumés de garder des faits que seuls certains personnages connaissent. Désactivé par défaut, avec **Save as default** et **Reset** comme ci-dessus. Voir [Notes privées](#private-notes).
- **Hide summarised messages** (masquer les messages résumés) : masque les messages bruts dès qu'un résumé les couvre. Désactivé par défaut.
- **Recent message tail** (derniers messages conservés) : garde ce nombre de messages parmi les plus récents visibles, même quand le masquage est actif. La valeur par défaut est 10. Tout nombre entier à partir de 0 fonctionne. Avec 0, tout le lot résumé est masqué. Plus la valeur est élevée, plus les prompts sont longs et coûteux.
- **Collapse hidden messages** (replier les messages masqués) : change l'apparence des messages masqués dans la transcription.

Le nombre de derniers messages conservés limite les messages résumés. Un message résumé plus ancien que ces derniers messages est exclu du prompt tout de suite, avant même que le prochain résumé ne le masque. Un message plus ancien qui n'est encore couvert par aucun résumé est toujours envoyé, car l'exclure reviendrait à le perdre. Quand il y a de tels messages, Chat summary en affiche le nombre sous **Recent message tail**. Clique sur **Backfill summary** pour les résumer.

Avec **Retirer les anciens messages par lots** activé (Réglages du chat → Paramètres avancés), le décompte des derniers messages conservés part du message le plus récent couvert par un résumé, au lieu du message le plus récent. Les messages résumés ne quittent alors le prompt qu'au tour où un nouveau résumé est enregistré : le début de l'historique du chat reste donc identique entre les résumés, et la mise en cache du prompt continue de le réutiliser. Voir [Retirer les anciens messages par lots](../prompts/generation-parameters.md#drop-old-messages-in-steps).

<a id="private-notes"></a>

### Notes privées

Certains faits n'appartiennent qu'à certains personnages : un secret, un mensonge que seul le menteur connaît, une scène qu'un autre personnage a manquée. Avec **Private notes** activé, le modèle de résumé peut ajouter de tels faits à une entrée sous forme de notes privées, chacune nommant les personnages qui les connaissent. Une note désigne les personnages par leur nom ; un nom qui ne correspond à aucun personnage du chat est écarté, et une note sans nom connu est écartée avec lui.

Dans le prompt de réponse, chaque personnage ne voit que les notes qui le nomment, après le texte de résumé partagé, sous forme d'un bloc par groupe de personnages, par exemple `[Known only to Kaito: Kaito took the key from the desk.]`. Dans un chat de groupe fusionné, les personnages qui répondent ensemble partagent un seul prompt : chaque bloc apparaît une fois, marqué des personnages qu'il nomme, et le modèle est informé de qui le connaît plutôt que le bloc ne soit montré qu'à ces personnages. Les notes sont associées aux personnages d'après leur nom, donc deux personnages qui portent le même nom les partagent. Les agents à qui le résumé du chat est envoyé, Advanced memory et les embeddings du résumé ne voient jamais les notes privées. Un agent qui modifie le prompt de réponse lit ce prompt tel quel, notes comprises.

Tant que **Private notes** est activé, la carte **Summary prompt** a un onglet **Private notes**. Son prompt dit au modèle de résumé ce qui compte comme privé et comment écrire chaque note. Le prompt intégré demande des faits à la troisième personne, avec une courte phrase que le personnage a réellement dite quand elle montre sa façon de parler, pour pouvoir imiter sa voix plus tard. Sélectionne **Edit** pour modifier le prompt sur place, par exemple pour que chaque personnage garde un souvenir à la première personne ; cela fonctionne aussi dans un chat avec un seul personnage. **Reset to default** (rétablir la valeur par défaut) rétablit le prompt intégré. L'application ajoute le format de réponse après ton prompt, donc le modifier ne peut pas casser la lecture des notes. Le prompt s'applique à tous les chats, et le prompt d'import de Long-Term Memory ne le reçoit jamais.

Déplie une entrée pour lire ses notes. Dans **Modifier**, change le texte d'une note, choisis qui la connaît, ajoute une note avec **Add private note** ou supprime-en une. Une entrée peut contenir des notes sans texte de résumé.

Quand des entrées sont combinées, seul le texte de résumé est raccourci. Leurs notes sont conservées telles quelles, chacune étiquetée avec l'entrée d'où elle vient, par exemple `Messages #12–#20 — The harbor`. Des entrées qui contiennent ensemble plus de 50 notes ne peuvent pas être combinées ; supprime d'abord quelques notes.

Désactiver **Private notes** arrête les nouvelles notes. Les notes déjà enregistrées restent dans leurs entrées et continuent d'atteindre leurs personnages ; supprime-les dans **Modifier** pour les retirer. Avec Advanced memory activé, les réponses reçoivent les résumés par Advanced memory, qui n'utilise que leur texte partagé : aucun personnage ne reçoit donc les notes privées.

### Semantic retrieval

Les longs chats accumulent beaucoup de résumés. Avec **Semantic retrieval** activé, une réponse garde les résumés les plus récents et ne rappelle parmi les plus anciens que ceux qui correspondent à ce qui se passe maintenant, au lieu de les envoyer tous. Il faut une source d'embeddings, la même que celle de Memory recall (voir [Définir la source d'embeddings](#set-the-embedding-source-optional)). Avec Advanced memory activé, c'est Advanced memory qui gère le rappel des résumés et ce réglage n'est pas utilisé.

- **Recent summaries** sont toujours conservés.
- **Older summaries** fixe combien de résumés plus anciens une réponse peut rappeler.
- **Relevance threshold** écarte les résumés rappelés qui correspondent trop faiblement.

Une réponse reçoit les deux sortes dans la section **Chat summary** du preset, les résumés rappelés en premier. Pour envoyer les résumés rappelés ailleurs, par exemple après l'historique du chat, ajoute un marqueur **Older summaries** au preset. Voir [Déplacer les résumés rappelés avec Older summaries](../prompts/presets.md#move-recalled-summaries-with-older-summaries).

Pour comparer les résumés à la conversation, Marinara transforme chacun en vecteur (un embedding) et l'enregistre avec le chat. Tant que Semantic retrieval est activé, chaque résumé reçoit son vecteur peu après avoir été enregistré ou modifié, que tu l'aies écrit toi-même, qu'Automatic summaries l'ait créé ou qu'un backfill ou un combine l'ait produit. Sous les curseurs, Chat summary affiche combien de résumés en ont un, par exemple `12/15 summaries vectorized`, et quel modèle d'embeddings les crée :

- **Vectorize N missing** crée maintenant les vecteurs manquants. Utilise-le après avoir activé Semantic retrieval dans un chat qui a déjà des résumés.
- **Re-vectorize all** (tout revectoriser) recrée tous les vecteurs. Utilise-le après un changement du modèle d'embeddings.

<a id="see-which-summaries-a-reply-used"></a>

### Voir quels résumés une réponse a utilisés

**Active context** (contexte actif) dans **Chat settings** liste, sous **Chat summary**, les résumés que la dernière réponse a reçus, comme il liste les entrées de lorebook. La ligne de décompte indique combien il y en a et environ combien de tokens ils occupent. **Chat summary** dans la liste du haut ouvre le panneau Chat summary.

- **RECALLED** (rappelé) : un résumé plus ancien que Semantic retrieval a rappelé, avec son score de correspondance, par exemple `Vector 0.312`.
- **RECENT** (récent) : l'un des résumés les plus récents, que Semantic retrieval garde toujours.
- **ALWAYS** (toujours) : envoyé parce que Semantic retrieval est désactivé, ou activé mais incapable de choisir (par exemple, sans source d'embeddings).

Les résumés rappelés viennent en premier, puis les récents. Chaque ligne indique les messages qu'elle couvre, par exemple `#12–#40`, et une ligne `Known only to …` pour chaque groupe de personnages que ses notes privées nomment. Sélectionne une ligne pour lire son texte et ses notes. **Open** (ouvrir) mène à cette entrée dans le panneau Chat summary.

Une réponse écrite par une ancienne version de Marinara n'a pas cet enregistrement. Jusqu'à la réponse suivante, Active context montre les résumés que reçoit toute réponse et marque la liste comme une estimation ; les résumés rappelés apparaissent après cette réponse. Avec Advanced memory activé, Active context montre une seule ligne au lieu de plusieurs lignes, car Advanced memory décide de ce que reçoit chaque réponse.

<a id="when-messages-change"></a>

### Quand des messages changent

Chaque entrée mémorise le texte des messages qu'elle couvre. Quand tu modifies l'un de ces messages, que tu passes à une autre version par swipe ou que tu le supprimes, l'entrée affiche **Messages changed** (messages modifiés). Masquer ou afficher un message ne compte pas. Les entrées écrites avant l'ajout de cette fonction commencent à être suivies la première fois que Chat summary les vérifie ; les modifications faites avant ne s'affichent donc pas.

Une entrée marquée propose deux boutons, et rien ne change tant que tu n'en choisis pas un :

- **Re-summarize** (résumer à nouveau) réécrit l'entrée à partir de ses messages, y compris ceux qu'elle avait masqués, avec le **Summary prompt** actuel et les sources de contexte actuelles. Un message que tu as toi-même masqué à l'IA reste exclu, et l'entrée cesse de le couvrir. L'entrée garde sa place dans la liste, reste activée ou désactivée et garde les messages qu'elle avait masqués. Si tu as modifié l'entrée à la main, Chat summary demande d'abord confirmation, car tes modifications sont remplacées. Il demande aussi confirmation pour les entrées écrites avant le début du suivi, car il ne peut pas savoir si elles ont été modifiées. Avec **Private notes** activé, les nouvelles notes remplacent les anciennes ; s'il est désactivé, l'entrée garde ses notes. Une entrée qui couvre plus de 500 messages ne peut pas être résumée à nouveau.
- **Keep as is** (garder tel quel) laisse le texte tel quel et efface la marque jusqu'à ce que les messages changent de nouveau.

Combiner une entrée marquée donne une entrée combinée elle aussi marquée. Avec Advanced memory activé, les entrées ne sont jamais marquées : Advanced memory tient ses propres résumés à jour.

### Supprimer des messages

La suppression de messages met aussi à jour les entrées de résumé, que les messages aillent ou non dans l'onglet **Trash** (corbeille) :

- Une entrée dont tous les messages sont supprimés est supprimée avec eux.
- Supprimer les derniers messages du chat supprime aussi chaque entrée qui couvre l'un d'eux, de la même façon que **Branch from here** (créer une branche ici) laisse ces entrées de côté. Une entrée que tu as saisie avec **Write** sous **Last** ne couvre aucun message : elle reste donc en place.
- Une entrée qui perd certains de ses messages alors que d'autres restent ne change pas et affiche **Messages changed**. Voir [Quand des messages changent](#when-messages-change).

Les messages restants qu'une entrée supprimée masquait s'affichent de nouveau, comme quand tu supprimes l'entrée toi-même. Restaurer des messages depuis l'onglet **Trash** ne ramène pas leurs entrées.

### Chats de groupe fusionnés

Dans un chat de groupe fusionné, une seule réponse parle pour tous les personnages. Une partie d'une entrée rédigée pour certains personnages, comme `{{#if char == "Kaito"}}…{{/if}}`, est conservée pour chaque personnage qu'elle concerne et indique qui la connaît, par exemple "known only to Kaito". Les parties que seul le **Narrator** (narrateur) d'Advanced memory reçoit restent exclues. Dans les chats de groupe où les personnages répondent l'un après l'autre et dans les chats à un seul personnage, chaque personnage lit les entrées comme avant, et le Narrator lit toutes les parties.

## Automatic summarization (Conversation)

Les chats Conversation résument chaque journée du calendrier, puis regroupent les semaines terminées en un résumé de semaine. Le prompt ne contient ensuite que les résumés de semaine, les résumés de jour de la semaine en cours et les messages du jour. Ce traitement s'exécute automatiquement et ne peut pas être désactivé.

### Modifier les résumés

1. Ouvre un chat Conversation et clique sur **Chat settings**.
2. Repère **Automatic summarization**.
3. Clique sur **Edit summaries** (modifier les résumés).

La fenêtre liste d'abord les semaines, puis les jours pas encore regroupés dans un résumé de semaine. Déplie une entrée pour modifier son texte **Résumé** et ses lignes **Détails clés**.

### Définir la fin d'une journée

- **Day rollover hour** (heure de changement de jour) : l'heure à laquelle une nouvelle journée commence pour les résumés. La valeur par défaut est 4 AM. Tu peux choisir n'importe quelle heure de 12 AM (minuit) à 11 AM. Les messages envoyés avant cette heure comptent pour la journée précédente. Choisis un moment où tu ne discutes pas. Si tu la changes alors que des résumés existent déjà, Marinara t'avertit que les anciens résumés ont utilisé l'heure précédente.
- **Recent message tail** (derniers messages conservés) : le nombre de messages les plus récents du jour qui restent mot pour mot après avoir été résumés. La valeur par défaut est 10. Plus la valeur est élevée, plus les prompts sont longs et coûteux.

### Compléter les jours manquants

Il arrive qu'une journée n'ait pas de résumé, par exemple après l'import d'un ancien chat. Dans la fenêtre, le panneau **Résumés manquants** contient un bouton **Rattrapage**. Il réessaie jusqu'à 14 journées récentes à la fois. Changer de modèle de résumé ne réécrit pas les entrées de jour ou de semaine existantes.

## Advanced memory recall (Roleplay et Game mode)

<a id="fixing-memory-problems"></a>
<a id="optional-decision-model"></a>
<a id="deciding-who-sees-new-messages"></a>
<a id="turn-it-on"></a>
<a id="settings"></a>
<a id="prepare-existing-history"></a>
<a id="re-scan-scenes"></a>
<a id="character-recollections"></a>
<a id="in-game-mode"></a>
<a id="advanced-memory-reference"></a>
<a id="how-scenes-are-detected-and-summarized"></a>
<a id="the-live-window-and-the-budget"></a>
<a id="what-recall-returns"></a>
<a id="access-memories-for-this-chat"></a>
<a id="who-can-read-a-scene"></a>
<a id="how-decision-recall-works"></a>
<a id="preset-placement"></a>
<a id="limits"></a>

Advanced memory recall est un mode facultatif qui gère ensemble la fenêtre d'historique actuel, les résumés de continuité et les anciens extraits. Il découpe le chat en scènes, résume chaque scène terminée et rappelle les scènes et les messages exacts qui comptent pour chaque réponse. Il fonctionne sans l'interrupteur Agents et ne nécessite aucun agent téléchargeable. Sa configuration, ses réglages et sa référence ont leur propre guide : voir [Advanced memory recall](advanced-memory.md). Accède directement à [Résoudre les problèmes de mémoire](advanced-memory.md#fixing-memory-problems), [Modèle de décision facultatif](advanced-memory.md#optional-decision-model) ou [Décider qui voit les nouveaux messages](advanced-memory.md#deciding-who-sees-new-messages). Pour comprendre son fonctionnement, consulte la [Référence d'Advanced memory](advanced-memory.md#advanced-memory-reference).

<a id="troubleshooting"></a>

## Dépannage

| Problème | Solution |
| --- | --- |
| Memory recall ne rappelle rien | Vérifie qu'une source d'embeddings est configurée. Si des blocs affichent **Embedding unavailable**, définis un modèle dans **Semantic search (embeddings)** ou utilise le modèle intégré. Voir [Configuration du modèle intégré](../connections/local-model.md). |
| Des blocs affichent **Waiting for vector** | Laisse-leur le temps. Les empreintes se construisent après les réponses tant que **Enable memory recall** est activé. |
| Rien ne semble lié | Le rappel n'ajoute que les souvenirs étroitement liés. Ne rien ajouter est normal. |
| Memory recall n'ajoute rien tant que le chat est court | C'est normal. Le rappel n'ajoute que les messages qui ne tiennent plus dans la fenêtre de contexte. Voir [Ce que Memory recall ajoute](#what-memory-recall-adds). |
| Le rappel s'est dégradé après un changement de modèle d'embeddings | Clique sur **Re-vectorize all** dans **Memories for this chat**. |
| Les résumés ne se génèrent pas | Le chat a besoin d'un compte texte qui fonctionne. Chat summary utilise **Summary provider**. Si aucun ne fonctionne, la génération est ignorée. |
| Les résumés de l'IA n'apparaissent jamais | **Review agent outputs** attend peut-être ton approbation. |
| Un résumé est bloqué | Les résumés qui échouent sont réessayés après un délai. Lance **Backfill summary** (Roleplay) ou **Backfill** (Conversation). |

Pour les autres problèmes, voir [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md).

## Guides associés

- [Advanced memory recall](advanced-memory.md)
- [Configuration du modèle intégré](../connections/local-model.md)
- [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md)
- [Mode Conversation : premiers pas](../conversation/getting-started.md)
- [Mode Roleplay : premiers pas](../roleplay/getting-started.md)
- [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md)
