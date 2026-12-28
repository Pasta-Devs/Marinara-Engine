# Multijoueur facultatif

Le ticket [#6790](https://github.com/Pasta-Devs/Marinara-Engine/issues/6790) suit la création des salons et le ticket [#10984](https://github.com/Pasta-Devs/Marinara-Engine/issues/10984) le jeu en équipe.

<a id="smallest-architecture"></a>

## Architecture minimale

Un hôte possède un nouveau chat partagé, l'état de jeu enregistré et ses connexions IA. Il choisit les participants humains et IA sans plafond fixe de personnes ou de fiches. Conversation, Roleplay et Game conservent leurs modes. Une invitation ne partage jamais un ancien historique privé.

Le transport retenu est un serveur HTTPS dédié avec de petites actions JSON et de l'interrogation longue bornée. Fastify, Node HTTPS et Zod sont déjà installés. WebRTC ajouterait signalisation, configuration ICE/TURN et contraintes de durée de vie de l'onglet hôte mobile ; WebSocket nécessiterait une autre dépendance serveur et un analyseur de flux. Les chats privés partagés utilisent HTTPS : aucun de ces ajouts n'est donc nécessaire. C'est l'unique transport du salon. Le serveur n'enregistre que les opérations de salon, jamais l'API Engine ordinaire. La connexion invité-hôte est directe, sans relais central. Une invitation ne donne accès ni aux fichiers, bibliothèques, réglages, identifiants ni aux autres chats du pair. Garde le port d'administration Engine privé ; seul le port distinct du salon figure dans l'invitation.

L'Engine de confiance de l'invité se connecte à l'hôte. TLS doit valider la chaîne de certificats et le nom d'hôte. L'invitation fixe aussi l'empreinte du certificat de l'hôte. Vérifie cette empreinte avant d'envoyer un mot de passe ou un persona. Ne suis pas les redirections, ne passe pas à HTTP, ne désactive pas la validation des certificats et ne configure pas automatiquement de redirection sur le routeur. L'hôte peut définir `MULTIPLAYER_SSL_CERT` et `MULTIPLAYER_SSL_KEY` pour le salon. Si les deux valeurs sont vides, le serveur du salon utilise la paire `SSL_CERT` et `SSL_KEY` existante. Si l'hôte ne renseigne qu'une des deux valeurs, il ne peut pas héberger le salon. Voir [Configurer HTTPS](../settings/multiplayer.md#prepare-the-hosts-https-address).

La vue de l'invité utilise le code de confiance livré avec Marinara. Elle s'exécute dans un bac à sable à origine opaque, sans accès au réseau, aux téléchargements, à la navigation, au stockage, au pont natif ou aux fonctions d'administration. Un MessageChannel authentifié ne transporte que les données du salon validées pour cet invité et un petit ensemble explicite d'actions. La fenêtre parente fournit les préférences locales d'affichage. Les pairs ne peuvent fournir ni styles, ni code, ni URL à consulter, ni appels arbitraires à l'API. Une scène partagée contient un nombre fixe d'échantillons de couleur ou de son. À la demande, le destinataire dessine les pixels sur un canevas ou lit les échantillons avec Web Audio. Le texte des pairs s'affiche comme du texte. Les moteurs de rendu enrichi des chats restent en dehors de ce périmètre. L'application Android injecte un pont natif dans chaque cadre. Elle ne doit pas servir de client invité avant la mise en place d'un contexte sans pont et sa vérification sur un appareil physique.

<a id="trust-boundaries"></a>

## Frontières de confiance

| Frontière | Contrôle |
| --- | --- |
| Administrateur local vers contrôleur de salon | Basic Auth, CSRF, validation d'hôte et contrôles d'authentification locale native existants restent intacts. |
| Engine invité vers serveur du pair | HTTPS, liaison d'empreinte, mot de passe distinct, approbation, sessions aléatoires temporaires et requêtes bornées. |
| Pair vers invité de confiance | Schémas versionnés stricts des deux côtés à la réception, projections de taille limitée, bac à sable opaque et CSP restrictive. |
| Participant vers état du chat/jeu | Identité et propriété dérivées de la session authentifiée ; aucun rôle, route ou demande de génération choisi par le pair. |
| Salon vers génération et outils | Correspondance des opérations contrôlée par l'hôte, verrou de génération existant, règles explicites de commandes/outils et barrière de préparation Game. |
| État partagé vers historique | Liste autorisée de champs visibles ; exclusion des identifiants, prompts de débogage, raisonnements, notes privées, bibliothèques étrangères et état caché du GM. |

Un pair authentifié reste non fiable. Le texte du prompt reste intact ; l'autorisation est imposée par le code, pas par l'échappement du prompt ni une demande au modèle d'être prudent. L'hôte et ses fournisseurs IA peuvent lire le contenu partagé. Comme toute connexion directe, ce modèle révèle à l'hôte l'adresse IP de l'Engine connecté. Aucune autre donnée de bibliothèque ou d'appareil de l'invité ne fait partie du protocole. Cela ne promet pas de protection contre toute faille de navigateur ou de système.

<a id="activation-and-lifetime"></a>

## Activation et durée de vie

`MULTIPLAYER_ENABLED=true` est un prérequis appliqué uniquement au redémarrage. Valeurs absentes, fausses ou invalides désactivent le multijoueur. Une activation distincte dans Settings est nécessaire ; aucun de ces réglages ne démarre le réseau. Héberger et rejoindre exigent chacun une action explicite. Un redémarrage ne restaure jamais un salon actif. Stop, Kick et Leave révoquent les identifiants concernés et empêchent les actions ultérieures ou livraisons tardives.

Tant que l'une des deux autorisations manque, il n'y a ni recherche de sessions, ni vérification de disponibilité des certificats, ni interrogation hôte/invité, ni tâche autonome de salon. Le serveur lit les indicateurs ; le client met en cache une lecture de disponibilité, actualisable par une action explicite de Settings. Les appels directs aux API désactivées restent refusés. Le nettoyage des sessions enregistrées attend l'activation, sans reprendre le réseau.

<a id="proof-before-enabling-the-feature"></a>

## Preuves avant activation

- Prouver qu'un texte malveillant ne peut ni s'exécuter, ni charger des ressources, naviguer, télécharger, atteindre les API locales ou invoquer un pont natif dans le contexte invité pris en charge.
- Prouver que les autorisations désactivées, l'admission non authentifiée, la propriété, la projection d'état privé, le trafic borné et la révocation refusent les accès non permis.
- Réutiliser génération, commandes et autonomie via un seul coordinateur hôte. Publier la matrice de compatibilité par commande avec restrictions explicites.
- Prouver que deux joueurs Game ne produisent qu'un tour, après soumission ou passage explicite de chacun ; reprises, déconnexions, annulation et redémarrage ne doivent pas appliquer l'état deux fois.
- Tester configuration, tiroir, barre latérale et zone de saisie existants sur ordinateur et mobile, avec Leave/Stop et récupération clairs. Consigner les lacunes de test sur appareils physiques.

Les étapes incomplètes restent désactivées. Les trois modes et leurs frontières de sécurité sont nécessaires avant de déclarer #6790 terminé.

<a id="command-and-feature-compatibility"></a>

## Compatibilité des commandes et fonctions

Les actions du salon passent par le coordinateur hôte authentifié. Cette table décrit la frontière, pas une permission d'exécuter des commandes arbitraires chez un pair. Une commande rejetée est expliquée dans la zone de saisie ; l'invité ne l'exécute jamais.

| Fonction | Appelant et exécution | Résultat partagé et règle de tour |
| --- | --- | --- |
| Messages humains, `/send` | Participant admis ; l'hôte crée un message utilisateur attribué. `/send` supprime la réponse automatique. | Texte public. Conversation/Roleplay sérialisent les envois acceptés avec la génération ; un expéditeur occupé conserve son brouillon. Game passe uniquement par la collecte du tour. |
| `/roll`, `/r`, `/dice` | Participant admis ; analyseur borné et lanceur de dés Engine existants exécutés sur l'hôte. | Résultat textuel attribué. Dans Game, le lancer reste l'action soumise de ce joueur jusqu'à la clôture du tour. |
| Générer, `/trigger` | Participant admis ; une réservation persistante de génération de l'hôte et le verrou existant. | Narration IA enregistrée et filtrée. Game refuse les déclenchements indépendants ; seule la préparation complète déclenche la résolution. |
| Autres commandes slash | Indisponibles tant que leur autorisation de salon n'est pas auditée et ajoutée explicitement. | Aucune insertion de rôle système, usurpation, navigation/édition de chats privés, action de galerie/appareil ou exécution locale arbitraire. |
| Réponses de groupe | Liste IA approuvée choisie par l'hôte et génération séquentielle/Smart/manuelle existante. | Identité IA distincte des instantanés de personas humaines. `{{user}}` utilise la persona vérifiée de l'hôte, jamais le dernier invité à avoir parlé. |
| Emplois du temps et autonomie Conversation | Planificateur serveur, logique de candidats/intentions, délais de récupération et d'occupation existants ; passage par la même réservation de salon. | Aucun planificateur invité. Salons arrêtés/en pause et Game ne génèrent pas par minuteur. Sans vue humaine ni pair admis observé pendant 45 secondes, l'autonomie se suspend. |
| Conversation `schedule_update`, `memory`, `react` | Gestionnaires Engine existants soumis aux règles du salon. | Changements d'emploi du temps/mémoire locaux au salon ; réactions ciblant ce chat, sans image personnalisée. Aucun changement global de mémoire de personnage ou de présence. |
| Notes, rappels, lancers, murmures et masques Roleplay | Analyse des commandes et gestionnaire hôte existants ; les identifiants des participants approuvés déterminent les destinataires. | Les notes privées restent privées. Un murmure apparaît seulement dans l'instantané filtré du destinataire ; l'hôte possède toujours les données enregistrées. La vérité d'un masque ne quitte jamais l'hôte : les instantanés des invités contiennent seulement sa formule. Les agents du salon ne lisent jamais les murmures ni la vérité d'un masque, puisque chaque participant voit ce qu'ils produisent. |
| Scènes entre chats et rappels du navigateur | Restreints : le flux ordinaire crée/ouvre des chats privés liés ou utilise un minuteur local au navigateur. | Décris une scène dans l'historique partagé ; utilise les emplois du temps Conversation coordonnés par l'hôte pour les messages autonomes. Aucune commande reçue ne crée de chat privé ni de rappel local. |
| Lorebooks et souvenirs | Livres joints/appartenant au salon vérifiés par l'hôte et souvenirs de conversation locaux au salon. | Contexte du prompt uniquement, pas d'export de bibliothèque. Livres globaux implicites, chats privés liés et souvenirs globaux de fiches sont exclus. |
| Suivis Engine, dés, état, résumés et variables | Listes autorisées explicites dans le véritable exécuteur d'outils/agents, pas seulement dans les prompts. | Champs publics sûrs projetables ; sorties brutes d'agents, raisonnement caché, prompts de débogage et champs privés du GM restent masqués. Les effets Game dépendent de la réservation du tour. |
| Actions, choix, tests, inventaire et fiches en Game Mode | L'hôte configure et démarre la partie avec les mécanismes de génération existants. Les effets déterministes de fin de tour ne sont enregistrés qu'une fois. | L'hôte peut envoyer son action depuis l'écran Game ou le salon. Les invités voient leurs caractéristiques et leur sac, les quêtes publiques, les lieux découverts et les choix qui leur sont accessibles. Choisir un objet, une capacité, une destination ou une suggestion remplit le brouillon. Le serveur attend toujours une action ou un passage pour chaque joueur requis. |
| Modification du personnage d'un invité | Hors combat, un invité qui occupe une place peut modifier le texte de sa propre fiche avant d'envoyer son action ou de passer son tour. | L'hôte vérifie le tour, le propriétaire de la fiche et la version que l'invité a vue. Le joueur peut aussi choisir des champs de progression et de l'ensemble de règles. L'hôte recalcule les options disponibles, valide le choix et vérifie à qui appartient le personnage. Il garde le contrôle de l'identité du joueur et de l'expérience gagnée. |
| Sac et équipement de l'invité | Ce même invité peut renommer ou diviser une pile, équiper, lier ou activer une pièce d'équipement et donner des objets ordinaires à un autre joueur. | L'hôte vérifie le propriétaire du sac et la version de l'objet, applique les règles du jeu et conserve un reçu. Une nouvelle tentative ne transfère aucun objet supplémentaire. Seul le destinataire désigné peut accepter une offre d'équipement. L'hôte vérifie la pile d'origine et applique les dégâts de contact au destinataire. L'offre expire dès que l'un des deux joueurs valide son tour. |
| **Use and submit turn** (utiliser et envoyer le tour) | Un joueur utilise un objet de son sac régi par l'ensemble de règles. | L'hôte enregistre ensemble l'effet, l'objet ou la charge consommée et l'action du joueur. Le GM reçoit le résultat quand tout le monde est prêt. Les autres invités voient l'action sans ses résultats privés. L'action qui a consommé l'objet ou la charge reste dans le chat même si le joueur est retiré ou la session terminée. |
| Combats Classic, Tactical et avec un ensemble de règles | L'hôte dirige le combat. Chaque invité commande le personnage associé à sa place dans le combat en cours dans le salon. | L'invité voit le plateau et les actions permises à son personnage. L'hôte peut remplacer un joueur déconnecté. À chaque commande, le serveur vérifie le combat, le tour et le propriétaire du personnage. |
| Réponses suggérées et dés | En mode Conversation et en Roleplay, un invité peut choisir une réponse suggérée. Le sélecteur de dés fonctionne dans les trois modes. | Les deux commandes préparent un texte que le joueur peut relire avant l'envoi. |
| Carte de l'équipe et épreuves chronométrées | Seuls les lieux découverts et les épreuves visibles pour le joueur arrivent sur son écran. | Choisir une destination prépare un brouillon. Pour les épreuves chronométrées et les mini-jeux de l'équipe, les résultats déclarés par le joueur ne sont envoyés qu'à sa demande. |
| Aperçus de scène | L'hôte peut partager un aperçu et décider si les invités peuvent le remplacer. L'expéditeur ou l'hôte peut l'effacer. | L'hôte conserve un seul aperçu en mémoire. Il contient une image de 224 × 126 pixels, neuf images de 72 × 40 pixels ou 80 000 échantillons audio mono. L'Engine qui reçoit l'aperçu n'ouvre jamais de fichier d'un pair. |
| Outils personnalisés, Game Experiences et intégrations d'appareils | L'hôte détermine les ensembles de règles installés et propose les choix pris en charge. | Un invité ne peut pas exécuter le code d'un pair, accéder aux commandes natives, installer des paquets via une invitation ou occuper la place privée de quelqu'un d'autre dans un jeu en mode Conversation. |

Les noms des joueurs accompagnent leurs messages dans l'historique envoyé au modèle. L'hôte associe les fiches des joueurs aux identifiants des participants pendant la configuration. Si celle-ci crée deux fiches sans propriétaire au même nom, une nouvelle tentative recrée les entrées ambiguës et conserve les fiches déjà attribuées. L'hôte applique les modifications de l'inventaire, de l'équipe et des outils de suivi pendant le tour réservé, même si l'écran Game est fermé.

Les clients invités de la version 1 qui prennent en charge la vue étendue envoient `X-Marinara-Adventure: 1`. Sans cet en-tête, l'hôte omet les données étendues de l'aventure, les suggestions, la scène, les offres d'équipement, les commandes du sac et les nouveaux champs de combat. Les anciens clients invités refusent les champs inconnus. L'en-tête détermine uniquement la structure de la réponse. Les mêmes contrôles de visibilité et de propriété s'appliquent dans les deux cas.

<a id="recovery-and-limits"></a>

## Récupération et limites

Chaque participant authentifié possède une séquence d'actions monotone persistante et des reçus d'opérations bornés. Une nouvelle tentative retourne le résultat précédent ; une répétition reste périmée après la sortie de son reçu du cache de 128 entrées. Les instantanés de persona des messages ne changent jamais lors d'un changement ultérieur de persona. Les noms humains et IA doivent être sans ambiguïté pour les murmures/tests ciblés.

Les noms d'affichage et de persona sont publics : ils ne prouvent donc jamais à qui appartient une place. Un joueur qui part ou devient inactif ne retrouve son ancienne place que si son Engine présente la clé de reconnexion privée de cette place : le jeton de session de l'admission qui l'a placé la première fois, renvoyé comme jeton porteur (bearer) de la nouvelle demande pour rejoindre. Sans elle, une demande qui utilise les mêmes noms reçoit un conflit de nom et les sessions de la place restent intactes. Les deux Engines ne gardent la clé qu'en mémoire. Après un redémarrage de l'Engine invité, l'hôte retire l'ancienne place avant que ce joueur puisse réutiliser le même persona.

Les changements de persona Game s'appliquent à la prochaine frontière de tour. Fiches existantes, statistiques actuelles, propriété de l'inventaire et clés de confidentialité des suivis suivent l'identité stable du participant ; les anciens messages gardent leur attribution. Si un NPC prend le nom demandé entre-temps, l'ancienne persona reste active et le joueur voit un conflit de nom. Passages, retraits, pauses et reprises de l'hôte laissent des événements localisés dans le même historique.

Game Mode enregistre les participants requis, chaque révision d'une action envoyée et une réservation unique pour la résolution dans les métadonnées existantes du chat. La collecte des actions et l'enregistrement des messages attribués passent par la file des métadonnées, puis par la transaction de stockage. Les appels au fournisseur se font hors de cette transaction. Stop annule le signal de l'opération de confiance. Les écritures tardives du salon doivent toujours correspondre à la réservation active. En cas d'interruption, le tour attend une décision de l'hôte. Si le GM n'a pas encore répondu, **Try the round again** (réessayer le tour) réutilise les actions envoyées. Si le GM a répondu mais que l'enregistrement des modifications des personnages a échoué, **Try the round again** ou **Resume session** (reprendre la session) termine l'enregistrement sans nouvel appel au modèle. Dans les autres cas, **Resume session** lance le tour suivant. Si la configuration échoue, l'hôte reste dans le hall pour la vérifier ou la relancer.

Le nombre de joueurs humains ou de personnages IA n'a pas de plafond fixe. La version 1 du protocole limite chaque action à 16 KiB, sauf les requêtes d'aperçu de scène qui peuvent atteindre 112 KiB. Un instantané peut contenir jusqu'à 256 KiB et 100 messages récents. Chaque message texte peut compter jusqu'à 8 000 caractères. Les files d'approbation, les sockets d'écoute, les requêtes, les interrogations longues, les sessions, les dérivations de mots de passe et les opérations de génération ont des limites. Une seule interrogation de pair est active par session et une seule interrogation du connecteur par Engine invité. Le protocole refuse la compression et les redirections. Les mots de passe et les jetons ne figurent jamais dans les URL ni dans les instantanés partagés.

Les grands salons dépendent des ressources de l'hôte, du débit et du contexte du modèle. Aucun participant n'est retiré silencieusement pour faire tenir une mise à jour. Si celle-ci dépasse le budget de transport, l'invité garde son dernier état valide et peut partir ; l'hôte peut toujours gérer le salon et réduire les données pour rétablir les interrogations.

<a id="verification-record"></a>

## Registre de vérification

Les preuves automatisées utilisent un stockage jetable, une autorité de certification locale de test et des fournisseurs simulés. Elles ne modifient ni certificats, ni données, ni connexions IA de l'utilisateur.

- `multiplayer-peer-security.regression.ts` : vérification chaîne TLS/nom/empreinte avant divulgation HTTP, réponses malformées/trop grandes/avec redirection et annulation.
- `multiplayer-peer-server-security.regression.ts` : routes de salon uniquement, limites de corps/en-têtes/sortie/fréquence/concurrence et arrêt immédiat de l'écoute.
- `multiplayer-seat-key-security.regression.ts` : des noms copiés ou une mauvaise clé de reconnexion ne prennent jamais une place ni ses murmures ; le détenteur de la clé retrouve la même place, et la clé n'atteint jamais les autres participants ni les données de chat enregistrées.
- `multiplayer-room.regression.ts` : deux Engines, admission, propriété, historique filtré, révocation/répétition, sérialisation de génération et tours/récupération Game à deux joueurs.
- `multiplayer-session-flows.regression.ts` : deux Engines via HTTPS avec véritables runtimes de génération/Game, fournisseur simulé et tours complets Conversation, Roleplay et Game.
- `multiplayer-generation-policy.regression.ts` et `generation-output.regression.ts` : restrictions d'exécuteur, exclusion des bibliothèques privées, identités locales au prompt, verrou partagé et sémantique de fin.
- `multiplayer-autonomy-security.regression.ts` : réutilisation du planificateur, horloge d'activité du salon, autorité unique et courses Stop.
- `multiplayer-game-runtime.regression.ts` : configuration/démarrage/introduction Game, effets déterministes, écritures périmées et configuration interrompue.
- `multiplayer-game-persona.regression.ts` et `multiplayer-game-projection.regression.ts` : migration de propriété de persona, résolution de collisions, filtrage par public et suivis publics bornés.
- `e2e/multiplayer-guest-isolation.e2e.ts` : bundle invité de production face au texte hostile et aux tentatives d'accès local/réseau/natif sur Chromium ordinateur, Chromium mobile et WebKit mobile.
- Les cas ciblés de configuration/contrôles couvrent avertissements d'admission, Players, hall Game, dispositions tactiles, clair/sombre et brouillons/nouvelles tentatives.

Avant fusion, relance `pnpm check`, les régressions Node pertinentes, `pnpm regression:prompt`, `pnpm smoke:ui` et la matrice navigateur ciblée sur le candidat final. Consigne résultats réels et révision dans le PR, termine CodeRabbit et une revue de sécurité ciblée, puis vérifie les appareils physiques pris en charge. L'émulation navigateur ne prouve pas le fonctionnement sur écran d'accueil d'un iPhone/iPad physique ou sur Android réel. L'enveloppe Android native reste désactivée comme invitée. Les résultats physiques restent en attente jusqu'à leur consignation ; ne déduis pas la prise en charge d'un profil de viewport.

L'invité est compilé en IIFE classique, car charger des modules ES depuis une origine opaque imposerait d'assouplir CORS. Le démarrage production/développement compile les ressources invitées locales fixes ; après modification du code invité avec le serveur de développement en marche, lance `node packages/client/scripts/build-multiplayer-guest.mjs` et recharge la vue. Le contrôle d'intégrité du lanceur inclut les deux ressources isolées.

Suivi des traductions : [#6854](https://github.com/Pasta-Devs/Marinara-Engine/issues/6854).
