# Référence des commandes slash

Une commande slash est un raccourci que tu tapes dans la zone de message, en commençant par `/`, pour faire quelque chose rapidement. Certaines changent l'écran tout de suite. D'autres demandent au modèle d'écrire quelque chose.

## Comment fonctionnent les commandes slash

1. Tape la commande dans la zone de message, en bas d'un chat.
2. Clique sur **Send** (envoyer), ou appuie sur <kbd>Enter</kbd> si **Send on Enter** (envoyer avec Enter) est activé pour ton mode de chat. Voir [Envoyer des messages et le streaming](sending-and-streaming.md#send-on-enter).

Si une commande ne peut pas s'exécuter, par exemple parce qu'un nom est mal orthographié, Marinara t'explique pourquoi et remet dans la zone ce que tu as tapé, avec les fichiers joints. Corrige, puis envoie à nouveau.

Dès que tu tapes `/`, un menu des commandes correspondantes apparaît au-dessus de la zone. Chaque ligne indique le format de la commande et une courte description. Clique sur une ligne pour la placer dans la zone, ajoute le texte voulu, puis envoie. La ligne reste visible si tu tapes une espace après le nom d'une commande, ce qui te laisse lire son format. Le premier <kbd>Enter</kbd> ferme alors seulement le menu. Le texte indicatif de la zone mentionne aussi les commandes : **Écris ta réponse, / pour les commandes** en Roleplay, et "Message @Alice, / for commands" en Conversation. Le menu plus à côté de la zone propose les commandes les plus utilisées. La plupart ouvrent un formulaire qui remplit la commande à ta place. Voir [Le menu plus](sending-and-streaming.md#the-plus-menu). Le menu propose `/hide`, `/unhide`, `/goto`, `/scene` et `/prompt` dans les deux modes. En Roleplay, il propose aussi `/as`, `/dm`, `/html` et les commandes `/impersonate`.

Dans les tableaux, le format de chaque commande figure dans sa ligne. Remplace les libellés entre crochets, comme `[name]` ou `[range]`, par tes propres valeurs, et ne tape pas les crochets. Les éléments marqués `(optional)` peuvent être omis. Un `|` sépare les alternatives. Beaucoup de commandes ont des alias plus courts, comme `/cont` pour `/continue`. Pour voir toutes les commandes dans l'application, tape :

```text
/help
```

Certaines commandes s'exécutent dans ton navigateur et ne coûtent rien. D'autres demandent au modèle d'écrire du texte, ce qui utilise ton compte et peut consommer des tokens (les unités que les services comptent et facturent).

Les commandes slash fonctionnent dans les zones de message Conversation et Roleplay. En Game, seule `/illustrate` (ou `/ill`) employée seule, sans plage ni prompt, fonctionne, et uniquement quand les illustrations de Game sont configurées avec un compte d'images. Tout autre texte qui commence par une barre oblique est envoyé comme du texte normal. En Roleplay et en Conversation, les commandes `/photo`, `/illustrate`, `/selfie` et `/video` ont besoin de l'agent Illustrator et n'apparaissent que s'il est installé.

Plusieurs commandes utilisent des numéros de message. Marinara compte à partir du premier message du chat, qui porte le numéro 1. `/goto`, `/hide` et `/unhide` utilisent ces numéros. **Show message numbers** (afficher les numéros des messages) les affiche. Voir [Actions sur les messages](messages.md#message-display-toggles).

## Commandes de chat et de message

Elles fonctionnent en Conversation et en Roleplay.

| Commande | Ce qu'elle fait |
| --- | --- |
| `/help` | Liste toutes les commandes slash. |
| `/send` | Publie un message au nom de ton persona sans demander de réponse. Les macros sont remplacées, comme avec **Send**. Format : `/send [message]`. |
| `/continue` | Ajoute du texte à la dernière réponse de l'IA, sans nouveau message. Alias : `/cont`. **Settings → General → Responses → Add a new line before /continue text** (Paramètres → Général → Réponses → ajouter une nouvelle ligne avant le texte de /continue) détermine si le texte commence après une ligne vide ou juste à la coupure. |
| `/goto` | Fait défiler le chat jusqu'à un numéro de message. Alias : `/jump`, `/scroll`. Format : `/goto [number]`. |
| `/hide` | Masque des messages au modèle pour les tours suivants. Format : `/hide [range] [name (optional)]`. |
| `/unhide` | Envoie de nouveau au modèle les messages masqués. Format : `/unhide [range] [name (optional)]`. |
| `/sys` | Ajoute un message système. Il apparaît dans le chat et oriente le modèle, mais aucun personnage ne le prononce. Alias : `/system`. Format : `/sys [message]`. |
| `/prompt` | Ouvre l'aperçu du prompt de ce chat sans envoyer de message. `{{prompt}}` fait la même chose. Voir [Peek prompt](peek-prompt.md). |
| `/macros` | Liste les macros de prompt comme `{{user}}` et `{{char}}`. Alias : `/macro`. |
| `/photo` | Ouvre **Generate a picture** (générer une image) pour créer une image et la joindre à ton prochain message. Le texte que tu saisis après la commande devient la description de l'image. Nécessite l'agent Illustrator. Voir [Générer une image](sending-and-streaming.md#generate-a-picture). Format : `/photo [what it shows (optional)]`. |
| `/remind` | Lance un minuteur, puis publie un rappel dans le chat. Alias : `/reminder`, `/timer`. Format : `/remind [time] [message]`. |

Exemples :

```text
/goto 27
/hide 3-8
/remind 30m check the oven
```

`/hide` et `/unhide` acceptent un numéro, une plage, ou un mélange des deux : `/hide 5`, `/hide 3-8`, `/hide 2-5,9,12`. Les messages masqués restent dans le chat, mais le modèle ne les lit pas.

En Roleplay, ajoute un nom de personnage après la plage pour masquer les messages uniquement pour ce personnage, ou pour annuler ce masquage. Ce que les autres personnages peuvent voir ne change pas.

```text
/hide 3-8 Maukie
/hide 2-5,9 "Powers That Be"
/unhide 3-8 Maukie
```

Sans nom, `/unhide` ne rétablit que les messages masqués pour tout le monde. Avec un nom, la commande laisse ces messages de côté.

Mets entre guillemets les noms qui contiennent des espaces. Les anciennes formes avec le nom en premier, comme `/hide Maukie 3-8`, fonctionnent toujours. Si un nom correspond à plusieurs personnages, utilise le nom complet. Mets les noms numériques entre guillemets pour les distinguer des numéros de message, par exemple `/hide 1 "123"`. Pour voir à qui un message est masqué, ouvre son sélecteur d'avatars **Hide from AI** (masquer pour l'IA) dans un chat Roleplay de groupe.

`/remind` prend une durée avec `h` (heures), `m` (minutes) ou `s` (secondes), puis un message. Le rappel est enregistré uniquement dans la session de ton navigateur : garde l'onglet ouvert jusqu'à ce qu'il apparaisse.

## Commandes d'histoire et de roleplay

| Commande | Ce qu'elle fait |
| --- | --- |
| `/guided` | Oriente la prochaine réponse. Alias : `/narrator`, `/narrate`, `/nar`. Format : `/guided [direction]`. |
| `/as` | Publie un message au nom d'un personnage, ou demande à ce personnage de répondre. Les fichiers joints dans la zone de saisie partent avec le message du personnage. Alias : `/respond`. Format : `/as [name] [message (optional)]`. |
| `/dm` | Roleplay uniquement. Écrit à un personnage de l'histoire : dans la Conversation liée, ou avec `private`, dans un chat privé avec lui. Avec `group`, le message va à tout le monde dans la Conversation liée, sans qu'aucun personnage soit choisi. Le personnage répond là-bas ; le Roleplay ne répond pas. Aussi `/text`. Voir [Écrire à un personnage depuis l'histoire](connected-chats.md#text-a-character-from-the-story). Formats : `/dm [name] [message]`, `/dm private [name] [message]`, `/dm group [message]` (sans nom). |
| `/emote` | Liste ou change une expression de sprite. Alias : `/emotion`, `/sprite`. Format : `/emote [expression]`. |
| `/roll` | Lance des dés et publie le résultat. Alias : `/r`, `/dice`. Format : `/roll [dice (optional)]`. |
| `/random` | Demande au modèle d'ajouter un événement surprise. Alias : `/rand`, `/event`. |
| `/scene` | Démarre une scène Roleplay qui crée une branche à partir du chat. Fonctionne en Conversation et en Roleplay. Alias : `/rp`. Format : `/scene [description (optional)]`. |
| `/illustrate` | Roleplay uniquement. Génère une image de galerie. Nécessite l'agent Illustrator. Alias : `/ill`. Format : `/illustrate [range=N-M] [characters="Name, Name"] [template=name] [prompt]`. |
| `/html` | Roleplay uniquement. Crée un artefact propre à l'univers de l'histoire, comme `a spellbook page`, à la fin de la dernière réponse. Format : `/html [what you want]`. |
| `/video` | Roleplay uniquement. Crée un court clip de la dernière réponse, ou de ta description, sous cette réponse. Suit le réglage **First frame** (première image) d'Illustrator. Nécessite Illustrator. Format : `/video [description]`. |
| `/impersonate` | Écrit une réponse avec ton persona. La publie, ou écrit un brouillon dans la zone de message si **Result goes to** (destination du résultat) est réglé sur **Message draft** (brouillon de message) dans les réglages du chat. Aussi `/imp`. Format : `/impersonate [direction (optional)]`. |
| `/impersonate_draft` | Écrit la réponse de ton persona dans la zone de message pour la modifier avant l’envoi. Rien n’est publié. Aussi `/impd`, `/imp_draft`. Format : `/impersonate_draft [direction (optional)]`. |
| `/impersonate_post` | Écrit et publie immédiatement la réponse de ton persona, quel que soit le réglage **Result goes to**. Aussi `/impp`, `/imp_post`. Format : `/impersonate_post [direction (optional)]`. |
| `/impersonate_prompt` | Définit l'instruction qu'utilise `/impersonate` dans ce chat. Alias : `/imp_prompt`. Format : `/impersonate_prompt [prompt or reset]`. |

La plupart donnent le meilleur résultat en Roleplay. Les commandes `/impersonate` ne sont pas disponibles en Conversation.

### Orienter une réponse

```text
/guided make him confess he is lying
/guided respond as "Powers That Be" describe the approaching storm
```

`reply as` et `respond for` fonctionnent aussi à la place de `respond as`. Voir [Génération guidée et Impersonate](guided-and-impersonate.md).

### Publier au nom d'un personnage

Omets le message pour que le modèle écrive la prochaine réponse de ce personnage. Les fichiers joints dans la zone de saisie sont publiés avec le message du personnage, comme si ce personnage les avait envoyés. Avec des fichiers et sans message, les fichiers sont publiés seuls. Si tu as choisi un message auquel répondre, le message du personnage y répond.

```text
/as Dottore "The experiment begins."
/as Dottore
```

### Lancer les dés

`/roll 2d6` lance deux dés à six faces. Ajoute un modificateur, comme dans `/roll 1d20+5`. Sans rien derrière, `/roll` lance `1d20`. Pour ne garder qu'une partie des dés, ajoute `kh` (garder les plus hauts) ou `kl` (garder les plus bas) et un nombre : `/roll 4d6kh3` additionne les trois plus hauts, et `/roll 2d20kl1` garde le plus bas des deux. `dl` et `dh` écartent plutôt les plus bas ou les plus hauts, comme dans `/roll 4d6dl1`. Les dés qui ne comptent pas dans le total restent affichés, en grisé.

### Changer de sprite

Un sprite est une image du personnage qui montre une expression. Tape `/emote` seul pour voir les expressions disponibles, ou nommes-en une :

```text
/emote joy
/emote "Powers That Be" joy
```

Avec un nom et sans expression, la commande liste les expressions de ce personnage. Elle nécessite un chat Roleplay avec des sprites téléversés. Voir [Sprites de personnage](../characters/sprites.md).

<a id="illustrate-and-make-artifacts"></a>

### Illustrer et créer des artefacts

`/illustrate range=12` illustre le message 12. `/illustrate range=12-18` envoie les messages 12 à 18 à Illustrator. Utilise les mêmes numéros de message que pour `/goto`, dans l'ordre croissant, avec au plus 200 messages. Les messages masqués restent exclus. L'image est jointe au dernier message visible de la plage. Les messages plus anciens restent disponibles avec Advanced memory activé. Sans `range=`, la commande porte sur la scène actuelle. Sans `template=`, un prompt que tu saisis est utilisé tel quel.

`template=` dessine une seule image dans un autre des styles du sélecteur **Prompt mode** (mode de prompt) d'Illustrator. Le chat conserve son propre **Prompt mode**. Tape le nom du style tel que le sélecteur l'affiche, sans distinction de majuscules ni de minuscules. Les espaces, `-` et `_` sont considérés comme identiques, et un nom qui contient des espaces se met entre guillemets. `template=default` correspond à **Illustration**.

```text
/illustrate template=comic-page
/illustrate range=17 template="Comic Page" Aster holds the gate open and looks back
```

Avec `template=`, le texte que tu tapes, au plus 2 000 caractères, indique au modèle qui rédige le prompt ce qu'il doit montrer, et le style vient toujours du mode. **Attach card appearance** (joindre l'apparence de la fiche) et **Send avatar references** (envoyer les avatars en référence) fonctionnent comme pour le bouton **Illustrate** (illustrer) de la Gallery. Place `range=` et `template=` avant ton texte, dans n'importe quel ordre. Un nom qui ne correspond à aucun style affiche la liste de ceux que tu peux utiliser. Si deux styles portent le même nom, tape l'identifiant que le message indique entre parenthèses.

Avec `characters=`, indique les personnes qui figurent sur l'image, séparées par des virgules. Utilise le nom de chaque personnage tel qu'il apparaît dans le chat, ou seulement le prénom, et `me` pour ton persona. Si un personnage porte le nom de ton persona, `me` est refusé. Nomme le personnage ou retire-le de la liste. Le modèle qui écrit le prompt ne reçoit que l'apparence et les images de référence des personnes choisies, ainsi que leurs descriptions de personnage avec NovelAI. Sans `characters=`, la scène décide qui apparaît. Si tu ajoutes du texte avec `characters=`, jusqu'à 2 000 caractères servent de consigne au modèle qui écrit le prompt, au lieu d'être utilisés tels quels. Tu peux indiquer jusqu'à 12 noms.

```text
/illustrate characters="Raven, Beast Boy"
/illustrate range=12-18 characters="Raven, me" The two of them on the rooftop
```

`/html a terminal readout` ne nécessite aucun agent et fonctionne que **HTML artifacts** (artefacts HTML) soit activé ou non. Le narrateur peut faire la même demande avec `[html: prompt="..."]` quand **HTML artifacts** est activé dans **Chat settings → Agents → Commands** (réglages du chat → agents → commandes). Voir [Artefacts à la demande](../roleplay/commands.md#artifacts-on-demand).

### Écrire ta réponse

`/impersonate ask about the weather` écrit une réponse avec la voix de ton persona. Voir [Écrire ta réponse avec Impersonate](guided-and-impersonate.md#write-your-reply-with-impersonate).

## Commandes du mode Conversation

Ces commandes fonctionnent uniquement dans un chat Conversation.

| Commande | Ce qu'elle fait |
| --- | --- |
| `/games` | Ouvre le sélecteur des jeux installés. `/game` et `/play` font la même chose. |
| `/selfie` | Envoie un selfie avec l'agent Illustrator. Indique le personnage qui le prend, ou utilise `me` pour le tien, puis précise ce qu'il doit montrer. Voir [Demander un selfie à la main](../conversation/selfies.md#ask-for-a-selfie-by-hand). Ajoute `with="Name, Name"` pour un selfie de groupe. Format : `/selfie [name or me] [with="Name, Name"] [what it should show]`. |
| `/video` | Demande à un personnage d'envoyer un court message vidéo, avec les réglages **Video messages** (messages vidéo) du chat. Voir [Messages vidéo](../conversation/selfies.md#video-messages). Format : `/video [name (optional)]`. |
| `/lastcard` | Démarre une partie de Last Card avec les personnages du chat. |
| `/chess` | Démarre une partie d'échecs en tête-à-tête avec un personnage. |
| `/poker` | Démarre une partie de Texas Hold'em avec les personnages. |
| `/8ball` | Démarre une partie de billard 8-ball en tête-à-tête avec un personnage. `/pool` fait la même chose. |
| `/status` | Définit ou efface le statut de présence d'un personnage. Format : `/status [online, idle, dnd, offline or clear] [name]`. |

Les commandes de jeu ouvrent l'écran de configuration du jeu concerné, et chacune n'apparaît que si l'agent de son jeu est installé. Tu peux jouer à une seule partie à la fois dans un chat. Voir [Jeux de table](../conversation/table-games.md).

`/status` remplace la présence d'un personnage. Le statut peut être `online`, `idle`, `dnd` (ne pas déranger) ou `offline`. `clear` supprime ce remplacement. Dans un chat à plusieurs personnages, ajoute le nom à la fin.

```text
/status idle
/status online Alice
```

## Guides associés

- [Génération guidée et Impersonate](guided-and-impersonate.md) : `/guided`, `/impersonate` et réponses rapides.
- [Envoyer des messages et suivre leur génération](sending-and-streaming.md#the-plus-menu) : le menu plus, qui exécute les commandes courantes pour toi.
- [Actions sur les messages : modifier, supprimer, swipe et régénérer](messages.md) : `/continue`, `/hide` et `/goto` en contexte.
- [Macros de prompt](../prompts/macros.md) : les macros à doubles accolades utilisables dans les messages.
