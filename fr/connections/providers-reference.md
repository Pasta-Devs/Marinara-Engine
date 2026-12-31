# Fournisseurs d'IA pris en charge

Cette page est une référence pour les principaux services auxquels Marinara Engine peut se connecter : où obtenir leur clé API, leur adresse par défaut et leurs particularités. Pour ajouter un compte pas à pas, lis d'abord [Se connecter à un fournisseur d'IA](connecting-to-a-provider.md).

Tu choisis un service dans la fenêtre **Ajouter un compte**. C'est une liste unique : saisis du texte dans **Rechercher des fournisseurs**, ou clique sur une pastille de type (**Texte**, **Image**, **Vidéo**, **Voix**, **Décision** ou **Musique**) pour n'afficher que les services qui produisent ce type. La tuile porte le nom indiqué ci-dessous. L'adresse est l'adresse web à laquelle Marinara envoie les requêtes. Elle s'appelle **Address** (adresse) dans l'éditeur du compte et **Base URL** (URL de base) dans l'éditeur du modèle. Marinara la remplit pour les services connus. Ne la change que pour un proxy ou un serveur que tu fais tourner.

Les modèles changent souvent, cette page ne les liste donc pas. Une fois le compte connecté, la liste des modèles se charge dans le sélecteur. Clique sur **Refresh model list** (actualiser la liste des modèles) dans le sélecteur pour la recharger.

## Services de chat

Ces services utilisent une clé API, sauf les trois services par abonnement, qui passent par une identification sur ton ordinateur.

