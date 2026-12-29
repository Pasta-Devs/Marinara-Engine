# Se connecter à un fournisseur d'IA

Pour discuter, Marinara Engine a besoin d'un modèle d'IA. Tu peux ajouter un compte pour un service d'IA, coller sa clé API et choisir un modèle. Une clé API est un code secret fourni par le service, qui permet à Marinara d'utiliser ton compte chez lui. Traite-la comme un mot de passe. Tu peux aussi utiliser le [Built-in model](local-model.md) (modèle intégré), un petit modèle qui tourne sur ton ordinateur sans clé.

## Ajouter un compte

Avant de commencer, procure-toi une clé API auprès d'un service que tu veux utiliser. La fenêtre **Add account** (ajouter un compte) propose un lien **Where do I find my key?** (où trouver ma clé ?) pour chaque service. Voici les pages qu'il ouvre pour les services courants.

- OpenRouter (propose des modèles gratuits) : `openrouter.ai/keys`
- NanoGPT : `nano-gpt.com/api`
- OpenAI : `platform.openai.com/api-keys`
- Anthropic : `console.anthropic.com/settings/keys`
- Google Gemini : `aistudio.google.com/apikey`

La plupart des services te demandent de créer un compte, et certains d'ajouter du crédit, avant qu'une clé fonctionne. Pour les autres services, voir [Fournisseurs d'IA pris en charge](providers-reference.md). Pour utiliser un modèle sur ton propre ordinateur sans clé, voir [Configuration du modèle intégré](local-model.md).

1. Clique sur **Connections** (Connexions) dans la barre du haut. Le panneau s'ouvre à droite. Si tu n'as encore aucun compte, il demande **Where do your models come from?** (d'où viennent tes modèles ?) et affiche quelques services. Clique sur un service (pas sur **Built-in model**). La fenêtre **Add account** s'ouvre sur l'étape de la clé. Passe à l'étape 4.
2. Clique sur **Add** (ajouter). **Add account** s'ouvre avec une liste unique de services.
3. Clique sur le service voulu. Cherche-le dans **Search providers** (rechercher des fournisseurs) ou filtre avec **Text** (texte), **Image**, **Video** (vidéo), **Voice** (voix), **Decision** (décision) ou **Music** (musique). Chaque vignette indique les types proposés par le service.
4. Clique sur **API key** (clé API) et colle ta clé. Clique sur le bouton en forme d'œil pour vérifier que tu l'as collée en entier.
5. Clique sur **Connect** (connecter). Marinara teste la clé. Quand elle fonctionne, tu vois **Connected** avec le nombre de modèles trouvés.
6. Sous **Found in … — use it for:**, chaque ligne correspond à une tâche comme **Main** ou **Images**. Coche les tâches à confier au modèle trouvé par Marinara. Si le service n'a pas de liste de modèles, saisis l'identifiant du modèle dans la ligne. Clique sur **Done** (terminé). Pour garder le compte sans lui donner de tâche, clique plutôt sur **Skip** (ignorer).
7. La fenêtre se ferme. Un message indique les tâches que le compte assure désormais ou, après **Skip**, son nombre de modèles. Pour ajouter d'autres modèles, clique sur **⋯** sur le compte et choisis **Add model** (ajouter un modèle).

L'étape 6 se présente autrement quand tu ouvres Add depuis l'un de ces endroits :

- **Un nouveau chat :** la fenêtre affiche les modèles du service. Les modèles **Recommended** (recommandés) sont en haut. Clique sur un modèle pour l'ajouter, ou tape un nom dans **Search or enter model ID…** (rechercher ou saisir un ID de modèle…). Si tu ne sais pas lequel choisir, prends-en un marqué **Recommended**. Tu pourras le changer plus tard. Laisse **Make … my Main model** (faire de … mon modèle Main) coché : Main (principal), c'est la tâche qui consiste à écrire les réponses de tes chats. Si tu as déjà un modèle Main, un bouton **Set … as Main** (définir … comme Main) s'affiche à la place. Clique ensuite sur **Start chatting** (commencer à discuter).
- **Le sélecteur d'une tâche :** la fenêtre affiche la même liste. Ajoute un modèle et clique sur **Done**. La tâche l'utilise à partir de là. Pour **Decision** et **Voice**, clique d'abord sur **Test decision** (tester la décision) ou **Test voice** (tester la voix). **Done** n'apparaît qu'une fois le test réussi.

Le panneau affiche ton compte. **Connected**, à l'étape 5, veut déjà dire que la clé fonctionne. Si le nouveau modèle est ton modèle Main, démarre un chat et envoie un message : une réponse veut dire que tout fonctionne. Si tu avais déjà un modèle Main et que tu n'as pas coché **Main** à l'étape 6, les nouveaux chats l'utilisent toujours. Pour utiliser le nouveau compte, ajoute-lui un modèle (**⋯** → **Add model**), puis choisis ce modèle pour un chat ou une tâche (voir [Choisir le modèle de chaque tâche](#choosing-the-model-for-each-job)).

Si ça n'a pas marché :

- **The key was not accepted. Check that you copied all of it.** veut dire que la clé a été refusée : vérifie que tu l'as copiée en entier. Colle de nouveau la clé et clique sur **Try again** (réessayer). La clé doit venir du service que tu as choisi.
- **The service is busy, or your credit is used up.** veut dire que le service est occupé, ou que ton crédit est épuisé. Ajoute du crédit sur le site du service, ou attends et réessaie.
- **Marinara could not reach** s'affiche quand Marinara n'a pas pu joindre le service. Vérifie ta connexion internet, puis clique sur **Try again**.

### Champs facultatifs du compte

L'étape de la clé comporte aussi ces champs, la plupart sous **More options** (plus d'options). Laisse-les vides, sauf si tu en as besoin.

- **Nom (facultatif)** : le nom affiché dans le panneau. Si tu le laisses vide, Marinara utilise le nom du service. Un deuxième compte pour le même service reçoit les 4 derniers caractères de sa clé, par exemple `OpenAI · …a1b2`.
- **Address** (adresse) : l'endroit où Marinara envoie les requêtes. Quand ce champ est vide, Marinara utilise l'adresse propre au service. Ne le remplis que pour un proxy, une passerelle ou un serveur que tu fais tourner toi-même. Les services qui passent par une identification sur ton ordinateur ne l'affichent pas. Pour un service qui utilise le format de chat d'OpenAI, une adresse complète qui se termine par `/chat/completions` fonctionne aussi. Marinara utilise la partie qui la précède pour chaque requête.
- **Requêtes par minute** : limite le nombre de requêtes que Marinara envoie à ce compte chaque minute. Laisse ce champ vide pour ne fixer aucune limite. Les valeurs autorisées vont de 1 à 600.
- **Tâches en parallèle** : le nombre de requêtes exécutées en même temps. Si tu laisses ce champ vide, il n'y a aucune limite, sauf pour un compte Custom sur ton propre ordinateur ou ton réseau domestique (ou marqué comme auto-hébergé), qui exécute deux requêtes à la fois. Les valeurs autorisées vont de 1 à 16. Dans **Modifier le compte**, ce même réglage s'appelle **Requêtes parallèles**. Quand des requêtes attendent une place, la réponse passe avant les tâches en arrière-plan. Voir [Les requêtes suivent l'ordre des tâches](local-self-hosted.md#requests-go-in-task-order).

Certains services utilisent une identification sur ton ordinateur au lieu d'une clé. Ils affichent l'étiquette **Sign in** (se connecter) et n'ont pas de champ de clé. Voir [Connexions par abonnement Claude, ChatGPT et Grok](subscription-clis.md). Pour un serveur sur ton propre ordinateur, voir [Connecter un modèle local ou auto-hébergé](local-self-hosted.md). Après un test raté, **Continue anyway** (continuer quand même) apparaît. Ce bouton enregistre le compte sans test réussi.

<a id="adding-a-music--sound-effects-account"></a>

### Ajouter un compte Music & sound effects

Un compte **Music & sound effects** (musique et effets sonores) compose de la musique et des effets sonores pour Game mode, les **Sound cues** (signaux sonores) de Roleplay et des agents comme Gacha Forge. Il est distinct des comptes de synthèse vocale qui lisent les messages à voix haute.

1. Dans **Add account**, clique sur **Music**. La liste affiche **ElevenLabs**, **SunoAPI** et **Own music server** (ton propre serveur de musique).
2. Clique sur ton service.
3. Colle sa clé API. Pour **Own music server**, remplis d'abord le champ **Server address** (adresse du serveur). Sa clé est facultative.
4. Clique sur **Connect**. Marinara enregistre le compte sans tester la clé. Les effets sonores sont activés. La musique est activée pour **ElevenLabs** et **Own music server**. La musique SunoAPI reste désactivée tant que tu n'as pas ajouté son URL de rappel à l'étape suivante. Avec **ElevenLabs**, la fenêtre se ferme et le compte est prêt.
5. Avec **SunoAPI** ou **Own music server**, l'éditeur de modèle du compte s'ouvre. Pour SunoAPI, saisis la **SunoAPI music callback URL** (URL de rappel pour la musique SunoAPI) et active **Music generation** (génération de musique). Pour ton propre serveur, choisis le réglage **Generation API format** (format d'API de génération) et saisis les chemins des points d'accès. Enregistre ensuite.

Ton premier compte Music & sound effects devient le compte par défaut, celui qu'utilise **Use the default music & sound effects account** (utiliser le compte de musique et d'effets sonores par défaut) dans la configuration de Game. Pour vérifier la clé, ouvre le modèle du compte avec **Edit model** (modifier le modèle) et clique sur **Generate test music** (générer une musique de test). Chaque piste de test peut te coûter de l'argent auprès de ton service. Pour le détail de chaque service, voir [Musique et effets sonores](providers-reference.md#music--sound-effects).

### Démarrer un chat sans compte

Si tu démarres un chat avant d'avoir un modèle, Marinara ouvre d'abord la fenêtre **Add account**. Après **Connect**, clique sur un modèle, puis sur **Start chatting**.

## Le panneau Connections

Tu gères les comptes dans le panneau **Connections**. Il comporte trois onglets en haut :

| Onglet | Ce qu'il affiche |
| --- | --- |
| **Comptes** | Tes comptes, avec les modèles enregistrés sous chacun. Voir [Organiser les connexions](organizing-connections.md). |
| **Tâches** | Le modèle chargé de chaque tâche. Voir [Choisir le modèle pour chaque tâche](#choosing-the-model-for-each-job). Un repère apparaît sur l'onglet quand une tâche demande ton attention. |
| **Intégré** | Les modèles que Marinara fait tourner sur cet appareil, sous **Sur cet appareil**, et les serveurs de modèles trouvés sur ton ordinateur. Voir [Configuration du modèle intégré](local-model.md). Sur un téléphone, l'onglet n'apparaît que s'il a quelque chose à afficher. |

L'onglet **Comptes** présente ces contrôles en haut :

- **Ajouter**, qui ouvre **Ajouter un compte**, et **Importer / Exporter**, qui ouvre **Importer / Exporter les connexions**. Voir [Exporter et importer](organizing-connections.md#export-and-import).
- Un champ de recherche, **Rechercher parmi N modèles**, qui filtre la liste à mesure que tu saisis du texte.
- **Trier les comptes**, à côté du champ de recherche, et **Plus d'actions** (trois points), qui propose **Sélectionner les modèles**, **Exporter tous les comptes**, le repli, le regroupement et les réglages des badges.
- **Nouveau dossier**. Voir [Dossiers](organizing-connections.md#folders).

Un **compte**, c'est une clé, une identification ou une adresse enregistrée pour un service. Si tu utilises deux clés pour le même service, tu as deux comptes. Un **modèle** est un modèle d'IA que tu as enregistré depuis un compte. Chaque modèle enregistré garde ses propres réglages.

<a id="choosing-the-model-for-each-job"></a>

## Choisir le modèle de chaque tâche

Une tâche, c'est quelque chose qu'un modèle fait pour toi. **Main** écrit les réponses dans tes chats, **Agents** fait tourner les agents d'assistance, et d'autres tâches créent des images, lisent du texte à voix haute ou répondent par oui ou par non aux questions des agents.

Pour voir toutes les tâches, clique sur l'onglet **Tâches** du panneau **Connexions**. Une tâche qui suit Main utilise le modèle Main. Une tâche qui pose problème, par exemple un modèle dont le compte est désactivé, apparaît avec son propre modèle et un bouton pour corriger le problème. L'onglet **Tâches** présente les tâches dans cet ordre :

| Partie | Ce qu'elle liste |
| --- | --- |
| **Main** | Le modèle Main, et son modèle **If it fails** (en cas d'échec) quand il en a un. |
| **Own model** (modèle dédié) | Les tâches qui ont leur propre modèle, et les tâches qui ont un problème à corriger. |
| **Follow Main** (suivre Main), **Follow Agents** (suivre Agents) | Les tâches qui utilisent le modèle Main ou Agents, sous forme de petits boutons. |
| **Off** (désactivé) | Les tâches qui n'ont pas encore de modèle, sous forme de petits boutons. **Pick** (choisir) veut dire que tes comptes ont des modèles pour cette tâche. **Add** veut dire qu'ils n'en ont aucun, et **Set up** (configurer) veut dire que la tâche nécessite d'abord d'installer quelque chose. |

En plus de Main, Agents et des tâches médias, la page propose **Lecture d'images** et **Emplois du temps**. **Emplois du temps** est le modèle qui rédige les emplois du temps des personnages (voir [Emplois du temps](../conversation/schedules.md)) ; tant qu'aucun modèle n'est choisi, cette tâche suit le modèle du chat, puis Main. Chaque tâche n'apparaît qu'une fois sur la page. Clique sur l'onglet **Comptes** pour revenir à la liste.

Pour changer le modèle d'une tâche, clique sur sa ligne ou sur son bouton. La fenêtre **Modèle pour** de cette tâche s'ouvre, sauf pour trois lignes. **Décision** et **Embeddings** ouvrent leurs propres contrôles (voir [Modèles de décision](decision-models.md) et [Fournisseurs d'IA pris en charge](providers-reference.md#embeddings)). **Dictée (reconnaissance vocale)** ouvre la configuration de la parole. **Principal**, **Agents**, **Décision**, **Voix (synthèse vocale)**, **Dictée (reconnaissance vocale)** et **Lecture d'images** ont aussi une icône de curseurs qui ouvre leur fenêtre de réglages ; celle de la tâche de lecture d'images contient les instructions que Marinara envoie au modèle (voir [Description d'images](../prompts/generation-parameters.md#what-the-reading-model-is-asked)). Choisir un modèle **Voix (synthèse vocale)** active la synthèse vocale.

Dans **Model for** :

1. Regarde la liste.
2. Clique sur un modèle. La liste l'affiche sous **Now** (actuel), puis tes modèles **Starred** (favoris), puis tes modèles enregistrés, classés par compte. Clique sur un compte pour voir ses modèles. Tape dans **Search all models or paste a model ID** (rechercher dans tous les modèles ou coller un ID de modèle) pour chercher dans tous les comptes à la fois. Inutile d'enregistrer un modèle d'abord.

**If it fails**, en haut de la fenêtre, choisit un second modèle qui répond quand le premier échoue. En bas, ouvre **More actions** pour trouver **Add account**, qui ouvre la fenêtre d'ajout.

### Quand une fonction a besoin d'un modèle

Une fonction qui ne peut pas marcher sans un certain type de modèle affiche une étiquette **Needs an image model** (ou son équivalent pour la vidéo, l'audio, la décision ou le chat). Tu la vois sur la carte de l'agent dans le panneau **Agents**, dans **Chat settings** (réglages du chat), dans l'éditeur d'agent et dans les fenêtres d'images et de vidéo. Clique sur **Set up** à côté, puis choisis un modèle. Tu peux aussi ouvrir **More actions** en bas et cliquer sur **Add account**. L'étiquette disparaît dès que la tâche a un modèle.

## Tester un compte

**Connect** teste déjà la clé. Pour tester de nouveau plus tard, ouvre le menu **⋯** du compte dans le panneau et clique sur **Test** (tester). L'éditeur du compte (**Edit account**) propose **Test account** (tester le compte), qui vérifie la clé et l'adresse telles que tu les as saisies, avant l'enregistrement.

<a id="choosing-a-model-for-one-chat"></a>

## Choisir un modèle pour un seul chat

Un nouveau chat utilise ton modèle **Main**. Pour donner un autre modèle à un chat, clique sur le bouton du modèle dans la zone de saisie du chat (l'icône de lien, qui porte le nom du modèle actuel), ou utilise le champ **Model** (modèle) dans **Chat settings → Connection** (réglages du chat → connexion). Les deux ouvrent **Model for this chat** (modèle pour ce chat) :

- **Actuel** affiche le modèle utilisé dans le chat. Ses tâches, comme **Main**, figurent à côté de son nom complet et son compte apparaît en dessous. Il reste visible quand un compte ou **Favoris** est ouvert. Sur un téléphone, le sélecteur ouvert depuis **Réglages du chat** masque **Actuel** quand l'écran est peu haut, que le texte est grand ou que le clavier est ouvert, pour afficher plus de modèles. La liste signale toujours le modèle actuel.
- **Starred** affiche tes modèles favoris, puis **Recent** (récents) affiche les derniers modèles choisis sur cet appareil. **Edit order** (modifier l'ordre) règle l'ordre dans **Starred** (voir [Modèles favoris](organizing-connections.md#starred-models)).
- **Search models or paste an ID…** (rechercher des modèles ou coller un ID) cherche dans tous les comptes. Quand un compte est ouvert, la recherche se limite à ce compte. Clique sur **Search all accounts** (rechercher dans tous les comptes) pour chercher aussi dans les autres.
- Clique sur un compte pour voir ses modèles : d'abord **Starred**, puis **Saved** (enregistrés : les modèles que tu as enregistrés, avec leurs propres réglages), puis les autres. Une longue liste est d'abord repliée derrière **Browse all N models** (parcourir les N modèles). Clique dessus pour afficher tous les modèles.
- La liste des comptes suit le réglage **Group by account** ou **Group by folder**. Quand le regroupement se fait par dossier, chaque compte figure sous son dossier.
- Sur cet appareil, le sélecteur rouvre à l'endroit où tu l'as laissé : **Starred**, un compte ou un dossier.
- Dans une longue liste, des boutons comme **Claude**, **GPT** et **DeepSeek** n'affichent qu'une famille de modèles à la fois. **All** (tous) réaffiche tous les modèles. La zone de recherche ne tient pas compte de ces boutons.
- La rangée du bas contient **Follow Main**, **Shuffle** (mélange) et **More actions**. **Follow Main** efface le choix propre au chat. Le bouton apparaît enfoncé tant que le chat suit Main. **Shuffle** choisit au hasard un modèle du groupe. **More actions** propose **Add account** et les réglages d'affichage du menu **⋯** du panneau Connections : **Show cost badges**, **Prices, plan badges and balances** et, quand la liste des comptes est visible, **Group by account** et **Group by folder**. Toute modification s'applique aussi au panneau.

Un choix ne change que ce chat. Le message qui suit un choix propose **En faire mon modèle Main** et **Annuler**. Pour désactiver ce message, ouvre **Connections → Jobs**, clique sur le bouton de réglages de **Main** et désactive **Show model switch notice** (afficher l'avis de changement de modèle). En Game mode, le champ s'intitule **Modèle GM / équipe**.

## Erreurs fréquentes

Si un test ou un message échoue, commence par vérifier ces points :

- Une clé erronée ou expirée. Clique sur **⋯** sur le compte, choisis **Replace key** (remplacer la clé) et colle à nouveau la clé. Un compte sans clé affiche **Needs key**.
- Un compte désactivé. Il affiche **Off**. Clique sur **Turn on** (activer) dans son menu **⋯**.
- Une clé venant d'un autre service. Chaque service exige sa propre clé.
- Une **Adresse** bloquée. Laisse ce champ vide pour utiliser l'adresse propre au service.

Pour d'autres solutions, consulte [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md).

## Guides associés

- [Organiser les connexions](organizing-connections.md)
- [Fournisseurs d'IA pris en charge](providers-reference.md)
- [Connexions par abonnement Claude, ChatGPT et Grok](subscription-clis.md)
- [Connecter un modèle local ou auto-hébergé](local-self-hosted.md)
