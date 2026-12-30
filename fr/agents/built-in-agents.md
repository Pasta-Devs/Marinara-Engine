# Référence des agents téléchargeables

Ce guide présente les agents officiels de Marinara dans **Agents → Agent organizer**, selon leur groupe dans **Réglages du chat → Agents**. **Agent organizer** classe les mêmes agents dans ses propres sections, comme **Jeux de chat** et **Outils d'aventure**. Une installation neuve ne contient aucun agent. Leurs sources et leur catalogue sont publics dans [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Chaque entrée indique ce que fait l'agent, quand il s'exécute, où il fonctionne et ses principaux réglages. Pour installer et activer des agents, commence par lire la [vue d'ensemble des agents](agents-overview.md).

## Comment lire cette référence

Installe un agent depuis **Agent organizer**, puis ajoute-le à chaque chat où tu le veux. Les agents se configurent chat par chat, et non fiche de personnage par fiche de personnage. La [vue d'ensemble des agents](agents-overview.md) couvre l'installation, la mise à jour, la configuration par chat et le coût.

Chaque entrée donne les mêmes repères rapides.

- **Phase** ou **Intégration** : le moment où s'exécute un agent de pipeline : **Avant la génération**, **En parallèle** ou **Post-traitement** (voir [Quand les agents s'exécutent](agents-overview.md#when-agents-run)). Les packages de fonctionnalité comme World Maps, Calls et les jeux de Conversation s'intègrent plutôt à leur écran de chat. Les Apps s'ouvrent dans leur propre onglet **Accueil**.
- **Où ça marche** : les modes de chat qui acceptent l'agent. La plupart des agents fonctionnent en Roleplay.
- **Réglages clés** : les réglages que tu risques le plus de modifier, dans la carte de l'agent, dans **Chat settings** (réglages du chat).

Avec un intervalle d'exécution, un agent s'exécute une fois tous les quelques messages, les tiens et ceux de l'IA, au lieu de s'exécuter après chaque message. Tu peux le régler jusqu'à 100. Illustrator règle son intervalle par chat ; voir [Régler la fréquence des illustrations](../media/illustrator-agent.md#control-how-often-it-draws).

<a id="activation-keywords-and-questions"></a>

### Mots-clés et questions d'activation

La plupart des agents du pipeline ont la même section **Activation keywords** (mots-clés d'activation) que les [agents personnalisés](custom-agents.md#activation-keywords). Remplis-la pour ignorer l'agent quand il n'a rien à faire. Par exemple, donne à Prose Guardian les mêmes mots que dans sa liste **Banned words** (mots interdits), puis règle **Scan depth** (profondeur d'analyse) sur 1. L'agent ne s'exécute alors que si l'un d'eux figure dans la nouvelle réponse. Les mots-clés sont reconnus même au milieu d'un mot et sans tenir compte de la casse. Par exemple, `voss` correspond aussi à `Vossberg`, ce qui ne coûte qu'une exécution de plus. Une [question d'activation](custom-agents.md#activation-questions) peut à la place faire dépendre l'exécution de la réponse de ton modèle de décision à une question à laquelle il répond par oui ou non.

Si tu laisses la section vide, l'agent s'exécute à chaque tour que son calendrier autorise. Un tracker qui saute un tour garde son dernier état jusqu'à sa prochaine exécution. Storyboard, Illustrator, Knowledge Retrieval et Knowledge Router ont leurs propres règles d'activation et n'affichent pas la section.

## Apps

Les Apps ont leur propre onglet dans **Home**. Tu les utilises de façon autonome au lieu de les ajouter à un chat. Chacune demande un redémarrage après son installation.

### Noodle

Ajoute le fil public local et facultatif de Noodle, dans son propre onglet **Home**. Noodle ne s'exécute pas dans le pipeline des agents de chat.

- **Intégration** : package de fonctionnalité, avec des routes locales, des flux de génération et de médias, et des planificateurs en arrière-plan.
- **Où ça marche** : Home, avec du contexte facultatif provenant des chats Conversation, Roleplay et Game.
- **Réglages clés** : installe-le depuis **Agents → Agent organizer** et redémarre lorsque cela t'est demandé. Dans Noodle, tu définis les comptes invités, les connexions de texte et d'image, les actualisations du fil, les utilisateurs aléatoires et la reprise vers les chats.
- **Données** : la désinstallation retire l'onglet et arrête les planificateurs après un redémarrage. Tes données Noodle sont conservées pour une réinstallation ultérieure.
- **Guide complet** : [Noodle : la timeline sociale intégrée](noodle.md).

### Slurp

Une application sociale privée pour tes personnages. Transforme tes personnages et tes personas en Creators, publie des photos publiques ou verrouillées, et regarde un public simulé suivre, s'abonner, acheter, commenter et envoyer des messages. Par défaut, elle est réglée pour du contenu adulte. Tout est simulé : les prix sont fictifs et aucun paiement réel n'a lieu.

- **Intégration** : App dans son propre onglet **Slurp**, dans **Home**.
- **Où ça marche** : Home.
- **Réglages clés** : installe-la, redémarre lorsque cela t'est demandé, puis ouvre **Home → Slurp**. Pour que les personnages d'un chat se souviennent des posts et messages Slurp récents, active **Include Slurp activity** (inclure l'activité Slurp) dans les **Chat settings** de ce chat, sous **Connected chats** (chats connectés). La reprise vers les chats doit aussi être activée pour ce mode de chat dans les réglages de Slurp. **Slurp settings → Autopurge** (réglages de Slurp → purge automatique) supprime les anciens médias Slurp pour libérer de la place. Ce réglage est désactivé par défaut.
- **Guide complet** : [guide du package Slurp](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/slurp2/README.md).

### Gacha Forge

Un jeu gacha construit à partir d'un monde que tu décris : des bannières sur lesquelles faire des tirages, une distribution de personnages que le modèle écrit et dessine, des chapitres d'histoire racontés par un narrateur façon visual novel, ainsi que des combats, de l'équipement et des événements. Tes lorebooks peuvent fournir des détails sur le monde, mais un scénario écrit à la main suffit.

- **Intégration** : App dans son propre onglet **Gacha Forge**, dans **Home**.
- **Où ça marche** : Home.
- **Réglages clés** : installe-le, redémarre lorsque cela t'est demandé, puis ouvre **Home → Gacha Forge**. La désinstallation retire l'onglet après un redémarrage.
- **Guide complet** : [guide du package Gacha Forge](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/gacha-forge/README.md).

### Modern Life Sim

Une simulation de vie. Tu vis dans une petite ville au rythme de l'horloge, avec un emploi à garder, des factures à payer, et ton énergie et ta faim à surveiller. Les gens qui t'entourent viennent de tes fiches de personnage, et un narrateur façon visual novel raconte les scènes importantes.

> **Remarque :** Modern Life Sim est un abandonware pour l'instant. Il ne recevra pas de mises à jour tant que la personne qui le maintient n'est pas revenue ou que quelqu'un d'autre ne l'a pas repris.

- **Intégration** : App dans son propre onglet **Life Sim**, dans **Home**.
- **Où ça marche** : Home.
- **Disponibilité** : tout le monde peut l'installer, à partir de la version d'Engine qui suit la **2.5.4** (Capability API 1.877, avant 4.0.0). Un Engine plus ancien ne la propose pas et garde la version qu'il a.
- **Réglages clés** : installe-la, redémarre lorsque cela t'est demandé, puis ouvre **Home → Life Sim**. Elle a besoin d'une connexion de texte. Une connexion d'images est facultative : sans elle, les lieux affichent des cartes illustrées. Les modules facultatifs restent désactivés tant que tu ne les actives pas pour une vie. Le module **Adult** (adulte) te demande de confirmer que tu es majeur.
- **Sur un autre appareil** : si Life Sim indique que l'appareil a besoin du secret d'administration, consulte [Admin access et actions privilégiées](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- **Guide complet** : [guide du package Modern Life Sim](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/modern-life-sim/README.md).

### Story Writer

Un livre que tu écris avec le modèle. Prépare l'histoire, les personnages et les lorebooks dans une barre latérale, laisse tes consignes d'auteur sur une note adhésive, et le modèle écrit le chapitre suivant quand tu le demandes. Tu peux cliquer n'importe où dans le texte pour le modifier, ou écrire toi-même le premier chapitre.

- **Intégration** : App dans son propre onglet **Story Writer**, dans **Home**.
- **Où ça marche** : Home.
- **Réglages clés** : installe-le, redémarre lorsque cela t'est demandé, puis ouvre **Home → Story Writer** et choisis une connexion de texte dans sa barre latérale. Les histoires sont enregistrées sur ton serveur Marinara. Tu peux en commencer de nouvelles, reprendre les anciennes et les télécharger en Markdown ou en texte brut.
- **Guide complet** : [guide du package Story Writer](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/story-writer/README.md).

### Otome Hearth

Un jeu otome solo construit à partir de tes personnages. Les prétendants se souviennent de tes choix, t'envoient des messages et t'emmènent en rendez-vous ; tu débloques des histoires annexes et des tenues avec la monnaie Starlight, que tu gagnes en jouant, sans paiement en argent réel ni minuteur d'endurance.

- **Intégration** : App dans son propre onglet **Otome Hearth**, dans **Home**.
- **Où ça marche** : Home.
- **Disponibilité** : nécessite Engine **2.5.1+** (avant 4.0.0). Demande l'accès aux connexions réseau, aux routes du serveur, au stockage local et à une interface d'onglet **Home**.
- **Réglages clés** : installe-le, redémarre lorsque cela t'est demandé, puis ouvre **Home → Otome Hearth**. Dans l'application, configure les bibles de personnages, les limites de contenu **Lines & veils** (lignes et voiles) et le suivi facultatif **Remind me** (rappelle-moi).
- **Guide complet** : [guide du package Otome Hearth](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/otome-forge/README.md).

### Saucelings

Un animal virtuel dans **Accueil → Saucelings** et sur les widgets de l'Accueil. Choisis l'un de tes personnages comme gardien : il nourrit l'animal, joue avec lui et le câline selon son propre emploi du temps, et tu t'occupes de l'animal quand le gardien ne le fait pas.

- **Intégration** : App dans son propre onglet **Saucelings** et widgets Home, dans **Home**.
- **Où ça marche** : Home.
- **Disponibilité** : nécessite Engine **2.5.0+** (avant 4.0.0). Demande l'accès au contexte du prompt des chats, aux routes du serveur, au stockage local, ainsi qu'aux interfaces d'onglet et de widgets **Home**.
- **Réglages clés** : installe-le, redémarre lorsque cela t'est demandé, puis ouvre **Home → Saucelings** pour t'occuper de l'animal dans **Nook** (coin douillet), **Journal**, **Album**, **Menagerie** (ménagerie) et **Settings** (réglages).
- **Guide complet** : [guide du package Saucelings](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/saucelings/README.md).

## Writer agents

Les Writer agents façonnent l'histoire ou le style. Ils ajoutent des consignes avant la réponse ou nettoient la réponse après coup.

### Prose Guardian

Réécrit la dernière réponse pour supprimer les mots bannis et les répétitions sans en changer le sens. Utilise-le pour empêcher un modèle de répéter les mêmes tournures ou d'abuser d'un mot.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : les champs de texte **Mots bannis** (`ozone` par défaut), **À privilégier dans l'écriture** et **À retirer de l'écriture**. **Retenir le message jusqu'à la réécriture**, activé par défaut, masque la réponse jusqu'à la fin du nettoyage. Quand ce réglage est désactivé, la réponse d'origine s'affiche d'abord, puis elle est remplacée par la version nettoyée.

### Continuity Checker

Corrige les erreurs de logique concrètes de la dernière réponse, comme un personnage à deux endroits en même temps ou une chronologie incohérente. Quand il repère des problèmes, il corrige la réponse et liste les corrections dans **Agent activity** (activité des agents).

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : l'interrupteur **Hold message until rewrite**.

### Card Evolution Auditor

Observe l'évolution d'un personnage au fil du jeu et propose des modifications de sa fiche de personnage. Il ne modifie jamais rien automatiquement. Chaque suggestion ouvre la fenêtre **Review character card updates** (relire les mises à jour de la fiche), où tu approuves ou refuses.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : par défaut, il s'exécute une fois tous les 8 messages, les tiens et ceux de l'IA. Voir [Approbations d'agents et Agent suite](approvals-and-agent-suite.md).

### Narrative Director

Crée un coup de pouce ponctuel pour l'histoire quand tu le demandes. Quand cet agent est actif dans un chat Roleplay, un bouton **Faire avancer l'histoire** apparaît. Clique dessus pour donner un coup de pouce à la prochaine réponse, qui fait alors avancer l'intrigue ou ajoute une surprise.

- **Phase** : Pre-generation.
- **Où ça marche** : Roleplay uniquement.
- **Réglages principaux** : il n'y a pas de réglage de poussée. Clique sur **Faire avancer l'histoire** au-dessus du champ de message et choisis **Naturellement** (faire avancer les fils actuels) ou **Aléatoirement** (ajouter une surprise plausible) pour la prochaine réponse. Il peut aussi conserver un arc à long terme caché, le **Secret plot**. Voir [Narrative Director et Secret plot](../roleplay/narrative-director.md).

### Knowledge Retrieval

Parcourt les lorebooks que tu choisis, ainsi que les fichiers que tu téléverses, avant la réponse. Il résume les passages utiles et ajoute ce résumé au prompt. Un lorebook est un recueil de faits sur ton univers. Il s'agit d'une recherche légère, qui ne demande aucune base de données séparée.

- **Phase** : Pre-generation.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Use chat-active lorebooks** (utiliser les lorebooks actifs du chat), un sélecteur **Fixed source lorebooks** (lorebooks sources fixes) et le téléversement de fichiers. Ne l'utilise pas en même temps que Knowledge Router : leurs rôles se chevauchent. Voir [Sources de connaissances](knowledge-sources.md).

### Knowledge Router

Une alternative moins coûteuse à Knowledge Retrieval. Il lit les courtes descriptions des entrées de tes lorebooks et ajoute mot pour mot les entrées correspondantes. Il donne le meilleur résultat quand les entrées sont bien décrites.

- **Phase** : Pre-generation.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Use chat-active lorebooks** et un sélecteur **Fixed source lorebooks**. Un badge de couverture indique le pourcentage d'entrées sources dotées d'une description. Voir [Sources de connaissances](knowledge-sources.md).

## Tracker agents

Les Tracker agents tiennent à jour un relevé de la scène, des personnages et de tes caractéristiques. **Add as prompt section** (ajouter comme section du prompt) ajoute le dernier résultat d'un agent au prompt, pour que le modèle reste cohérent. Ce réglage est activé par défaut pour tous les trackers, sauf Expression Engine, Background, Quartermaster, Relationship Tracker et Memory Nag. Les trois derniers ajoutent eux-mêmes leur contexte.

### World State

Suit la date, l'heure, la météo, le lieu, la température et tes propres champs du monde. La scène reste ainsi ancrée et le modèle n'oublie pas où et quand l'histoire se déroule.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Add as prompt section** (activé par défaut).

### Expression Engine

Lit l'émotion de la dernière réponse et choisit le sprite ou l'expression qui lui correspond pour le personnage. Un sprite est une image du personnage affichée dans la scène. Utilise-le pour une illustration de personnage en pied qui change avec l'humeur.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : le réglage **Sprite source** (**Expressions**, **Full-body** ou les deux), l'interrupteur **Expression avatars** (avatars d'expression), le sélecteur **Sprite owners** (propriétaires des sprites), et les curseurs de taille et d'opacité. Voir [Sprites de personnage](../characters/sprites.md).

### Quest Tracker

Gère les objectifs de quête, leur achèvement et leurs récompenses. Utilise-le pour un jeu d'aventure où tu veux une liste de tâches visible.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Add as prompt section** (activé par défaut).

### Background

Choisit, parmi les arrière-plans que tu as téléversés, le meilleur arrière-plan pour la scène en cours. Il ne génère pas d'images. Utilise Illustrator pour des arrière-plans de scène générés.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : la connexion de l'agent et les contrôles de contexte habituels. Il choisit uniquement parmi les images déjà présentes dans ta bibliothèque d'arrière-plans.

### Character Tracker

Suit les personnages présents, avec leur humeur, leurs actions, leur apparence, leur tenue, leurs pensées et leurs caractéristiques individuelles comme les PV. Il peut aussi créer des portraits pour les nouveaux personnages qui n'en ont pas.

Une fiche qui décrit plusieurs personnes, par exemple une fiche de scénario avec une distribution, peut être suivie personne par personne. Marque chaque personne dans le texte de la fiche avec un en-tête `[CHARACTER: Name]` ou un champ `Name:`. Chaque membre garde son propre nom, son humeur, sa tenue, ses pensées et son portrait. Les membres ne partagent pas le portrait de la fiche. Une ancienne entrée du tracker portant le nom de la fiche reste jusqu'à ce que le tracker signale un membre individuel pour la remplacer. Les personnages ajoutés manuellement gardent leur identité manuelle.

Quand un personnage revient après avoir quitté la scène, le tracker reprend ses dernières caractéristiques et ses champs personnalisés enregistrés. Les personnages associés à une fiche reçoivent aussi leurs réserves et attributs RPG configurés. Dans un groupe Roleplay en mode Merged, les personnages présents peuvent aussi déterminer quelles fiches de personnage sont actives pour la prochaine réponse. Voir [Automate active characters](../chats/group-chats.md#automate-active-characters-merged-only).

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Ajouter comme section de prompt** (activé par défaut) et le réglage facultatif **Générer automatiquement les avatars des PNJ**, avec son propre sélecteur de connexion d'images. **Inclure la tenue dans les portraits** est activé par défaut. Désactive-le pour dessiner les portraits à partir du seul champ **Apparence**. **Changer les tenues et les formes selon l'histoire**, désactivé par défaut sous **Garde-robe**, permet au tracker de faire porter à un personnage du chat la tenue ou la forme correspondante de sa garde-robe quand l'histoire change ses vêtements ou le transforme, ou de la retirer, pour que ses sprites correspondent à ces changements (voir [Laisser Character Tracker changer les tenues](../characters/wardrobe.md#let-the-character-tracker-change-outfits)). Sa **Consigne de garde-robe** est ajoutée après le prompt du tracker et peut être modifiée. Un agent personnalisé qui renvoie des résultats Character Tracker et qui peut modifier les trackers a le même réglage. **Character fields** (champs de personnage) propose un interrupteur pour **Émoji**, **Humeur**, **Apparence**, **Tenue**, **Pensées** et **Statistiques**, tous activés par défaut. Un champ que tu désactives est retiré du prompt du tracker, des fiches de personnage, des cartes de groupe en Game mode et de l'état du tracker envoyé aux prompts du chat, des agents et des outils personnalisés, dans tous les chats (Storyboard continue de lire les valeurs enregistrées). Les valeurs déjà enregistrées restent conservées et réapparaissent quand tu réactives le champ. Les nouveaux portraits de PNJ sont dessinés à partir du champ **Apparence** : garde-le donc activé si tu utilises **Générer automatiquement les avatars des PNJ**. **Default custom fields** (champs personnalisés par défaut) accepte un nom par ligne. Les personnages ajoutés par le tracker à partir de là reçoivent ces champs personnalisés, et il est demandé au tracker de les remplir dès la mise à jour qui les ajoute. Les personnages déjà suivis gardent leurs champs existants.

### Beholder

Suit les vêtements de chaque personnage par zone du corps, ainsi que les objets tenus, les blessures, les parties du corps manquantes, les zones explicitement nues et les espèces non humaines. Son dernier instantané validé apparaît dans le tiroir de Beholder, dans les **Réglages du chat** de Roleplay. Marinara envoie cet instantané avec le prochain appel de suivi de Beholder et la prochaine réponse principale.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay uniquement.
- **Réglages clés** : ajoute-le sous **Chat settings → Agents → Tracker agents** (réglages du chat → Agents → agents de suivi), puis ouvre **Configure Beholder** (configurer Beholder) pour choisir sa connexion, son modèle, son prompt, son contexte et ses limites de sortie. **Add as prompt section** est activé par défaut.
- **Modèle de prompt** : choisis le modèle de prompt qui correspond au modèle derrière la connexion de Beholder. Marinara ne peut pas détecter le modèle : ce choix reste donc manuel. Un mauvais choix n'est pas fatal, mais donne de moins bons résultats.
  - **SOTA model — one prompt** (modèle SOTA – un prompt, par défaut) : un seul appel qui couvre tous les champs suivis. Utilise un modèle général puissant.
  - **Beholder local model — five passes** (modèle local Beholder – cinq passes) : cinq appels ciblés, un par catégorie suivie, pour l'extracteur [Beholder](https://huggingface.co/GetBeholder/Beholder-GGUF), entraîné spécialement pour cette tâche et exécuté sur ton ordinateur (par exemple `Beholder-Q8_0.gguf` derrière koboldcpp ou llama.cpp). Ce modèle répond à une catégorie à la fois : avec le modèle de prompt unique, il renvoie donc un état partiel. Il fonctionne hors ligne et sans frais.
- **Origine** : adapté de [GetBeholder/Beholder-ME](https://github.com/GetBeholder/Beholder-ME), sous licence AGPL-3.0-only. Le package officiel ne charge ni le DOM, ni le polling, ni l'environnement de stockage local de l'ancienne extension.

### Persona Stats

Suit les barres d'état de ton propre personnage, comme Satiety, Energy et Hygiene, toutes les barres personnalisées que tu ajoutes, ainsi qu'une ligne de statut. Il peut aussi suivre les réserves de RPG de ton persona, une tenue et des champs personnalisés. Utilise-le pour une partie de survie ou de simulation de vie.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Add as prompt section** (activé par défaut). **Change outfits and forms from the story**, désactivé par défaut sous **Wardrobe**, laisse l'agent choisir la tenue ou la forme correspondante dans la garde-robe de ton persona quand l'histoire lui fait changer de vêtements ou le transforme. Le Character Tracker fait de même pour les personnages (voir [Garde-robe : tenues et transformations](../characters/wardrobe.md)). **Persona fields** (champs du persona) propose un interrupteur pour **Status**, **Status bars** (barres d'état), **RPG pools** (réserves de RPG), **Outfit** et **Custom fields** (champs personnalisés). **Status** et **Status bars** sont activés par défaut. Les autres sont désactivés. Pour les barres d'état, l'agent lit aussi **Minimum** (minimum), **Bad end** (mauvais côté) et **Tracking note** (note de suivi) de chaque barre sur la fiche du persona. **RPG pools** suit les HP, les MP et les autres réserves des caractéristiques de Roleplay du persona dans chaque chat, en partant des valeurs de sa fiche. Les attributs gardent les valeurs de la fiche. **Outfit** est une courte ligne qui décrit ce que porte ton persona, indépendamment de la garde-robe. Pour **Custom fields**, saisis un nom par ligne sous **Custom field names** (noms des champs personnalisés). Un chat sans champs de persona commence avec ces champs et avec les **Tracker custom fields** (champs personnalisés du tracker) de ton persona, que l'agent remplit. Dans tous les chats, un champ désactivé disparaît du prompt de l'agent, des trackers et de l'état du tracker envoyé dans les prompts. Les valeurs déjà enregistrées sont conservées et reviennent quand tu réactives le champ. Voir [Couleurs des personnages et Caractéristiques de Roleplay](../characters/colors-and-stats.md).

### Custom Tracker

Suit des champs que tu définis toi-même, comme des monnaies, des compteurs ou des indicateurs. Utilise-le quand les trackers intégrés ne couvrent pas un besoin de ton histoire.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Add as prompt section** (activé par défaut).

### Inventory Tracker

Suit l'argent, l'équipement porté et les objets transportés sous forme de trois listes structurées. Les noms en double sont fusionnés, et les lignes verrouillées restent inchangées lors des passages suivants du tracker.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Add as prompt section** (activé par défaut). Le HUD et le Tracker panel permettent de modifier et de verrouiller chaque nom et chaque quantité.

### Quartermaster

Gère l'inventaire du persona actif, ses emplacements d'équipement, les quantités et les lieux de stockage des objets, ainsi que les tenues enregistrées. Il lit l'histoire après les réponses et applique les changements d'objets. Un panneau flottant et le Tracker panel permettent de modifier le même inventaire à la main. Les illustrations des objets et des tenues sont facultatives.

- **Phase** : Post-processing, avec le contexte de l'inventaire transmis aux réponses suivantes.
- **Où ça marche** : Roleplay. Il suit le persona actif, pas les membres de l'équipe ni les PNJ.
- **Disponibilité** : nécessite Engine **2.5.3+**.
- **Installation** : installe-le et redémarre lorsque cela t'est demandé. Dans chaque chat Roleplay, active les agents dans **Chat settings → Agents**, ajoute Quartermaster sous **Tracker agents** et choisis sa connexion au modèle. Ouvre le panneau flottant avec le bouton de lancement situé au-dessus du Tracker panel.
- **Contrôles clés** : équiper et ranger des objets, enregistrer des tenues, restaurer l'inventaire ou annuler les derniers changements du tracker, et exporter ou importer la configuration d'un chat. La génération d'images utilise sa propre connexion d'images. Consulte le [guide du package Quartermaster](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/quartermaster/README.md) avant d'activer la macro d'apparence ou le remplacement de l'avatar.

### Relationship Tracker

Tient à jour un réseau de relations modifiable pour les fiches de personnage d'un chat Roleplay de groupe, ainsi que la façon dont chaque personnage voit le persona actif. Les relations sont positives, neutres, négatives ou compliquées. Les verrouillages manuels protègent tes modifications contre les changements automatiques.

- **Phase** : Post-processing, avec le contexte des relations transmis aux réponses suivantes.
- **Où ça marche** : chats Roleplay de groupe.
- **Disponibilité** : nécessite Engine **2.4.4+** (avant 4.0.0).
- **Installation** : installe-le et redémarre lorsque cela t'est demandé. Dans chaque chat Roleplay, active les agents dans **Chat settings → Agents**, ajoute-le sous **Tracker agents** et choisis sa connexion au modèle. Le réseau apparaît dans le Tracker panel. Sélectionne-y une fois **All relationships** (toutes les relations) ou **Scene-only relationships** (relations de la scène uniquement) pour démarrer le chat.
- **Contrôles clés** : **All relationships** ou **Scene-only relationships** pour le contexte du prompt, **Update from history** (actualiser depuis l'historique) pour analyser les messages récents, la modification et le verrouillage manuels, et **Resume automatic updates** (reprendre les mises à jour automatiques). **Context size** (taille du contexte, 5 messages par défaut), **Presence lookback** (historique de présence, 15 par défaut) et le nombre de messages analysés dans l'historique sont des réglages distincts. Consulte le [guide du package Relationship Tracker](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/relationship-tracker/README.md).

### Memory Nag

Conserve un petit coffre de souvenirs modifiable pour chaque chat Roleplay. Il analyse le chat par lots, classe les souvenirs selon les participants actuels et passés, et déplace les souvenirs réglés vers une liste Resolved, depuis laquelle tu peux les restaurer. Un souvenir peut conserver mot pour mot une courte réplique lorsque la formulation exacte compte.

Après chaque réponse, Marinara utilise une correspondance de mots pour ne transmettre au tracker que les souvenirs actifs les plus pertinents. Le tracker décide si la scène justifie un rappel et ne peut choisir que parmi ces souvenirs. Il ne peut pas créer de nouveau souvenir pendant le rappel.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay uniquement.
- **Réglages clés** : **Vault scan connection** (connexion d'analyse du coffre, par défaut la connexion de l'agent), **Messages per batch** (messages par lot, 20), **Maximum memories created per character** (nombre maximal de souvenirs créés par personnage, 10), **Maximum memories considered per character** (nombre maximal de souvenirs examinés par personnage, 5) et **Maximum memories injected** (nombre maximal de souvenirs injectés, 3). Utilise **Create memories** (créer des souvenirs) pour le premier remplissage et **Open vault** (ouvrir le coffre) pour rechercher, ajouter, modifier, résoudre, restaurer ou supprimer des souvenirs.
- **Placement dans le prompt** : sans marqueur de preset, les rappels choisis sont ajoutés au prompt de la réponse suivante au sein de `<context><memory_nags>…</memory_nags></context>`. Ajoute une section Memory Nag Agent pour les placer toi-même.
- **Données** : le coffre appartient à un seul chat et reste enregistré si le package est désactivé ou désinstallé. La suppression d'un souvenir est définitive et demande toujours confirmation.

### World Maps

Ajoute à une histoire des lieux imbriqués et des liens spatiaux. Tu crées des régions, des zones, des salles et des connexions, tu te déplaces d'un lieu à l'autre, et ta position actuelle est ajoutée au prompt comme contexte. Game mode reçoit aussi une vue carte du monde.

- **Intégration** : package de fonctionnalité, avec une interface de carte et du contexte de chat, au lieu d'un agent lié à une phase de génération.
- **Où ça marche** : Roleplay et Game.
- **Réglages clés** : active-le pour un chat Roleplay dans **Chat settings → Agents**, ou choisis-le à la création d'une partie et gère-le dans les réglages de cette partie. L'installer ou le retirer demande un redémarrage.
- **Guide complet** : [World Maps : installation, création et déplacements](hierarchical-maps.md).

## Misc agents

Les Misc agents ajoutent des extras comme des images, de la musique, des réactions du public et des mises à jour de fiches. Ce groupe contient aussi des packages de fonctionnalité comme Calls, Storyboard et 2D and 3D Avatars, ainsi que les jeux de chat Conversation (de Last Card à Five Letters), qu'**Agent organizer** classe sous **Jeux de chat**.

### Echo Chamber

Simule un public en direct qui réagit à ta scène, dans un widget **Echo** flottant dans la zone de chat. Il dévoile une nouvelle réaction toutes les 30 secondes par défaut. Tu peux modifier cet intervalle dans ses réglages, de 1 à 300 secondes.

- **Phase** : Parallel.
- **Où ça marche** : Roleplay.
- **Réglages clés** : choisis un style comme **AO3 / Wattpad**, **Twitter / Reddit**, **4chan**, **Constructive**, **Hype squad** ou **Harbingers**. Le widget propose **Re-run Echo Chamber** (relancer Echo Chamber) et **Clear messages** (effacer les messages).

### Long-Term Memory

Extrait des souvenirs durables des messages du chat, des résumés de chat, des fiches de personnage et des lorebooks vers un coffre appartenant au package, puis rappelle le contexte pertinent avant la réponse principale. Il permet de parcourir le coffre, d'importer des sources, de relire les brouillons en attente et de placer le contexte sur un marqueur de preset.

- **Intégration** : package de fonctionnalité, avec du contexte avant la génération et une interface de gestion de la mémoire.
- **Où ça marche** : Conversation, Roleplay et Game.
- **Réglages clés** : budget de tokens du rappel (128-16 384), seuil de score, contexte des messages récents (1-20), style de rappel, pondérations de recherche, inclusion des souvenirs résolus, préambule de rappel, réglages d'extraction, limites de sources, modèles de prompt, extraction de mots-clés par l'IA et extraction en Game mode.
- **Données** : **Back up** (sauvegarder) et **Restore a backup** (restaurer une sauvegarde), dans le menu **⋯** de Memory vault, servent à exporter ou remplacer le coffre, les brouillons et les réglages. **Delete all data** (supprimer toutes les données) efface définitivement les souvenirs, les brouillons, l'activité et les index, mais conserve les réglages. La désinstallation conserve le coffre pour une réinstallation ultérieure. L'installer, le mettre à jour ou le retirer demande un redémarrage.
- **Compatibilité** : Engine `2.5.3` jusqu'à `4.0.0` exclu. Permissions : `agent-runtime`, `chat-read`, `chat-write`, `routes`, `storage`, `ui`.

### Illustrator

Crée des images et des vidéos. Il rédige des prompts visuels pour les moments importants et les envoie à ton service d'images ou de vidéo.

- **Phase** : Post-processing.
- **Où il fonctionne** : Roleplay. Game mode utilise à la place l'interrupteur **Illustrator de Game** dans **Réglages du chat**, et installer Illustrator ajoute aussi les selfies de Conversation.
- **Réglages principaux** : **Intervalle de génération d'images** et **Intervalle de génération vidéo**, définis par chat (voir [Régler la fréquence des illustrations](../media/illustrator-agent.md#control-how-often-it-draws)). Les réglages comprennent **Modèle rédacteur de prompts**, **Style d'image**, **Joindre l'apparence de la fiche** et **Envoyer l'avatar en référence**. Pour la configuration complète, voir [Agent Illustrator](../media/illustrator-agent.md).

### Lorebook Keeper

Crée et met à jour des entrées de lorebook à partir des faits importants de ton chat : tes notes d'univers s'étoffent au fil du jeu.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay. En Game mode, une variante de fin de session, **Game session keeper**, fait le même travail.
- **Réglages clés** : par défaut, il s'exécute une fois tous les 8 messages, les tiens et ceux de l'IA. **Lorebook cible** détermine la destination des entrées, avec une option de sélection automatique. Les prompts avancés peuvent renvoyer le nom d'un lorebook accessible en écriture ou un alias comme `world`, `npc`, `scene` ou `player`. Les destinations d'alias manquantes sont créées et associées au chat. Si aucune destination n'est indiquée, Lorebook Keeper écrit dans un seul lorebook comme auparavant.

### Combat

Gère le combat : l'initiative, les PV et l'ordre des tours. Quand il est actif, un bouton **Encounter** (rencontre) apparaît au-dessus de la zone de saisie.

- **Phase** : Parallel.
- **Où ça marche** : Roleplay.
- **Réglages clés** : il comprend un outil de jet de dés pour résoudre les tours.

### Immersive HTML

Ajoute à la dernière réponse des éléments visuels issus de l'univers, par exemple une note ou un écran mis en forme, sans toucher à l'histoire.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay uniquement.
- **Réglages clés** : l'interrupteur **Hold message until rewrite**.

### Music DJ

Lit l'ambiance de la scène et joue une musique assortie. Il peut passer par Spotify, YouTube ou des fichiers audio locaux.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay et Game. En mode Conversation, les personnages lancent des morceaux avec la commande **Music** (musique).
- **Réglages clés** : le réglage **Music player** (lecteur de musique) choisit le fournisseur, et chaque fournisseur demande sa propre configuration. Pour la marche à suivre complète avec Spotify, YouTube et la musique locale, voir [Music DJ](../media/music.md).

### Haptic Feedback

Lit la narration et pilote en temps réel les jouets intimes connectés, via Intiface Central. Intiface Central doit déjà tourner avec un jouet connecté avant que tu actives cet agent.

- **Phase** : Post-processing.
- **Où ça marche** : Conversation, Roleplay et Game.
- **Réglages clés** : le choix **Touch sensitivity** (**Subtle**, **Standard** ou **Intense**) et le champ **Intiface URL** (URL Intiface). La sensibilité guide les choix de l'agent sans limiter la plage d'intensité `0.0-1.0` disponible. Pour la configuration complète, voir [Configurer Haptic Feedback](../integrations/haptic-feedback.md).

### CYOA Choices

Ajoute après chaque réponse des boutons de choix cliquables "What will you do?", pour une ambiance de livre dont tu es le héros (CYOA). Chaque bouton contient une action complète que tu envoies d'un clic.

- **Phase** : Post-processing.
- **Où ça marche** : Roleplay.
- **Réglages clés** : **Modifier** pour réécrire les choix et **Relancer** pour en générer de nouveaux. **Guidé** ouvre une fenêtre où tu écris ce que doivent faire les nouveaux choix, puis génère de nouveaux choix en suivant tes indications. Active **Ajouter les choix CYOA au brouillon** dans **Paramètres → Général → Saisie et édition** pour que les choix cliqués aillent dans ta zone de saisie.

### Storyboard

Prépare des storyboards fixes ou animés à partir des échanges Roleplay terminés et de la narration de Game. Des étapes de planification distinctes et une mise en forme adaptée à chaque fournisseur préservent l'ordre de l'histoire, l'identité des personnages et le style choisi sur les images-clés et les vidéos.

- **Intégration** : package d'agent ; Game et Roleplay utilisent ses modèles de prompt et ses réglages via l'intégration Storyboard d'Engine.
- **Où ça marche** : Roleplay et Game.
- **Réglages clés** : planificateurs image fixe ou animation, connexions d'images et de vidéo, nombre d'images-clés, durée, mode d'affichage, gestion des références de personnage, modèles d'épisode et de style pour Roleplay, et modèles d'illustration et de vidéo pour Game.
- **Compatibilité** : Engine `2.4.2` jusqu'à `4.0.0` exclu. Permissions : `agent-runtime`, `chat-read`, `prompt-context`, `storage`, `ui`. Aucun redémarrage nécessaire.
- **Guide complet** : [Agent Storyboard : Roleplay et Game mode](../game/storyboard.md).

### 2D Avatars

Affiche les personnages et les personas sous forme d'avatars 2D animés qui clignent des yeux, parlent et changent de visage à chaque réponse. Un avatar est soit un ensemble de sprites façon PNGTuber (tes sprites d'expression avec des images de clignement et de parole), soit un fichier d'avatar mesh (`.mavatar`).

- **Intégration** : package d'agent. Engine dessine les avatars. L'agent n'envoie aucune requête supplémentaire à tes connexions d'IA pendant que tu discutes.
- **Où ça marche** : Roleplay et Game, pour les personnages et les personas.
- **Disponibilité** : dans **Agent organizer** pour toutes les installations. Nécessite Marinara Engine 2.5.1 ou une version plus récente.
- **Réglages clés** : configure chaque avatar sur la page de l'agent, dans **Agents**. L'agent fournit aussi les prompts qui créent les images de clignement et de parole, ainsi qu'un avatar mesh, à partir d'un sprite.
- **Compatibilité** : Engine `2.5.1` jusqu'à `4.0.0` exclu, Capability API 1.73. Permissions : `agent-runtime`, `chat-read`, `storage`, `ui`. Aucun redémarrage nécessaire.
- **Guide complet** : [Avatars 2D et 3D](avatars.md).

### 3D Avatars

Affiche les personnages et les personas sous forme de modèles 3D animés qui clignent des yeux, parlent et changent de visage à chaque réponse. Il prend en charge les modèles VRM (`.vrm`, versions 0.x et 1.0) avec une animation au repos facultative (`.vrma`), les modèles MMD PMX, et les modèles GLB et FBX dotés d'un squelette d'animation, dont les os sont reconnus d'après leur nom.

- **Intégration** : package d'agent. Engine dessine les avatars. L'agent n'envoie aucune requête supplémentaire à tes connexions d'IA pendant que tu discutes.
- **Où ça marche** : Roleplay et Game, pour les personnages et les personas.
- **Disponibilité** : dans **Agent organizer** pour toutes les installations. Nécessite Marinara Engine 2.5.1 ou une version plus récente.
- **Réglages clés** : configure chaque avatar sur la page de l'agent, dans **Agents**.
- **Compatibilité** : la même que 2D Avatars.
- **Guide complet** : [Avatars 2D et 3D](avatars.md).

### Calls

Ajoute des appels audio et vidéo en direct avec les personnages de Conversation : appels que tu lances, appels entrants, transcriptions propres à l'appel, synthèse vocale, entrée micro et clips vidéo de personnage.

- **Intégration** : package de fonctionnalité pour Conversation, avec des contrôles dans la barre d'outils, dans le chat et dans Chat settings.
- **Où ça marche** : Conversation.
- **Réglages clés** : ouvre **Chat settings → Agents → Calls** pour activer les appels et régler la voix, le micro, la sonnerie et la vidéo. Voir [Appels audio et vidéo en Conversation](../conversation/calls.md). L'installer ou le retirer demande un redémarrage.

### Last Card

Ajoute une table avec application des règles pour Last Card, un jeu de cartes où l'on associe couleurs et chiffres, pour toi et les personnages de Conversation, avec des règles maison et de deux à dix joueurs.

- **Intégration** : package de jeu pour Conversation.
- **Où ça marche** : Conversation.
- **Réglages clés** : lance-le depuis le sélecteur de jeux ou avec `/lastcard`, puis choisis les joueurs et les règles maison. L'installer demande un redémarrage. Le retirer, non.

### Chess

Ajoute un échiquier en tête-à-tête avec vérification des coups légaux, détection de l'échec et de l'échec et mat, pièces capturées et tours de l'adversaire joués dans son personnage.

- **Intégration** : package de jeu pour Conversation.
- **Où ça marche** : Conversation.
- **Réglages clés** : lance-le depuis le sélecteur de jeux ou avec `/chess`, puis choisis l'adversaire et ta couleur. L'installer demande un redémarrage. Le retirer, non.

### Poker

Ajoute une table de Texas Hold'em de deux à huit joueurs, avec blinds, tours d'enchères, pots secondaires, abattages et adversaires joués dans leur personnage.

- **Intégration** : package de jeu pour Conversation.
- **Où ça marche** : Conversation.
- **Réglages clés** : lance-le depuis le sélecteur de jeux ou avec `/poker`, puis choisis les joueurs, les jetons de départ et les blinds. L'installer demande un redémarrage. Le retirer, non.

### 8-Ball Pool

Ajoute une table de billard en tête-à-tête avec billes pleines et rayées, visée et puissance de tir, fautes, bille en main et tirs de l'adversaire joués dans son personnage.

- **Intégration** : package de jeu pour Conversation.
- **Où ça marche** : Conversation.
- **Réglages clés** : lance-le depuis le sélecteur de jeux ou avec `/8ball`, puis choisis l'adversaire. L'installer demande un redémarrage. Le retirer, non.

### Tic-Tac-Toe

Ajoute une grille de morpion en tête-à-tête avec symboles choisis ou aléatoires, gestion des tours, et détection de la victoire et du match nul.

- **Intégration** : package de jeu pour Conversation.
- **Où ça marche** : Conversation.
- **Réglages clés** : lance-le depuis le sélecteur de jeux ou avec `/tictactoe` (alias `/ttt`), puis choisis l'adversaire et ton symbole. L'installer demande un redémarrage. Le retirer, non.

### Rock-Paper-Scissors

Ajoute un match en tête-à-tête où les deux choix restent cachés jusqu'à la révélation.

- **Intégration** : package de jeu pour Conversation.
- **Où ça marche** : Conversation.
- **Réglages clés** : lance-le depuis le sélecteur de jeux ou avec `/rps`, puis choisis l'adversaire et un match au meilleur des trois, cinq ou sept manches. L'installer demande un redémarrage. Le retirer, non.

### Blackjack

Ajoute une table de blackjack contre la banque pour les personnages de Conversation.

- **Intégration** : package de jeu pour Conversation.
- **Où ça marche** : Conversation.
- **Réglages clés** : lance une table avec `/blackjack` ou depuis le prompt d'un personnage, et active **Blackjack** sous **Chat settings → Agents → Commands** (réglages du chat → Agents → commandes) pour que les personnages puissent lancer une partie d'eux-mêmes. Son installation demande un redémarrage, pas sa désinstallation.

### Five Letters

Ajoute une course quotidienne pour trouver un mot de cinq lettres avec les personnages de Conversation.

- **Intégration** : package de jeu pour Conversation.
- **Où ça marche** : Conversation.
- **Réglages clés** : lance la partie du jour avec `/fiveletters`, et active **Five Letters** sous **Chat settings → Agents → Commands** pour que les personnages puissent lancer d'eux-mêmes la partie du jour. Son installation demande un redémarrage, pas sa désinstallation.

## Guides associés

- [Vue d'ensemble des agents](agents-overview.md)
- [Agent Illustrator](../media/illustrator-agent.md)
- [Music DJ](../media/music.md)
- [Configurer Haptic Feedback](../integrations/haptic-feedback.md)
- [Sources de connaissances](knowledge-sources.md)
- [Narrative Director et Secret plot](../roleplay/narrative-director.md)
- [Appels audio et vidéo en Conversation](../conversation/calls.md)
- [Jeux de table en Conversation](../conversation/table-games.md)
