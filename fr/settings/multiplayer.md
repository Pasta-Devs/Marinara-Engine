# Multijoueur

Partage une nouvelle session Conversation, Roleplay ou Game Mode avec des amis. Chacun fait tourner son propre Marinara. Seul l'hôte a besoin d'un compte IA pour les réponses. Tu peux utiliser un chat existant pour la configuration, mais ses messages, ses notes et ses souvenirs restent privés.

> **Attention :** Joue uniquement avec des personnes de confiance. L'hôte peut voir ton adresse réseau, conserver ce que tu partages et l'envoyer à ses services d'IA. Ne partage jamais d'identifiants, de clés API ni d'informations personnelles, et n'installe jamais de fichier, d'extension ou de client provenant d'un hôte.

## Activer le multijoueur

1. Définis `MULTIPLAYER_ENABLED=true` dans le fichier `.env` de Marinara de chaque joueur. Seule la valeur exacte `true` fonctionne. Pour trouver le fichier, consulte [Modifier le fichier .env](../CONFIGURATION.md#edit-the-env-file).
2. Redémarre chaque Marinara.
3. Ouvre **Paramètres → Avancé → Multijoueur**. Lis l'avertissement et sélectionne **Activer le multijoueur**.

Le multijoueur est désactivé par défaut. Ces étapes rendent les contrôles disponibles. Personne ne se connecte tant que tu n'héberges pas ou ne rejoins pas une session.

<a id="prepare-the-hosts-https-address"></a>

## Préparer l'adresse HTTPS de l'hôte

Choisis un nom que les Engines de tes invités peuvent joindre et un port séparé pour le salon, comme `7861`. Autorise tes joueurs à atteindre ce port à travers ton pare-feu. Garde le port habituel de Marinara privé. Marinara ne redirige pas les ports pour toi.

L'hôte a besoin d'un certificat pour ce nom, délivré par une autorité à laquelle les Engines des invités font confiance. Si tes `SSL_CERT` et `SSL_KEY` existants remplissent déjà ces deux conditions et que `MULTIPLAYER_SSL_CERT` et `MULTIPLAYER_SSL_KEY` sont vides, passe à [Héberger un salon](#host-a-room).

Par exemple, si tu utilises Tailscale, connecte tous les ordinateurs qui exécutent Marinara au même réseau privé Tailscale. Active MagicDNS et HTTPS dans les [réglages DNS de Tailscale](https://tailscale.com/docs/how-to/set-up-https-certificates). La délivrance d'un certificat inscrit le nom complet de l'appareil hôte dans un journal public.

1. Ouvre un terminal dans un dossier privé sur l'hôte. Remplace `host.example.ts.net` par le nom Tailscale complet de l'hôte et exécute la [commande de certificat](https://tailscale.com/docs/reference/tailscale-cli#cert).

   ```bash
   tailscale cert --cert-file=room.crt --key-file=room.key host.example.ts.net
   ```

2. Définis les deux chemins dans le fichier `.env` de l'hôte. Remplace les exemples par les chemins complets de tes fichiers. Garde la clé privée sur l'hôte.

   ```text
   MULTIPLAYER_SSL_CERT=/path/to/room.crt
   MULTIPLAYER_SSL_KEY=/path/to/room.key
   ```

3. Redémarre Marinara sur l'hôte. Utilise le même nom complet dans l'adresse du salon, par exemple `https://host.example.ts.net:7861`.

Ces deux réglages s'appliquent uniquement au salon. Quand les deux sont vides, le salon utilise `SSL_CERT` et `SSL_KEY`. N'en définir qu'un bloque l'hébergement. Renouvelle le certificat avant son expiration. Redémarre Marinara et envoie une nouvelle invitation quand le certificat change.

<a id="host-a-room"></a>

## Héberger un salon

1. Sélectionne **Créer une session partagée** ou **Jouer ensemble**. Vérifie la configuration, ton nom affiché et le texte du persona que tu partages.
2. Saisis **Ton adresse HTTPS multijoueur** et un mot de passe distinct pour le salon. Utilise au moins 12 caractères. Les espaces au début et à la fin ne comptent pas.
3. Sélectionne **Lancer l'hébergement**. Cela ouvre le port du salon.
4. Ouvre **Joueurs** et sélectionne **Copier le code d'invitation**. Envoie le code à tes invités. Envoie le mot de passe séparément.
5. Vérifie chaque demande dans **Joueurs**. Examine le personnage du joueur et sélectionne **Approuver** pour partager l'historique du salon.

Les invitations expirent après 30 minutes. **Remplacer l'invitation** et **Révoquer l'invitation** empêchent les nouveaux invités d'utiliser l'ancien code. Pour déconnecter un invité admis, sélectionne **Retirer le joueur**. Une session d'invité dure jusqu'à 12 heures.

## Rejoindre un salon

1. Ouvre **Rejoindre la session** dans ton propre Marinara. Colle le code dans **Code d'invitation** et sélectionne **Examiner l'invitation**.
2. Vérifie le nom du salon. Compare **Empreinte de l'hôte** avec l'hôte par un canal de confiance. Marinara vérifie la chaîne de certificats, le nom d'hôte et l'empreinte avant d'envoyer ton mot de passe.
3. Saisis le mot de passe du salon et vérifie le nom affiché et le texte du persona que tu partages.
4. Sélectionne **Demander à rejoindre**. Le salon s'ouvre quand l'hôte t'approuve.

Si l'invitation échoue, vérifie [l'adresse du salon et le certificat](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems). L'APK Termux ne permet pas de rejoindre un salon en tant qu'invité, et Marinara sur le téléphone lui-même n'a pas de multijoueur.

<a id="play-game-mode-as-a-party"></a>

## Jouer en équipe en Game Mode

1. En tant qu'hôte, vérifie l'équipe dans **Joueurs** et sélectionne **Démarrer la partie**. Les compagnons IA sont facultatifs.
2. En tant qu'invité, ouvre **État du jeu** pour consulter ton personnage, ton sac, les quêtes de l'équipe et les lieux découverts. Sélectionne un objet, une capacité, une destination ou une action suggérée pour l'ajouter à ton brouillon. **Lancer les dés** commence un jet modifiable dans un brouillon vide.
3. Avant d'envoyer, ouvre **Personnage** pour modifier ta **Fiche de personnage** ou gérer **Ton sac**. Consulte [Gérer ton personnage](#manage-your-character).
4. Choisis **Envoyer l'action** ou **Passer**. L'hôte peut aussi jouer depuis **Écran Game**. Utilise **Modifier l'action** pour changer ton action tant que l'équipe est encore en train de décider.

Le Game Master (le maître du jeu, ou GM) résout le round quand tout le monde est prêt. Les nouveaux joueurs et les changements de persona prennent effet au round suivant. Si quelqu'un se déconnecte, l'hôte peut attendre, choisir **Enregistrer un passage** pour ce joueur ou choisir **Retirer le joueur**.

L'hôte contrôle les réponses automatiques, **Mettre la session en pause** et **Reprendre la session**. La limite par défaut est de 100 tours de génération par session hébergée. Un tour de groupe ou la configuration d'une partie peut faire plusieurs appels au modèle.

Si un round s'arrête en cours de route, la partie attend l'hôte. **Réessayer le round** réutilise les actions envoyées si le GM n'a pas encore répondu. Sinon, **Reprendre la session** commence le round suivant.

Choisis **Quitter** pour te déconnecter en tant qu'invité ou **Arrêter l'hébergement** pour fermer le salon pour tout le monde. Désactiver le multijoueur ou redémarrer ton Engine met fin à sa connexion active. Marinara ne se reconnecte jamais automatiquement après un redémarrage.

<a id="manage-your-character"></a>

### Gérer ton personnage

En tant qu'invité, tu peux faire des changements entre les tours, pendant que l'équipe décide quoi faire. Après avoir envoyé ton action ou passé, attends le round suivant. Pendant un combat, utilise les contrôles de combat.

- Dans **Fiche de personnage**, change ta description, ta classe, tes capacités, tes forces ou tes faiblesses. Sélectionne **Enregistrer la fiche**. Cela modifie le personnage dans cette partie.
- Dans **Character progression** (progression du personnage), sélectionne un champ et une valeur, puis sélectionne **Appliquer la modification**. Tes options dépendent de l'ensemble de règles et du niveau de ton personnage.
- Dans **Ton sac**, choisis un objet. Tu peux le renommer ou diviser une pile. Pour partager un objet ordinaire, définis **Quantité**, choisis un joueur et sélectionne **Donner**. Pour donner un équipement, retire-le et délie-le d'abord. Choisis un joueur et sélectionne **Offer** (proposer).
- Quand quelqu'un te propose de l'équipement, sélectionne **Accept gear** (accepter l'équipement) ou **Refuser**. Un objet qui semble inoffensif peut quand même infliger des dégâts quand tu l'acceptes. La proposition expire dès que l'un de vous envoie son action ou passe.
- Les règles du jeu décident quels objets tu peux équiper, lier ou activer. Ces changements laissent ton tour ouvert.
- **Use and submit turn** (utiliser et envoyer le tour) consomme immédiatement l'objet ou une charge et indique au GM ce qui s'est passé. Tu ne peux pas modifier cette action ensuite. Pour décrire d'abord une action, choisis plutôt l'objet dans **État du jeu**.

### Se déplacer et combattre ensemble

- Dans **État du jeu**, ouvre **Party map** (carte de l'équipe) et choisis un lieu découvert. Cela ajoute une proposition de voyage à ton brouillon. Le GM décide où va l'équipe à la fin du round.
- Dans un combat, attends le tour de ton personnage. Sélectionne une action et suis les indications pour choisir une cible ou une case. Si tu perds ta connexion, l'hôte peut prendre le relais. Quand tu rejoins de nouveau la session, vérifie à qui est le tour avant d'agir.
- Ouvre **Party minigames** (mini-jeux de l'équipe) pour jouer à **Match the runes** (associer les runes) ou **Pick the lock** (crocheter la serrure). Tout le monde reçoit le même défi pour ce round. Pour un **Quick-time event** (événement de réflexes), lance le chronomètre quand tu es prêt. Sélectionne **Submit result as my action** (envoyer le résultat comme mon action) pour envoyer ton résultat au GM. Cela utilise ton tour.

<a id="share-a-scene"></a>

## Partager une scène

1. Ouvre **Shared scene** (scène partagée) dans le salon. Pour permettre aux joueurs de partager des aperçus, l'hôte sélectionne **Allow guests to replace the shared scene** (autoriser les invités à remplacer la scène partagée).
2. Choisis un fichier image ou audio de 24 Mo maximum. L'hôte peut aussi choisir une vidéo. Vérifie l'aperçu avant de le partager. L'audio dure jusqu'à 5 secondes, et une boucle vidéo muette couvre les 3 premières secondes.
3. Sélectionne **Share with everyone** (partager avec tout le monde). Toute personne dans le salon, y compris les joueurs qui rejoignent plus tard, peut ouvrir l'aperçu. Sélectionne **Lire** pour écouter l'audio ou lancer une boucle.
4. Pour retirer l'aperçu, l'expéditeur ou l'hôte sélectionne **Clear for everyone** (effacer pour tout le monde).

Le fichier original reste sur ton appareil. L'Engine de l'hôte conserve un aperçu jusqu'à ce que quelqu'un le remplace, l'efface ou arrête l'hébergement. Marinara exclut les aperçus de l'historique du chat et des requêtes à l'IA.

<a id="what-works-in-a-shared-room"></a>

## Ce qui fonctionne dans un salon partagé

Tout s'exécute sur l'Engine de l'hôte. Un invité n'exécute jamais de commande ni de code sur son propre Engine pour le salon, et si le salon n'autorise pas une commande, elle ne s'exécute pas et la zone de message explique pourquoi.

| Fonctionnalité | Dans un salon partagé |
| --- | --- |
| Messages et `/send` | Chaque joueur peut publier. `/send` publie sans réponse automatique. En Game Mode, les messages entrent dans le round. |
| `/roll`, `/r`, `/dice` | Chaque joueur peut lancer les dés. Le résultat s'affiche avec son nom. En Game Mode, un jet compte comme l'action de ce joueur pour le round. |
| Générer et `/trigger` | Chaque joueur peut demander une réponse en Conversation et en Roleplay. Game Mode n'a pas de déclenchement séparé : le round est résolu quand tout le monde est prêt. |
| Autres commandes slash | Indisponibles. |
| Chats de groupe | L'hôte choisit les personnages IA. `{{user}}` désigne le persona de l'hôte, pas le dernier invité qui a parlé. |
| Emplois du temps de Conversation | Seul l'hôte les exécute. Ils se mettent en pause quand aucun joueur n'a été vu depuis 45 secondes et ne s'exécutent jamais en Game Mode. |
| Souvenirs, changements d'emploi du temps, réactions | Ils restent dans le chat de ce salon. Ils ne modifient jamais les souvenirs d'un personnage dans d'autres chats. |
| Notes, chuchotements et masques de Roleplay | Les notes privées restent privées. Un chuchotement n'est visible que par le joueur auquel il est destiné, mais l'hôte stocke quand même ce chuchotement. Les invités voient seulement la formule d'un masque, jamais sa vérité. Les agents ne lisent jamais les chuchotements ni la vérité derrière un masque. |
| Scènes entre chats et rappels du navigateur | Indisponibles. Décris une scène dans le chat, ou utilise plutôt les emplois du temps de Conversation. |
| Lorebooks | Uniquement les recueils de faits sur ton univers que l'hôte a associés au salon. Les lorebooks globaux et les souvenirs d'autres chats sont exclus. |
| Trackers, résumés et état de Game | Les joueurs ne voient que les parties publiques. Le raisonnement caché, les prompts de débogage et les notes privées du GM restent chez l'hôte. |
| Actions, fiches et sacs de Game | Chaque invité voit ses propres statistiques et son sac, les quêtes publiques et les lieux découverts. Consulte [Jouer en équipe en Game Mode](#play-game-mode-as-a-party). |
| Combat | L'hôte gère le combat. Chaque invité dirige son propre personnage et ne peut agir qu'à son tour. |
| Réponses suggérées et dés | Sélectionner une réponse suggérée (Conversation et Roleplay) ou utiliser le sélecteur de dés (tous les modes) remplit ton brouillon pour que tu le vérifies avant l'envoi. |
| Outils personnalisés, extensions et appareils | Un invité ne peut pas exécuter le code d'un autre joueur, utiliser les fonctionnalités de l'appareil comme l'haptique, ni installer des packages par une invitation. |

Chaque message texte peut contenir jusqu'à 8 000 caractères. Le nombre de personnes ou de personnages IA qui peuvent participer n'a pas de limite fixe, mais un grand salon dépend de l'ordinateur de l'hôte, du réseau et de la fenêtre de contexte du modèle.

## Guides associés

- [Vue d'ensemble des réglages](settings-overview.md#the-advanced-tab)
- [Référence de configuration du serveur](../CONFIGURATION.md#optional-multiplayer)
- [Servir en HTTPS](../REMOTE_ACCESS.md#serving-over-https)
- [Dépannage : problèmes de connexion ou de tours en multijoueur](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)