| Service | Où obtenir une clé |
| --- | --- |
| LinkAPI | `linkapi.ai` |
| OpenAI | `platform.openai.com/api-keys` |
| Anthropic | `console.anthropic.com/settings/keys` |
| Google Gemini | `aistudio.google.com/apikey` |
| Google Vertex AI | `cloud.google.com/vertex-ai/docs/authentication` (guide des identifiants) |
| Mistral | `console.mistral.ai/api-keys` |
| Cohere | `dashboard.cohere.com/api-keys` |
| OpenRouter | `openrouter.ai/keys` |
| NanoGPT | `nano-gpt.com/api` |
| xAI / Grok | `console.x.ai` |
| Arli AI | `www.arliai.com/account` |
| Z.AI | `z.ai/manage-apikey/apikey-list` |
| DeepSeek | `platform.deepseek.com/api_keys` |
| AI Horde | `aihorde.net/register` (facultatif, voir [AI Horde](#ai-horde)) |
| BeaverNet | `net.beaverai.org/account` |
| OpenAI-compatible, Claude (Subscription), OpenAI (ChatGPT), Grok CLI (Subscription) | Pas de page de clé. Voir les notes ci-dessous. |

Adresses par défaut, que Marinara remplit pour toi :

- LinkAPI : `https://linkapi.ai/v1` (une passerelle compatible OpenAI avec sa propre clé)
- OpenAI : `https://api.openai.com/v1`
- Anthropic : `https://api.anthropic.com/v1`
- Google Gemini : `https://generativelanguage.googleapis.com/v1beta`
- Google Vertex AI : `https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1`
- Mistral : `https://api.mistral.ai/v1`
- Cohere : `https://api.cohere.ai/compatibility/v1`
- OpenRouter : `https://openrouter.ai/api/v1`
- NanoGPT : `https://nano-gpt.com/api/v1`
- xAI / Grok : `https://api.x.ai/v1`
- Arli AI : `https://api.arliai.com/v1`
- Z.AI : `https://api.z.ai/api/paas/v4`
- DeepSeek : `https://api.deepseek.com/v1`
- AI Horde : `https://oai.aihorde.net/v1`
- BeaverNet : `https://net.beaverai.org/v1`
- OpenAI-compatible et les services par abonnement : aucune. Tu saisis une adresse, ou aucune n'est nécessaire.

Toutes les pages de clés commencent par `https://`.

Les trois services par abonnement masquent le champ **API key** (clé API) et le champ d'adresse. Ils ne proposent pas d'embeddings. Les étapes d'installation et d'identification se trouvent dans [Connexions par abonnement Claude, ChatGPT et Grok](subscription-clis.md), qui traite aussi de la consommation du forfait.

Un agrégateur est un service où une seule clé donne accès aux modèles de nombreuses entreprises. OpenRouter et NanoGPT sont des agrégateurs. Une passerelle est un proxy que tu fais tourner ou que tu loues et qui fonctionne de la même façon.

## Notes par service

### OpenAI

**OpenAI** fait tourner les modèles GPT. Pour les images GPT Image, ajoute **OpenAI** et choisis des modèles **Image** sur le même compte. Il en va de même pour les autres services qui génèrent des images avec la même clé.

### Anthropic

**Anthropic** fait tourner les modèles Claude. La mise en cache des prompts permet au service de réutiliser le début de ton prompt, ce qui peut réduire le coût des longs chats. Active-la avec **Enable prompt caching** (activer la mise en cache des prompts) dans l'éditeur du modèle. **Anthropic** ne propose pas d'embeddings (voir [Embeddings](#embeddings)).

### Google Gemini et Google Vertex AI

**Google Gemini** fait tourner les modèles Gemini via Google AI Studio. C'est la plus simple des deux options Google. Sur les deux options Google, Marinara désactive les filtres de sécurité ajustables de Google, sauf pour toute catégorie que tu règles toi-même dans **Custom parameters** (paramètres personnalisés). Les protections de base de Google, comme la protection de l'enfance, s'appliquent toujours.

**Google Vertex AI** fait tourner Gemini via un projet Google Cloud et demande plus de configuration. Modifie l'adresse et remplace `YOUR_PROJECT_ID` par l'identifiant de ton projet. Change la région si ce n'est pas `us-central1`. Le champ **API key** accepte l'un des éléments suivants, et Marinara reconnaît celui que tu as collé :

1. Une clé JSON de compte de service (un fichier fourni par Google Cloud qui désigne un compte de service).
2. Un jeton d'accès OAuth, par exemple issu de `gcloud auth print-access-token`.
3. Une clé API Vertex. Google ne donne pas la liste de ses modèles pour ces clés : le sélecteur de modèles affiche donc la liste propre à Marinara.

**Gemini 4 Argon**, **Gemini 4 Carbon** et **Gemini 4 Neon** ne fonctionnent que dans les emplacements `global`, `us` et `eu`, pas dans une région unique comme `us-central1`, d'après une note du code de Marinara qui suit la documentation de Google. Pour utiliser l'un d'eux, règle l'adresse sur `https://aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/global`. Avec un autre emplacement, Google renvoie une erreur, et Marinara l'affiche.

### Cohere

**Cohere** utilise son point d'accès compatible OpenAI. Si tu colles une ancienne adresse Cohere v2, Marinara la bascule pour toi vers le point d'accès de compatibilité.

### OpenRouter

**OpenRouter** est un agrégateur qui ajoute deux options dans l'éditeur du modèle :

- Le champ **Preferred provider** (fournisseur préféré) force le routage vers un backend nommé. Le nom doit correspondre à celui de la page des modèles d'OpenRouter. Laisse-le vide pour un routage automatique.
- **Activer la mise en cache du prompt** marque les parties du prompt que le modèle peut réutiliser pour ton prochain message, afin de réduire le coût des longs chats. Ce réglage est activé au départ pour chaque modèle que tu ajoutes à un compte OpenRouter. Les parties marquées dépendent du modèle :

| Modèle | Ce qui est mis en cache | Durée |
| --- | --- | --- |
| Claude | Le prompt système, l'historique du chat jusqu'à **Profondeur du cache**, et le dernier message | 5 minutes, ou 1 heure avec **Mise en cache des tokens prolongée (1 heure)** |
| Qwen | Le prompt système et l'historique du chat jusqu'à **Profondeur du cache** | 5 minutes |
| Gemini | Le prompt système | 5 minutes |
| GPT-5.6 et ultérieurs | Le prompt système, l'historique du chat jusqu'à des points fixes tous les 10 messages, au moins **Profondeur du cache** messages en arrière, et le dernier message | 30 minutes |
| Anciens modèles GPT, DeepSeek, Grok, Kimi et autres | Le service met en cache de lui-même, avec ou sans l'interrupteur | Définie par le service |

Marinara demande aussi à OpenRouter de garder chaque chat sur le même backend, pour que le cache de ton dernier message soit toujours là. Cela fonctionne aussi quand l'interrupteur est désactivé. **Fournisseur préféré** fixe plutôt le backend à utiliser.

Quand OpenAI exécute lui-même GPT-5.6 ou une version ultérieure, l'historique du chat reste en cache. Quand c'est Google Vertex qui l'exécute, un nouveau message ne lit que le prompt système dans le cache. Le prompt entier n'est lu dans le cache que si tu le renvoies à l'identique. Les autres services vers lesquels OpenRouter envoie GPT, comme Azure et Amazon Bedrock, n'ont pas été testés. Pour qu'OpenRouter essaie d'abord OpenAI, définis le **Fournisseur préféré** du modèle sur `openai`. Quand OpenAI ne peut pas prendre une requête, OpenRouter peut quand même l'envoyer à un autre service, et ce message relit l'historique du chat sans le cache.

La mise en cache économise le plus quand le début du prompt reste identique entre les messages. Voir [Ordonner les sections pour la mise en cache du prompt](../prompts/presets.md#order-sections-for-prompt-caching).

> **Note :** Écrire dans le cache coûte plus cher qu'une entrée ordinaire, par exemple 1,25 fois pour le cache de 5 minutes de Claude et 2 fois pour son cache d'une heure. La lecture coûte beaucoup moins cher. Voir le [guide de mise en cache du prompt](https://openrouter.ai/docs/guides/best-practices/prompt-caching) d'OpenRouter.

### NanoGPT

**NanoGPT** est un agrégateur sans liste de modèles intégrée. Une fois le compte connecté, le sélecteur charge les modèles auxquels ton compte a droit. Il lit le catalogue détaillé de NanoGPT et indique quels modèles ton abonnement couvre :

| Pastille | Signification |
| --- | --- |
| **Plan** (forfait) | Inclus dans ton abonnement, au tarif normal. |
| Un taux supérieur comme **Plan ×2** | Inclus, mais chaque token consomme d'autant plus ton quota. |
| **Paid** (payant), ou un prix | Non inclus. L'utilisation est facturée sur ton solde payant. |
| Pas de pastille | NanoGPT n'avait aucune donnée d'abonnement pour ce modèle. |

#### Consommation de l'abonnement

Avec un abonnement NanoGPT, le compte peut afficher ton quota en temps réel.

1. Clique sur **⋯** sur la ligne du compte, choisis **Edit account** (modifier le compte) et ouvre **Usage and balance** (utilisation et solde).
2. Si les lectures externes sont désactivées, clique sur **Turn on** (activer). Pour ajouter une clé de gestion, clique sur **Add a usage-only key** (ajouter une clé réservée à la consommation), colle-la, puis clique sur **Show usage** (afficher la consommation).
3. Active **Show the usage meter on the card** (afficher l'indicateur de consommation sur la carte) et enregistre.

L'indicateur affiche tes quotas hebdomadaires et quotidiens de tokens d'entrée, avec ce qu'il reste et le moment où chacun se réinitialise, par exemple `42M remaining · resets in 4d`. Un quota que NanoGPT ne peut pas communiquer apparaît comme inconnu, et non comme inutilisé. Un abonnement inactif est signalé au lieu d'être représenté comme plein. Le bouton d'actualisation le relit.

Deux identifiants permettent de lire la consommation :

- **Management key** (clé de gestion, recommandée). Crée-en une sur `https://nano-gpt.com/settings#management-api-tokens`, uniquement pour lire la consommation. Elle lit les quotas, mais ne peut ni exécuter de modèles ni dépenser ton solde. Marinara la conserve chiffrée et l'envoie uniquement au point d'accès de gestion de NanoGPT.
- **Ta clé API**, utilisée quand aucune clé de gestion n'est enregistrée. Cela fonctionne, mais la lecture du quota utilise alors une clé qui peut dépenser ton solde.

Le même indicateur apparaît sous la barre de contexte dans le sélecteur de connexion d'un chat et dans les réglages **Connection** (connexion) du chat. Il n'apparaît que si le modèle du chat est un modèle NanoGPT dont l'indicateur est activé, et pas pour **Shuffle** (mélange).

### xAI / Grok

**xAI / Grok** fait tourner les modèles Grok. Grok 4.6 et 4.7 disposent d'une fenêtre de contexte de 500 000 tokens et d'un raisonnement allant jusqu'à **Extra high** (très élevé). Ils prennent en charge les outils du chat, dont **Web Search** (recherche web), pour que les résultats de recherche alimentent la réponse finale.

### Arli AI

**Arli AI** est un service de chat hébergé sans liste de modèles intégrée. Une fois le compte connecté, le sélecteur charge ses modèles. Pour les images Arli AI, ajoute **Arli AI** et choisis des modèles **Image** sur le même compte.

### Z.AI

**Z.AI** sert les modèles GLM (GLM 5.4, GLM 5.3, GLM 5.3 Flash et les précédents) sur sa propre API. Les modèles GLM 5.2, 5.3 et 5.4 acceptent le niveau de raisonnement **Max**. L'adresse par défaut correspond au point d'accès facturé à l'usage. Le Coding Plan de Z.AI utilise un autre point d'accès : une clé Coding Plan risque donc de ne pas fonctionner ici.

Pour utiliser une clé du GLM Coding Plan, règle le champ **Address** du compte sur `https://api.z.ai/api/coding/paas/v4`.

GLM 5.3 et GLM 5.4 réfléchissent toujours : Marinara envoie donc leur **Effort de raisonnement** avec la valeur **Faible**, **Élevé** ou **Max**, jamais **Désactivé**.

### DeepSeek

**DeepSeek** sert `deepseek-flash` et `deepseek-v4-pro`. DeepSeek réfléchit par défaut. Son réglage **Effort de raisonnement** utilise les niveaux propres à DeepSeek, et **Désactivé** coupe la réflexion pour cette requête. DeepSeek traite une requête au niveau **Moyen** comme une requête au niveau **Élevé**. La réflexion apparaît dans la réponse, avec l'affichage habituel des pensées.

Certains paramètres ne s'appliquent pas : le panneau les omet donc. **Verbosité**, **Top K** et les pénalités sont abandonnés et ignorés. Tu ne vois **Temperature** (température) que quand la réflexion est désactivée. Tu vois **Top P** pour `deepseek-v4-pro` quand la réflexion est désactivée, et pour `deepseek-flash` quand elle est active.

Connecte DeepSeek avec sa propre tuile, plutôt que de diriger **OpenAI** vers l'adresse de DeepSeek. Le service OpenAI attend les modèles d'OpenAI : avec un modèle DeepSeek, il masque donc les commandes de génération et n'envoie presque aucun de tes réglages.

DeepSeek applique un demi-tarif en dehors de ses heures de pointe. Pour voir quel tarif s'applique en ce moment et quand il change, clique sur **⋯** sur la ligne du compte, choisis **Edit account** et regarde sous **Usage and balance**. Quand Marinara affiche un prix à côté d'un modèle DeepSeek, c'est celui qui s'applique en ce moment.

### AI Horde

**AI Horde** est un réseau gratuit où des bénévoles font tourner des modèles sur leurs propres ordinateurs. Sa tuile configure un compte **OpenAI-compatible** avec l'adresse d'AI Horde.

Le champ **API key** contient au départ la clé anonyme `0000000000`, qui fonctionne sans compte. Les requêtes anonymes attendent le plus longtemps dans la file d'attente. Avec une clé gratuite obtenue sur `aihorde.net/register`, l'attente est plus courte, et tu gagnes des kudos (des points Horde qui font remonter tes requêtes dans la file) quand tu partages ton propre ordinateur avec le réseau.

Sans kudos, AI Horde limite aussi la longueur d'une réponse et d'un prompt (tout ce que Marinara envoie avec ton message). Les limites baissent quand le réseau est très sollicité. Marinara refait alors la demande de lui-même : avec une réponse plus courte et, si le prompt est trop long, sans les messages les plus anciens.

La liste des modèles affiche les modèles que des bénévoles font tourner en ce moment : elle change donc souvent. C'est la file d'attente qui décide du temps de réponse : quelques secondes ou plusieurs minutes. Si une réponse dépasse le délai d'expiration, essaie un autre modèle ou augmente les délais du serveur (voir [Délais d'expiration](#timeouts)).

### BeaverNet

**BeaverNet** est un réseau communautaire gratuit : des personnes qui ont des cartes graphiques inutilisées font tourner des modèles, et tous les autres s'en servent. Sa tuile configure un compte **OpenAI-compatible** avec l'adresse de BeaverNet. Crée une clé gratuite sur `net.beaverai.org/account`.

### OpenAI-compatible

Le service **OpenAI-compatible** connecte un serveur ou un proxy qui accepte le format de requête d'OpenAI, comme Ollama, LM Studio ou KoboldCpp. Dans la fenêtre **Add account**, il apparaît sous le nom **OpenAI-compatible address** (adresse compatible OpenAI). Sur la plupart des serveurs locaux, la clé peut rester vide. C'est toi qui saisis l'adresse : l'adresse `/v1` du serveur, ou son adresse de chat complète qui se termine par `/chat/completions`. Consulte [Connecter un modèle local ou auto-hébergé](local-self-hosted.md). Pour le petit modèle que Marinara fait tourner lui-même, consulte [Configuration du modèle intégré](local-model.md).

## Images et vidéo

Dans **Ajouter un compte**, clique sur **Image** ou **Vidéo** pour afficher ces tuiles. Chacune a sa propre adresse et sa propre règle sur la nécessité d'une clé. Les tuiles sont NovelAI, Venice.ai, Atlas Cloud, fal.ai, SpicyAPI, Pollinations, Stable Horde, Seedance 2.0, Kling, Block Entropy et des serveurs que tu fais tourner : ComfyUI, SD Web UI (AUTOMATIC1111 / Forge), SwarmUI, RunPod Serverless (ComfyUI) et Draw Things. Draw Things, ComfyUI, SwarmUI, SD Web UI et RunPod portent l'étiquette **Auto-hébergé**.

Les modèles d'images et de vidéo d'OpenAI, OpenRouter, xAI, NanoGPT, Arli AI, Z.AI et Google proviennent de ton compte de chat pour ce service. Ajoute le compte de chat, puis choisis des modèles **Image** ou **Video** (vidéo) sur ce compte.

**Kling** demande une clé API obtenue sur [kling.ai/dev/api-key](https://kling.ai/dev/api-key) et des unités prépayées. Un abonnement à l'application Kling ne les comprend pas. Consulte [Modèles Kling](../media/scene-video.md#kling-models).

Consulte [Fournisseurs de génération d'images et configuration](../media/image-providers.md) et [Génération de vidéos de scène](../media/scene-video.md).

## Decision

La pastille de type **Décision** dans **Ajouter un compte** liste **TypeSafe** (adresse par défaut `https://api.typesafe.ai`), **Serveur de décision personnel**, ainsi que **NanoGPT**, **OpenRouter** et **Google Gemini**, qui ont leurs propres modèles de décision (voir [Via NanoGPT](decision-models.md#through-nanogpt) et [Via OpenRouter ou Google Gemini](decision-models.md#through-openrouter-or-google-gemini)). Les autres services de chat qui utilisent le format de chat d'OpenAI peuvent aussi prendre des décisions, mais seulement avec un modèle qui renvoie des log-probabilités (des scores pour chaque réponse possible). Un modèle de décision répond par oui ou par non à des questions sur ton chat. Consulte [Modèles de décision](decision-models.md).

## Audio

Un service audio fait parler les voix des personnages et la narration. Clique sur **Voix** dans **Ajouter un compte** pour afficher ces services. **Audio source** (source audio), dans **Edit model** (modifier le modèle), indique celui que tu as ajouté :

| Source | Ce que c'est |
| --- | --- |
| ElevenLabs | Voix des personnages et narration. |
| OpenAI-compatible | Tout serveur qui reproduit le format de synthèse vocale d'OpenAI, ainsi qu'OpenRouter, Mistral et NanoGPT. Son adresse peut être l'URL de synthèse vocale complète qui se termine par `/audio/speech`. |
| PocketTTS | Un serveur de voix gratuit que tu fais tourner sur ton propre ordinateur. |
| xAI Voice | Le service de voix de xAI. |

Le filtre **Voice** dans **Add** liste **ElevenLabs**, **PocketTTS**, **Own speech server** (ton propre serveur vocal), **Built-in model (TTS)** (modèle intégré) quand ton ordinateur peut le faire tourner, et les services de chat dont la clé donne aussi accès à la synthèse vocale : OpenRouter, Mistral, xAI et NanoGPT. OpenAI n'en fait pas partie, car il [arrête ses modèles vocaux](../media/tts-setup.md#set-the-address-key-and-model) le 6 janvier 2027. **Own speech server** est un serveur de synthèse vocale compatible OpenAI que tu fais tourner, comme Kokoro ou AllTalk, avec un champ **Server address** (adresse du serveur) et une clé facultative. Voir [Ton propre serveur vocal](../media/tts-setup.md#your-own-speech-server).

Chaque source remplit une adresse et un modèle par défaut. Le réglage **Default voice** (voix par défaut) désigne la voix utilisée quand rien de plus précis, comme une voix propre à un personnage, n'est défini. Le réglage **Request timeout (seconds)** (délai d'attente de la requête, en secondes) fixe le temps pendant lequel Marinara attend une réplique parlée. Augmente-le pour un serveur vocal lent.

Pour choisir le compte de synthèse vocale par défaut, clique sur **Voice** (voix) sur l'onglet **Jobs** (tâches). Pour lire les messages à voix haute, choisis le modèle du compte pour **Voice**. Voir [Configuration du Text to speech (TTS)](../media/tts-setup.md) et [Utiliser un modèle vocal d'un compte](../media/tts-setup.md#use-a-voice-model-from-an-account).

<a id="music--sound-effects"></a>

## Musique et effets sonores

Ce type de compte génère de la musique instrumentale et des effets sonores, séparément de la parole. Pour en ajouter un, clique sur **Music** (musique) dans **Add account**, puis sur **ElevenLabs**, **SunoAPI** ou **Own music server** (ton propre serveur de musique). Voir [Ajouter un compte Music & sound effects](connecting-to-a-provider.md#adding-a-music--sound-effects-account). Une mise à jour (voir plus bas) ou un import peut aussi en créer un. Tu en modifies un avec **Edit model**, où tu choisis son service et actives **Music generation** (génération de musique), **Sound-effect generation** (génération d'effets sonores) ou les deux. La configuration de Game en demande un dans **Music & sound effects account** (compte de musique et d'effets sonores), dont le choix par défaut est **Use the default music & sound effects account** (utiliser le compte de musique et d'effets sonores par défaut).

Les services :

- **ElevenLabs** : adresse par défaut `https://api.elevenlabs.io`. Nécessite une clé ElevenLabs. La musique et les effets sonores ont des champs de modèle distincts. ElevenLabs supprime `music_v1` le 31 janvier 2027 et `eleven_text_to_sound_v2` le 1er mars 2027. Si ton compte indique encore l'un d'eux, Marinara demande `music_v2_5` ou `eleven_text_to_sound_v3` à la place et garde les pistes que tu as déjà.
- **SunoAPI** : adresse par défaut `https://apibox.erweima.ai`. Nécessite une clé de [sunoapi.org](https://sunoapi.org/) et, quand la musique est activée, une **SunoAPI music callback URL** (URL de rappel pour la musique SunoAPI) publique en HTTPS. Il s'agit du service propre à SunoAPI, pas d'une identification avec un abonnement Suno.
- **Custom compatible server** (serveur compatible personnalisé, **Own music server** dans **Add account**) : l'adresse de ton serveur. Nécessite un chemin de point d'accès explicite pour la musique ou les effets sonores, et un format de requête pris en charge. Consulte les [contrats audio compatibles](../media/music.md#game-music-and-sound-effects-on-a-compatible-audio-server).

À savoir :

- SunoAPI a besoin de l'adresse de rappel, même si Marinara vérifie lui-même quand la piste est terminée. C'est toi qui fournis l'adresse. Marinara n'en crée pas.
- Les prompts de style musical peuvent compter jusqu'à 1 000 caractères. Ceux des effets sonores, jusqu'à 500.
- Chaque requête peut être facturée par ton fournisseur. Consulte l'[API de musique](https://docs.sunoapi.org/suno-api/generate-music) et l'[API d'effets sonores](https://docs.sunoapi.org/suno-api/generate-sounds). Les effets sonores SunoAPI n'ont pas été vérifiés avec un compte payant.

Une mise à jour depuis une version sans ce type de compte peut créer des comptes Music & sound effects à partir de tes comptes Audio. Voir [Tes données et les téléchargements optionnels](../UPGRADING.md#your-data-and-optional-downloads).

Active l'audio généré pour chaque Game, ou active **Sound cues** (indices sonores) dans les réglages des commandes de Roleplay pour utiliser `[sound: description="..."]`. Gacha Forge possède son propre réglage d'audio génératif. L'audio fourni avec Game reste disponible quand la génération est désactivée.

## Embeddings

Les embeddings transforment le texte en listes de nombres pour que Marinara puisse retrouver du texte apparenté. Ils font tourner la recherche sémantique des lorebooks et Memory recall. La plupart des services de chat te permettent de définir un modèle d'embedding et, en option, une **Embedding endpoint URL** (URL du point d'accès d'embeddings) sous **More** (plus) → **Semantic search (embeddings)** dans **Edit model**.

**Anthropic**, **Claude (Subscription)**, **OpenAI (ChatGPT)** et **Grok CLI (Subscription)** ne savent pas produire d'embeddings. Pour ceux-là, utilise le menu déroulant **Embedding provider** (fournisseur d'embeddings) pour emprunter un autre compte, comme un compte compatible OpenAI, **Google Gemini** ou le **Built-in model** (modèle intégré).

Pour utiliser une même source d'embeddings pour tous les comptes qui n'ont pas leurs propres réglages d'embedding, clique sur **Embeddings** sur l'onglet **Tâches**. L'option **Aucun (modèle local intégré)** garde le modèle d'embedding intégré. Le modèle d'embedding propre à un compte, ou son réglage **Connexion d'embedding**, reste prioritaire. Revectorise tes lorebooks et tes souvenirs après ce changement. Consulte [Recherche sémantique pour les lorebooks](../lorebooks/semantic-search.md).

<a id="built-in-embedding-model"></a>

### Modèle d'embedding intégré

Marinara peut aussi faire tourner un modèle d'embedding sur ton ordinateur, sans compte : le **Modèle intégré (embeddings)** dans l'onglet **Intégré**. Voir [Utiliser le modèle d'embedding intégré](local-model.md#use-the-built-in-embedding-model) pour les modèles proposés et la façon d'en télécharger un.

<a id="timeouts"></a>

## Délais d'expiration

Les modèles lents peuvent atteindre les délais d'expiration du serveur pour les réponses de chat et les appels d'agents. Pour les augmenter, ouvre **Settings → Advanced → Request timeouts** (paramètres → avancé → délais d'attente des requêtes). Voir [Configuration](../CONFIGURATION.md#timeouts).

## Guides associés

- [Se connecter à un fournisseur d'IA](connecting-to-a-provider.md)
- [Connexions par abonnement Claude, ChatGPT et Grok](subscription-clis.md)
- [Connecter un modèle local ou auto-hébergé](local-self-hosted.md)
- [Fournisseurs de génération d'images et configuration](../media/image-providers.md)
- [Génération de vidéos de scène](../media/scene-video.md)
- [Modèles de décision](decision-models.md)
- [Configuration du Text to speech (TTS)](../media/tts-setup.md)
