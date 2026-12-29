# Configuration du Text to speech (TTS)

Le Text to speech (TTS), ou synthèse vocale, lit à voix haute les messages du chat et la narration du jeu. Ce guide explique comment l'activer, choisir un service de voix et des voix, configurer la lecture automatique et utiliser les commandes de chaque message.

## Démarrage rapide

1. Clique sur **Connections** dans la barre du haut, puis sur **Add**.
2. Clique sur **Voice** (voix) dans les filtres de type, choisis un service et colle ta clé dans **API key**. Clique sur **Connect** (connecter).
3. Sous **Found in … — use it for:**, coche **Voice**, puis clique sur **Done** (terminé). Choisir un modèle Voice active la synthèse vocale.
4. Clique sur l'icône de curseurs à côté de **Voice** sur l'onglet **Jobs** (tâches), puis sur **Preview** (aperçu) pour écouter un exemple. Dans un chat, clique sur **More actions** (plus d'actions) sous un message, puis sur **Speak** (lire à voix haute).

## Activer la synthèse vocale

Choisir un modèle pour la tâche **Voice** active la synthèse vocale. Une fois la synthèse vocale activée, Marinara ne lit rien à voix haute de lui-même. **Speak** s'ajoute à **More actions** sur chaque message, et les options **Auto-play** apparaissent. Tu choisis toujours ce qui est lu et quand.

1. Clique sur **Connections** dans la barre du haut, puis ouvre l'onglet **Jobs** (tâches). Repère **Voice**.
2. Clique sur la ligne et choisis un modèle vocal ou un service vocal. La ligne affiche ton choix.
3. Clique sur l'icône de curseurs de la ligne pour ouvrir les réglages de la voix. Si tu n'as pas encore de compte vocal, clique sur **Add** dans la ligne ou ajoute un compte comme dans le démarrage rapide.
4. Pour désactiver la synthèse vocale, clique sur la ligne et choisis **Turn voice off** (désactiver la voix). La ligne affiche **Off** (désactivé) et rien n'est lu à voix haute.

Un service vocal est le service qui produit l'audio. Marinara prend en charge ceux-ci :

- **OpenAI-compatible** : tout serveur qui reproduit le format TTS d'OpenAI, ou OpenAI lui-même jusqu'au 6 janvier 2027.
- **OpenRouter**, **Mistral** et **NanoGPT** : un compte que tu utilises déjà pour le chat peut aussi parler. Les voix dépendent du service et du modèle.
- **ElevenLabs** : le service vocal d'ElevenLabs.
- **PocketTTS** : un serveur vocal gratuit que tu fais tourner sur ton propre ordinateur.
- **xAI Voice** : le service vocal de xAI.
- **Built-in model (TTS)** (modèle intégré) : un modèle vocal gratuit que Marinara télécharge et fait tourner lui-même, sur un ordinateur capable de le faire.

Marinara enregistre séparément les voix, la vitesse et les autres réglages vocaux de chaque compte, ainsi que ceux de **Local PocketTTS** (PocketTTS local) et de **Built-in model (TTS)**, qui n'ont pas besoin de compte. Revenir à l'un d'eux restaure sa configuration précédente. Un service que tu n'as pas encore configuré commence avec les valeurs par défaut.

Les requêtes passent par le serveur de Marinara. Ta clé API est stockée chiffrée sur le serveur. Après l'enregistrement, le champ n'affiche que ses quatre derniers caractères et la clé complète ne revient jamais dans ton navigateur.

<a id="use-an-audio-connection"></a><a id="use-a-voice-model-from-an-account"></a>

### Utiliser un modèle Voice d'un compte

Si tu as déjà ajouté un compte avec des modèles vocaux (voir [Fournisseurs d'IA pris en charge](../connections/providers-reference.md#audio)), tu n'as pas à saisir à nouveau ses informations. Ses modèles vocaux apparaissent dans le sélecteur **Voice**.

1. Clique sur **Voice** sur l'onglet **Jobs** et choisis le modèle.
2. Clique sur l'icône de curseurs de la ligne. Choisis tes voix et les autres réglages.

Marinara utilise alors l'adresse, la clé, le modèle et **Request timeout (seconds)** de ce compte. Les réglages de la voix n'affichent donc pas ces champs. La clé reste dans le compte ; elle n'est jamais copiée dans les réglages de la voix ni envoyée à ton navigateur. Les changements du compte, comme une nouvelle clé, s'appliquent immédiatement.

Les voix, la vitesse et les autres réglages vocaux sont enregistrés par compte. Deux comptes du même type ne les partagent jamais.

Si le compte choisi est supprimé ou inutilisable, la ligne affiche **The voice account is missing** (le compte vocal est introuvable). Rien n'est lu tant que tu ne choisis pas un autre modèle vocal. Marinara ne change jamais de compte tout seul.

<a id="set-the-address-key-and-model"></a>

## Renseigner l'adresse, la clé et le modèle

La fenêtre **Add account** (ajouter un compte) demande uniquement la clé ou l'adresse. Pour les modifier ensuite, clique sur **⋯** sur le compte dans **Connections**, puis sur **Edit account** (modifier le compte).

1. Vérifie **Address** (adresse). Pour les services dont l'adresse est fixe, elle se trouve sous **More options** (plus d'options). Chaque service renseigne une valeur par défaut (tableau ci-dessous). Ne la change que pour un proxy ou un serveur que tu fais tourner. Pour **OpenAI-compatible**, l'adresse peut être l'adresse `/v1` du serveur ou son URL de synthèse vocale complète qui se termine par `/audio/speech`.
2. Vérifie **API key**. Une clé enregistrée affiche ses quatre derniers caractères. Pour la changer, clique sur **Replace** (remplacer) et colle la nouvelle clé.
3. Choisis le modèle ou saisis un autre identifiant de modèle que ton service prend en charge.

| Service vocal | Adresse par défaut | Modèle par défaut | Voix par défaut |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | aucune, tu dois en choisir une |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

> **Remarque :** OpenAI arrête `tts-1`, `tts-1-hd` et `gpt-4o-mini-tts` le 6 janvier 2027 et ne propose aucun autre modèle pour ce format. Si tu utilises la voix d'OpenAI lui-même, choisis un autre service vocal avant cette date. Ton propre serveur n'est pas concerné et peut garder le nom `tts-1`. Voir [les dates d'arrêt annoncées par OpenAI](https://developers.openai.com/api/docs/deprecations).

Pour **ElevenLabs**, la liste des modèles charge les modèles vocaux accessibles à ton compte. Choisis un modèle vocal normal. Les identifiants de modèle qui contiennent `ttv` désignent des modèles de création de voix qui ne peuvent pas lire du texte. Si tu en choisis un, la lecture échoue avec une erreur qui te demande d'utiliser un modèle vocal.

### PocketTTS

PocketTTS n'est pas intégré à Marinara. Installe [le serveur officiel de PocketTTS](https://github.com/kyutai-labs/pocket-tts) séparément, puis démarre-le avec `uvx pocket-tts serve`. Marinara ne le télécharge pas et ne le gère pas. Le serveur officiel utilise `http://localhost:8000`. Garde cette valeur dans **Address**, sauf si tu as changé l'hôte ou le port. Marinara détecte l'API multipart officielle `/tts`. Les URL personnalisées de l'[adaptateur PocketTTS compatible avec OpenAI](https://github.com/teddybear082/pocket-tts-openai_streaming_server) fonctionnent toujours.

<a id="your-own-speech-server"></a>

### Ton propre serveur vocal

Utilise **Own speech server** (ton propre serveur vocal) pour un serveur vocal que tu fais tourner et qui accepte le format de synthèse vocale d'OpenAI, comme Kokoro ou AllTalk. Marinara ne l'installe pas et ne le démarre pas.

1. Clique sur **Connections** dans la barre du haut, puis sur **Add**.
2. Clique sur **Voice** dans les filtres de type, puis sur **Own speech server**. Il porte l'étiquette **Self-hosted** (auto-hébergé).
3. Saisis l'adresse dans **Server address** (adresse du serveur). Ce peut être l'adresse `/v1` du serveur, comme `http://localhost:8880/v1`, ou son URL de synthèse vocale complète qui se termine par `/audio/speech`.
4. Si le serveur demande une clé, colle-la dans **API key (optional)** (clé API, facultative). Clique sur **Connect**.
5. Sous **Found in … — use it for:**, coche **Voice**, puis clique sur **Done**.

Une adresse qui se termine par `/audio/speech` est utilisée pour la synthèse vocale telle que tu l'as saisie. Toute autre adresse reçoit `/audio/speech` à la fin de son chemin. Une chaîne de requête, comme `?api-version=2`, est conservée dans chaque requête. La liste des voix et la liste des modèles viennent du même serveur.

Si ça n'a pas marché : une erreur qui indique "TTS provider unreachable" veut dire que Marinara n'a pas pu joindre le serveur. Vérifie que le serveur tourne et que le champ **Server address** contient le bon hôte et le bon port.

<a id="request-timeout"></a>

### Délai d'attente des requêtes

Marinara attend jusqu'à 60 secondes pour chaque ligne parlée. Un serveur vocal sur ton propre ordinateur, surtout un portable, peut avoir besoin de plus de temps pour une longue ligne. Augmente **Request timeout (seconds)** sous **More** (plus) dans **Voice settings** (réglages de la voix ; l'icône de curseurs à côté de **Voice** sur l'onglet **Jobs**). La plage va de 10 à 3 600 secondes.

Un compte Audio a son propre **Request timeout (seconds)**, sous **Default voice** (voix par défaut) dans la fenêtre **Edit model** (modifier le modèle) de son modèle et dans **Voice settings**. Les chats qui utilisent un compte Audio pour parler, y compris un compte choisi pour la tâche **Voice**, utilisent cette limite. La limite de **Voice settings** couvre la synthèse à partir de ces réglages, y compris **Preview**. Si une ligne prend trop de temps, l'erreur indique combien de secondes Marinara a attendu et quel réglage augmenter.

## Choisir les voix

Chaque personne qui parle utilise **Shared voice** (voix partagée) tant que tu ne donnes pas une voix propre à un personnage ou à un persona. La section **Who speaks** (qui parle) de **Voice settings** regroupe ces deux options.

<a id="one-voice-for-all"></a>

### Une seule voix pour tous (One voice for all)

Choisis la voix dans **Shared voice**. Pour charger la vraie liste de voix de ton service, clique sur **Refresh voices from provider** (actualiser les voix du fournisseur, l'icône de flèche circulaire). Avant la connexion, une courte liste intégrée s'affiche pour que le champ ne soit pas vide. ElevenLabs n'a pas de liste intégrée. Si ElevenLabs, NanoGPT, OpenRouter ou Mistral renvoie une erreur, Marinara l'affiche.

Certains modèles OpenRouter, comme Fish S3 Pro, n'indiquent aucune voix. Marinara n'en envoie alors aucune, et le modèle parle avec sa propre voix.

Le serveur officiel de PocketTTS n'a pas de point d'accès pour lister les voix : Marinara affiche donc ses voix intégrées et garde un champ de texte à côté de la liste pour un autre nom intégré ou une URL de voix prise en charge. Les serveurs adaptateurs compatibles peuvent renvoyer leur propre liste et accepter des identifiants ou des chemins personnalisés.

Pour **ElevenLabs**, tu dois choisir une voix. Marinara charge toute la bibliothèque du compte : voix personnelles, voix de l'espace de travail, voix enregistrées et voix par défaut. Le sélecteur propose un champ de recherche et indique le nombre de voix chargées. Il démarre sur "Select an ElevenLabs voice", et la lecture reste bloquée tant que tu n'as pas choisi une vraie voix.

Si aucune voix ElevenLabs ne se charge, chaque sélecteur de voix affiche à la place un champ pour un identifiant de voix. Cela arrive quand la clé API manque, que la requête échoue ou que le compte n'a aucune voix. Un identifiant de voix est le code qu'ElevenLabs donne à chaque voix. Pour en trouver un, ouvre **My Voices** (mes voix) sur le site web d'ElevenLabs, clique sur les trois points d'une voix, puis sur **Copy voice ID** (copier l'ID de la voix).

> **Remarque :** les voix par défaut (Default voices) d'ElevenLabs cessent de fonctionner le 31 décembre 2026. Si tu en as enregistré une, choisis une autre voix avant cette date. Marinara ne modifie pas les voix enregistrées. ElevenLabs donne la liste des voix par défaut et des remplacements suggérés dans [What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices).

### Une voix par personnage ou persona (Selected per character or persona)

1. Dans **Character and persona voices** (voix des personnages et personas), clique sur **Add voice** (ajouter une voix).
2. Choisis un personnage ou un persona dans la liste de gauche et une voix dans celle de droite.
3. Répète pour chacun.

Tu peux aussi définir la voix d'un personnage dans la section **Voice** du **Character editor** (éditeur de personnage). Ce réglage modifie la même entrée que **Voice settings**. Tant que les personnages partagent une voix, la section indique **All characters share one voice right now.** Clique sur **Use a voice per character** pour changer, puis choisis une voix. Clique sur **Open Text to speech settings** pour ouvrir **Voice settings**. **Refresh** (actualiser) dans **Character and persona voices** recharge la liste des voix. Crée d'abord tes personnages. Si tu n'en as aucun, le bouton indique **Create character** (créer un personnage).

Un personnage sans voix personnelle utilise la voix d'une fiche au nom correspondant, par exemple l'original d'une copie AU (univers alternatif). Sinon, il utilise la voix partagée. Voir [Créer et modifier des personnages](../characters/creating-and-editing-characters.md).

Une ligne qui commence par le nom d'un personnage du chat ou de ton persona suivi de deux-points, comme `Lilya: I was hoping you'd stop by!`, est lue avec la voix de ce personnage, et le nom et les deux-points ne sont pas lus. Le **Convo display name** (nom d'affichage Convo) d'un personnage fonctionne de la même façon.

### Voix du narrateur

La narration, c'est le texte qu'aucun personnage ne prononce, comme une description de scène ou les répliques d'un Game Master (le maître du jeu).

1. Dans **Narrator voice** (voix du narrateur), active **Use separate narrator voice** (utiliser une voix de narrateur distincte).
2. Laisse **Narrator source** (source du narrateur) sur **Same as character voices** (comme les voix des personnages), ou choisis un autre modèle vocal pour la narration.
3. Choisis une voix.

Marinara utilise la voix du narrateur quand le locuteur d'une réplique est Narrator, GM, Game Master ou System, dans les messages Roleplay et Conversation, pour la narration que **Roleplay speaker extractor** (identification des locuteurs en Roleplay) sépare du dialogue, ainsi que pour la narration de Game mode sans locuteur nommé. Avec ElevenLabs, choisis une voix de narrateur ici. Si tu laisses ce champ vide, la narration ne peut utiliser une autre voix que si une voix globale est définie.

**Narrator source** liste les modèles vocaux de tes comptes Audio et les services vocaux que le sélecteur **Voice** marque **This device** (cet appareil), comme **Local PocketTTS** (PocketTTS local) et, une fois un modèle vocal intégré téléchargé, **Built-in model (TTS)** (modèle intégré). La narration passe alors par cette source et par la voix que tu choisis en dessous, tandis que les personnages et les personas gardent le modèle vocal principal. Par exemple, le modèle intégré peut lire la narration gratuitement pendant qu'ElevenLabs lit les dialogues. Si tu laisses la voix vide, la narration utilise la voix par défaut de cette source. ElevenLabs n'en a aucune, donc pour ElevenLabs, choisis une voix ici ou définis **Default voice** sur son modèle. Sans voix, la narration revient au modèle des voix des personnages.

Si ce compte est supprimé ou si cette source n'est plus proposée, par exemple après la suppression du modèle intégré, la narration revient au modèle des voix des personnages et à la voix du narrateur. **Voice settings** le signale sous **Narrator source** jusqu'à ce que tu choisisses une autre source.

<a id="random-npc-voices"></a>

### Voix aléatoires des PNJ

Ce réglage donne aux personnages secondaires du jeu que Game mode suit, les PNJ (personnages non-joueurs), une voix parmi celles que tu coches. Il n'a aucun effet en Conversation. En Roleplay, il ne fonctionne que si **Roleplay speaker extractor** est activé, pour les locuteurs sans voix.

1. Dans **Random NPC voices** (voix aléatoires des PNJ), active **Choose voices for random NPCs** (choisir des voix pour les PNJ aléatoires). Marinara coche les voix dont il sait qu'elles sont masculines ou féminines.
2. Dans **Voices for male NPCs** (voix des PNJ masculins) et **Voices for female NPCs** (voix des PNJ féminins), coche chacune de tes voix que les PNJ peuvent utiliser. Si aucune voix ElevenLabs ne se charge, saisis-y un identifiant de voix et clique sur **Add voice ID** (ajouter un ID de voix).

Chaque liste commence par les voix dont on sait qu'elles sont de ce genre. Les voix dont le genre est inconnu viennent ensuite et ne sont pas cochées au départ. Les voix que tu as clonées ou créées en font souvent partie. Tu peux cocher une telle voix dans les deux listes. Si aucune voix n'est identifiée comme étant du genre d'une liste, cette liste affiche toutes les voix, et elles sont toutes cochées au départ.

Un PNJ suivi sans voix personnelle reçoit une voix stable tirée de la liste correspondante et la garde pendant toute la session. Un PNJ à qui une voix a été attribuée garde cette voix. Les PNJ dont le genre est incertain puisent dans les deux listes.

Pour choisir toi-même la voix d'un PNJ, utilise sa ligne dans l'Adventure journal. Voir [Les voix des PNJ](../game/party-and-npcs.md#npc-voices).

## Format audio et vitesse

**Audio format** (format audio) vaut **MP3** (par défaut), **WAV** ou **PCM (converted to WAV for playback)** (converti en WAV pour la lecture). Utilise WAV ou PCM pour les serveurs locaux incapables de produire du MP3. Ce réglage est masqué pour ElevenLabs, qui utilise toujours le MP3. Il s'affiche pour xAI Voice mais n'y a aucun effet, car xAI renvoie toujours du MP3. Si un modèle OpenRouter ou Mistral ne peut pas produire le format que tu as choisi, Marinara en demande un qu'il peut produire.

La plage du curseur **Speed** (vitesse) dépend du service vocal :

| Service vocal | Plage |
| --- | --- |
| OpenAI-compatible | de 0,25 à 4,0 fois |
| PocketTTS | de 0,25 à 4,0 sur les adaptateurs compatibles. Le serveur officiel contrôle lui-même la vitesse. |
| ElevenLabs | de 0,7 à 1,2 fois. Les modèles Eleven v3 et v4 n'ont pas de réglage de vitesse : le curseur est donc désactivé. |
| xAI Voice | de 0,7 à 1,5 fois |
| OpenRouter | dépend du modèle. Pour un modèle sans réglage de vitesse, le curseur n'a aucun effet. |
| Mistral | Mistral n'a pas de réglage de vitesse : le curseur n'a donc aucun effet. |

Une vitesse enregistrée hors de la plage est ramenée à la valeur autorisée la plus proche. Pour ElevenLabs, deux réglages de plus apparaissent : **Language** (langue), qui impose une langue ou reste sur **Auto detect** (détection automatique), et **Stability** (stabilité), qui va de plus expressive à plus régulière.

## Lecture automatique

Chaque option **Auto-play** lit un type de nouveau message dès que sa génération se termine. Elle nécessite un modèle pour la tâche **Voice**. Toutes sont désactivées au départ.

- **Roleplay messages** : les nouvelles réponses en Roleplay.
- **Conversation messages** : les nouvelles réponses en mode Conversation.
- **Game narration** : les nouvelles lignes de narration et de combat de Game mode.
- **Progressive playback** : lance tout de suite la première ligne d'une réponse en plusieurs lignes, au lieu d'attendre la réponse entière.
- **Only read dialogues** : ne lit que les répliques entre guillemets ou balisées, et saute la narration simple.

La lecture automatique ne se déclenche qu'une fois, sur la réponse la plus récente, quand elle se termine. Elle ne relit pas les anciens messages quand tu rouvres un chat ou que tu le fais défiler.

En Roleplay, la préparation de la voix commence dès que la réponse principale est enregistrée. Si un agent activé réécrit la réponse, comme Prose Guardian, Marinara attend le texte définitif.

### Signaux sonores en Roleplay

Quand Auto-play ou **Speak** lit une réponse Roleplay, chaque son des **Sound cues** (signaux sonores) se joue là où le personnage l'a écrit, entre deux répliques prononcées. Une réplique avec un son au milieu est lue en deux parties, avec le son entre les deux. La réplique suivante n'attend pas la fin du son.

- Si un son est encore en cours de génération, la lecture l'attend jusqu'à 20 secondes. Si la génération du son échoue, la lecture continue sans lui.
- Quand **Only read dialogues** est activé, un son placé dans une narration qui n'est pas lue se joue avant la réplique prononcée suivante.
- Les réponses plus anciennes n'ont pas enregistré l'emplacement de leurs sons : **Speak** lit donc ces réponses sans les sons.

Quand rien ne lit la réponse, chaque son se joue dès qu'il est prêt.

<a id="whispers-to-your-persona"></a>

### Murmures à ton persona

Quand Auto-play ou **Speak** lit une réponse Roleplay, un [murmure](../roleplay/commands.md#whispers-and-secrets) à ton persona est lu là où le personnage l'a écrit, avec la voix du personnage qui a envoyé la réponse. Une réponse qui n'est qu'un murmure à ton persona est lue aussi.

- La voix reçoit la consigne de chuchoter. Le résultat dépend du modèle vocal, et certains modèles ignorent cette consigne.
- Quand **Only read dialogues** est activé, un murmure sans guillemets est lu en entier.
- **Roleplay speaker extractor** ne reçoit pas le murmure. Le murmure a quand même sa propre ligne dans **Voice script & takes** (script vocal et prises), où tu peux le modifier.
- Un murmure à un personnage n'est jamais lu à voix haute, même après un clic sur **Reveal a secret** (révéler un secret).

### Filtres de texte et consignes d'émotion

Ces filtres s'appliquent à la lecture manuelle et à la lecture automatique, y compris à la narration Game et à l'identification des locuteurs en Roleplay. Les blocs de code, les emojis et les stickers sont ignorés par défaut. Les deux autres filtres sont désactivés au départ.

- **Skip text inside HTML and custom tags** (ignorer le texte dans les balises HTML et personnalisées) : retire le texte contenu, par exemple un bloc caché `<simulation>...</simulation>`. Les balises de locuteur utilisées pour choisir les voix restent.
- **Skip fenced code blocks** (ignorer les blocs de code délimités).
- **Skip text inside square brackets** (ignorer le texte entre crochets).
- **Skip emojis and stickers** (ignorer les emojis et les stickers) : laisse de côté les emojis, les codes d'emoji comme `:wave:` et les stickers. Un message qui ne contient que des emojis ou des stickers n'est pas lu.

Active **Roleplay speaker extractor** pour afficher **Enable emotion indicators** (activer les indications d'émotion). Ce réglage ajoute des consignes vocales sans changer les mots du dialogue. Quand les indications d'émotion sont activées, le texte entre crochets est envoyé au service de synthèse vocale même si **Skip text inside square brackets** est activé. Cela peut inclure des notes. Pour que les notes entre crochets ne soient pas lues, désactive les indications d'émotion et laisse l'option d'exclusion activée. Les consignes comme `[Low, steady voice, restrained urgency]` restent entières quand une longue réplique est découpée. Les étiquettes de locuteur et de scène reconnues sont toujours retirées. Le modèle vocal décide comment utiliser chaque consigne. Quand un modèle est choisi pour la tâche **Voice** et que **Game narration** et les indications d'émotion sont activés, les dialogues de scène, d'équipe et de combat en Game mode peuvent aussi contenir des consignes.

## Lire un message

Dès qu'un modèle est défini pour la tâche **Voice**, un bouton **Speak** (une icône de haut-parleur) apparaît sous **More actions** sur chaque message de personnage ou de narrateur.

- Clique sur **Speak** pour le lire. Le bouton affiche un état de chargement pendant la récupération de l'audio.
- Quand **Roleplay speaker extractor** est activé, **Speak** sur une réponse Roleplay lance d'abord l'identification des locuteurs pour savoir qui dit chaque réplique, sauf si Auto-play l'a déjà fait. Cela ajoute une requête, et le bouton reste en chargement pendant l'attente.
- Clique de nouveau pendant la lecture pour l'arrêter. L'infobulle indique **Stop speaking**.
- Un message sans texte lisible, par exemple une image seule, ou seulement des emojis et des stickers quand **Skip emojis and stickers** est activé, affiche **No dialogue to speak** et reste désactivé. Quand **Roleplay speaker extractor** est activé, **Speak** reste actif sur une réponse Roleplay qui ne contient que des emojis ou des stickers, mais ne lit rien.

En Roleplay, **Voice controls** (commandes de voix, l'icône de casque), sous **More actions**, offre d'autres boutons. Pendant la lecture d'un message, on y trouve **Pause speaking** (mettre la lecture en pause), **Resume speaking** (reprendre la lecture) et **Restart speaking** (relancer la lecture). On y trouve aussi le curseur **Line volume** (volume de la réplique), de 0 à 100 pour cent (50 par défaut), indépendant du mixeur de Game mode et du volume des appels en Conversation.

Si ça n'a pas marché, voir [Dépannage](#troubleshooting).

## Clips en cache

Marinara garde l'audio généré dans ton navigateur pour ne pas générer deux fois la même réplique. La section **Cached clips** (clips en cache) de **Voice settings** affiche un compteur en direct et la taille totale. Clique sur **Export cached TTS clips** (exporter les clips TTS en cache), l'icône de téléchargement, pour enregistrer chaque clip en cache sous forme de fichiers audio séparés. Le cache supprime tout seul ses clips les plus anciens. En Roleplay, **Clear cached voice** (effacer la voix en cache), dans les **Voice controls** d'un message, supprime les clips de ce message. Aucun bouton ne vide tout le cache. Pour le vider, efface les données de ton navigateur.

## Le TTS dans chaque mode de chat

- **Roleplay** utilise l'interrupteur **Roleplay messages** et les commandes **Speak**. Voir [Mode Roleplay : premiers pas](../roleplay/getting-started.md).
- **Conversation** utilise l'interrupteur **Conversation messages** et **Speak**, sans **Voice controls**. Les appels audio sont traités dans [Appels audio et vidéo en Conversation](../conversation/calls.md).
- **Game mode** utilise l'interrupteur **Game narration**. Son mixeur a un canal **TTS** à côté de **Master**, **Music**, **Sound effects** et **Ambient**. Ce canal règle le volume de l'audio parlé du jeu et démarre à 100 pour cent. Voir [Les contrôles du jeu](../game/getting-started.md#the-games-controls).

### Nom phonétique (prononciation pendant les appels)

Si la voix prononce mal le nom d'un personnage ou d'un persona, ajoute un **Phonetic name** (nom phonétique) et saisis la façon dont il doit sonner. Dans le **Character editor**, il se trouve dans la section **Voice**. Dans le **Persona editor** (éditeur de persona), il figure avec les champs d'informations de base. Le nom phonétique n'est prononcé que pendant les appels audio et vidéo en Conversation, et dans le **Preview** de la section **Voice**. **Speak**, la lecture automatique et la narration de Game mode l'ignorent.

<a id="troubleshooting"></a>

## Dépannage

- **Rien n'est lu** : vérifie que **Voice**, sur l'onglet **Jobs**, n'est pas sous **Off**. Vérifie ensuite l'option **Auto-play** correspondante, ou utilise **Speak** sur un message.
- **La ligne Voice indique The voice account is missing** : le compte du modèle vocal a été supprimé ou est inutilisable. Choisis un autre modèle vocal. Voir [Utiliser un modèle Voice d'un compte](#use-a-voice-model-from-an-account).
- **Aucune voix dans la liste** : vérifie que la ligne **Voice** a un modèle et une clé valide, puis clique sur **Refresh voices from provider**. Le serveur officiel PocketTTS utilise la liste intégrée de Marinara. Pour un serveur intermédiaire compatible PocketTTS, vérifie que `<Address>/v1/voices` répond. Pour ElevenLabs, tu peux saisir un identifiant de voix à la place. Voir [Une seule voix pour tous](#one-voice-for-all).
- **ElevenLabs ne parle pas** : choisis une vraie voix, pas le texte indicatif "Select an ElevenLabs voice". Vérifie que le modèle est un modèle vocal, pas un modèle de création de voix dont l'identifiant contient `ttv`.
- **Une erreur indique que la voix ElevenLabs n'est plus disponible ou que son identifiant est incorrect** : ElevenLabs n'a pas cette voix. Choisis une autre voix ou vérifie l'identifiant saisi.
- **Une réplique s'arrête avec "No audio after 60 s"** : le serveur vocal a besoin de plus de temps. Augmente **Délai d'attente des requêtes (secondes)** à l'endroit indiqué par le message d'erreur. Voir [Délai d'attente des requêtes](#request-timeout).
- **Un serveur auto-hébergé sur une adresse locale est bloqué** : active `TTS_LOCAL_URLS_ENABLED` dans `.env`. Ce réglage autorise Marinara à joindre une adresse locale ou privée pour les serveurs de type ElevenLabs. PocketTTS et les serveurs OpenAI-compatible, comme un **Own speech server**, n'en ont pas besoin. Voir [Référence de configuration du serveur](../CONFIGURATION.md).
- **Tester rapidement** : clique sur **Preview** dans **Voice settings** pour entendre un court extrait avec tes réglages actuels.

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## Musique et effets sonores

La génération de musique et d'effets sonores utilise un compte **Musique et effets sonores** distinct, et non la tâche **Voix**. Pour le configurer, y compris avec ton propre serveur audio compatible, voir [Générer de la musique et des effets sonores](music.md#generate-music-and-sound-effects).

<a id="gacha-forge-dialogue-and-audio"></a>

### Dialogues et audio dans Gacha Forge

Gacha Forge utilise le compte sélectionné pour la tâche **Voix** et ses attributions de voix par personnage.

- Active **Read character dialogue** (lire les dialogues des personnages) pour lire les dialogues des personnages importés auxquels une voix a été attribuée. Ce réglage se trouve à l'étape de configuration **Lore** (contexte de l'univers) d'un nouveau monde, ou dans les réglages de monde propres à Gacha Forge pour un monde existant. Les unités générées sans identifiant de personnage de Marinara Engine, les PNJ et les personnages sans voix restent silencieux, sauf si tu actives aussi **Voice other characters** (donner une voix aux autres personnages, désactivé par défaut), à côté de ce réglage dans les réglages du monde. Il utilise les voix de [Voix aléatoires des PNJ](#random-npc-voices). La narration et les pensées restent toujours silencieuses. Gacha Forge n'attribue jamais la voix d'un autre personnage à une unité uniquement parce que leurs noms correspondent.
- Un compte Audio sélectionné peut être utilisé quand la tâche **Voice** n'est pas sur **Off**.
- La musique et les effets sonores fournis avec Game n'ont besoin d'aucun compte de génération. Pour composer de nouvelles pistes, active **Generate music and sound effects** (générer de la musique et des effets sonores) dans Gacha Forge et choisis un compte Music & sound effects sous **Audio connection** (connexion audio). Ce champ apparaît quand la génération est activée. Les pistes de Home, des combats, des boss, des scènes de l'histoire et des histoires de personnages sont générées au premier besoin, puis réutilisées. Ces requêtes utilisent ton compte chez le service. Voir [Générer de la musique et des effets sonores](music.md#generate-music-and-sound-effects).
- Le bouton muet en haut à droite coupe ensemble la musique, les dialogues et les effets sonores. Les réglages visuels de Gacha Forge proposent des commandes de volume distinctes pour les trois, jusqu'à zéro, ainsi que la pause de lecture automatique (**3 seconds** par défaut, après l'affichage du texte et les éventuels dialogues parlés). Les choix attendent toujours le joueur. Les dialogues parlés sont annulés quand tu quittes une scène. Quitter le monde arrête son audio.

## Guides associés

- [Appels audio et vidéo en Conversation](../conversation/calls.md)
- [Synchronisation labiale avec la synthèse vocale](../agents/avatars.md#lip-sync-with-text-to-speech) pour les avatars 2D et 3D
- [Mode Roleplay : premiers pas](../roleplay/getting-started.md)
- [Game mode : premiers pas](../game/getting-started.md)
- [Fournisseurs d'IA pris en charge](../connections/providers-reference.md)
- [Créer et modifier des personnages](../characters/creating-and-editing-characters.md)
- [Référence de configuration du serveur](../CONFIGURATION.md)
