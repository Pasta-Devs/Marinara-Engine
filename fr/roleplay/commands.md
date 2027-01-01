# Commandes de Roleplay

Les commandes sont des actions qu'un personnage peut effectuer de lui-même dans un chat Roleplay. Le personnage écrit une commande dans sa réponse sous forme d'un court texte entre crochets, comme `[illustrate: ...]`. Marinara lit les crochets, effectue l'action et masque les crochets dans le message. Utilise-les pour que les personnages affichent une image, jouent un son, gardent un secret, cachent qui est quelqu'un ou lancent un combat sans que tu le demandes. Elles sont toutes facultatives et désactivées au départ.

<a id="turn-on-a-command"></a>

## Activer une commande

1. Ouvre **Réglages du chat → Agents** et déplie **Commandes**.
2. Active l'interrupteur **Commandes** en haut. Toutes les commandes qu'il contient sont désactivées au départ.
3. Active les commandes que tu veux. Une commande grisée indique ce qui lui manque encore.

- **Illustrations**, **Clips vidéo** : ajoute l'agent Illustrator à ce chat.
- **Combat** : ajoute l'agent Combat à ce chat.
- **Bande-son** : ajoute l'agent Music DJ et active les agents.
- **Murmure** : utilise un chat solo, ou un chat de groupe avec la génération **Individuel**.
- **Indices sonores** : rien de plus pour jouer les sons des ressources de jeu. Pour générer de nouveaux sons, choisis un compte Musique et effets sonores avec les effets sonores activés.
- **Images de la galerie** : des images avec une description dans la galerie de chaque personnage. Jusqu'à 20 des plus récentes sont proposées, sans les emojis ni les autocollants. Voir [Décrire les images](../characters/galleries.md#describe-pictures).
- **Documents**, **Artefacts HTML**, **Masks** (masques), **Notes personnelles**, **Rappels**, **Jets de dés**, **Messages privés**, **Interruptions** : rien de plus.

**Jets de dés**, **Combat**, **Documents**, **Murmure** et **Masks** demandent aussi qui peut les utiliser : **Tous** les personnages, ou seulement le **Narrateur**. Le narrateur est le personnage que tu choisis sous **Personnage narrateur**. Le narrateur peut utiliser les commandes réservées au narrateur et lire les notes, les rappels, les murmures et les masques de tout le monde.

Si ça n'a pas marché : il manque à une commande grisée son agent ou le bon type de chat. Lis la ligne sous son interrupteur.

## Illustrations

Avant de commencer : ajoute l'agent Illustrator au chat et active **Illustrations**.

Un personnage peut demander une image avec `[illustrate: subject="..." characters="..."]`. L'image utilise les réglages d'Illustrator du chat et apparaît sous le message.

Active **Afficher dans le texte** pour afficher chaque image dans le message, là où le personnage a écrit la commande. Sélectionne une image pour voir son prompt. Pour retirer une image, fais un clic droit dessus, ou maintiens le doigt appuyé dessus sur un téléphone, puis sélectionne **Remove from message** (retirer du message). Le réglage ne s'applique qu'aux nouvelles images. Les images que l'agent Illustrator crée de lui-même et la disposition Visual novel ne changent pas.

Tu peux aussi créer toi-même une illustration avec `/illustrate`. En Roleplay, il faut l'agent Illustrator.

<a id="sound-cues"></a>

## Indices sonores

Active **Indices sonores** pour permettre à un personnage de jouer un son bref avec `[sound: description="..."]`. Marinara cherche d'abord un effet sonore correspondant dans les [ressources de jeu](../game/game-assets.md) : les sons de départ, tes fichiers téléversés et les sons générés auparavant. Marinara effectue la recherche comme en Game mode, avec les mots des noms de dossiers et de fichiers, et par le sens quand [Rechercher les ressources par le sens](../game/game-assets.md#match-assets-by-meaning) est activé.

**Source des sons** définit ce qui se passe quand aucun son ne correspond :

| Option | Quand aucun effet sonore ne correspond |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| **Bibliothèque, puis génération** (par défaut) | Marinara génère un nouveau son avec le **Compte pour les effets sonores** et l'enregistre dans les ressources de jeu, où de futurs indices sonores pourront le retrouver. |
| **Bibliothèque uniquement** | Aucun son n'est joué. Marinara ne génère rien : aucun compte n'est nécessaire. |

Si ça n'a pas marché : avec **Bibliothèque uniquement**, téléverse un son dont le nom de fichier décrit le contenu, ou active **Rechercher les ressources par le sens**.

<a id="artifacts-on-demand"></a>

## Artefacts à la demande

Active **Artefacts HTML** pour permettre au narrateur de créer un objet de l'univers, comme une page de grimoire, un panneau, un croquis sur une lettre ou un affichage de terminal. La commande est `[html: prompt="..."]`. Elle ne nécessite aucun agent. Tu peux aussi en demander un toi-même avec `/html <what you want>`.

L'artefact apparaît là où le narrateur a placé la commande, une fois la réponse terminée. Dans la disposition Visual novel, tu ne vois qu'un marqueur. Une réponse peut créer au plus 3 artefacts, chacun avec une requête distincte au modèle. La requête utilise la connexion de l'agent **Immersive HTML** s'il en a une, puis ta connexion d'agent par défaut, puis celle du chat. Le réglage **Requêtes parallèles** de cette connexion (dans l'éditeur de compte) définit combien peuvent s'exécuter à la fois. Pour une simple page mise en forme, les types intégrés de **Documents** sont gratuits et instantanés.

Le narrateur ne voit pas le HTML de l'artefact. Aux tours suivants, le narrateur voit une courte version en texte brut : le texte lisible de l'artefact et une ligne décrivant son apparence. Ouvre le marqueur "used html command" sous le message pour lire ou modifier ce texte, ou pour supprimer l'artefact, ce qui le retire aussi de la mémoire du narrateur. Si la création de l'artefact échoue, le marqueur en indique la raison.

<a id="let-characters-start-a-fight"></a>

## Laisser les personnages lancer un combat

Avant de commencer : installe **Combat** depuis **Agents → Agent organizer**, ajoute l'agent **Combat** à ce chat et active la commande **Combat**.

Un personnage peut alors lancer un combat avec `[combat]` quand la scène tourne à l'affrontement. L'agent Combat commence alors à suivre une rencontre à partir de la scène actuelle. Quand cette commande est activée, l'agent Combat ne s'exécute pas à chaque réponse. Il ne s'exécute qu'après une commande `[combat]` ou pendant une rencontre déjà en cours.

Choisis **Qui peut lancer un combat** : **Tous** les personnages, ou seulement le **Narrateur**. Tu peux toujours lancer toi-même un combat avec **Rencontre**. Voir [Rencontres de combat (Roleplay)](combat-encounters.md).

<a id="whispers-and-secrets"></a>

## Murmures et secrets

Active **Murmure** pour les apartés privés, les secrets et les visions dans une réponse. La commande est `[whisper: character="name" text="the secret"]`. Nomme exactement un personnage du chat, ou ton persona. Seuls ce personnage, le narrateur et l'expéditeur reçoivent le texte dans leurs prompts. L'expéditeur est le personnage qui a murmuré, ou ton persona quand tu utilises Impersonate. Marinara ignore un murmure dont le nom est inconnu ou ambigu, pour que le secret ne soit pas divulgué.

- **Révéler un secret** affiche un murmure sur ton écran. Cela ne change que ce que tu vois, pas ce que les personnages savent. Les murmures destinés à ton persona sont visibles immédiatement.
- Quand une voix lit la réponse, elle chuchote ce qui a été murmuré à ton persona. Les murmures à un personnage ne sont jamais lus à voix haute. Voir [Murmures à ton persona](../media/tts-setup.md#whispers-to-your-persona).
- **Modifier le murmure** permet de changer le texte, puis de cliquer sur **Enregistrer**. Pour retirer un murmure, vide son texte et clique sur **Enregistrer**. **Annuler** le laisse tel quel.
- Tu peux écrire un murmure dans ton propre message pour murmurer à un personnage. La même commande entre crochets fonctionne quand tu modifies le message d'un personnage ou du narrateur. Le texte peut s'étendre sur plusieurs lignes et garder des guillemets, comme `text=""I love you.""`.
- Un message qui ne contient qu'un murmure est masqué pour les personnages qui ne sont pas censés le recevoir.
- Si tu utilises **Masquer pour l'IA** sur un message pour certains personnages, le destinataire du murmure reçoit toujours le murmure, mais rien du reste du message.

Les agents peuvent aussi lire les murmures :

- Ces agents les lisent : Echo Chamber, les trackers, Lorebook Keeper et Long-Term Memory. Dans les chats de groupe, l'ordre de réponse **Intelligent** les lit aussi : un murmure peut donc faire répondre ce personnage en premier.
- Chaque murmure est marqué comme privé et nomme son destinataire. Un agent peut utiliser un murmure dans ce qu'il écrit, comme une entrée de lorebook ou une note de tracker, et d'autres personnages peuvent alors voir ce texte.
- Dans un salon multijoueur hébergé, les agents et l'ordre de réponse **Intelligent** ne reçoivent aucun murmure.
- Relationship Tracker et Memory Nag lisent eux-mêmes le chat et ne voient pas les murmures.

<a id="hide-a-truth-behind-a-phrase"></a>
## Cacher une vérité derrière une formule

Active **Masks** pour qu'un personnage ou le narrateur puisse te cacher quelque chose, par exemple l'identité d'un inconnu ou le contenu d'une boîte, tout en fixant la vérité à l'avance. La commande est `[mask: show="a man in a green sweater" truth="Joe Smith"]`. Tu lis seulement la formule, au fil de la phrase. Les réponses suivantes reçoivent la formule et la vérité, donc l'histoire reste cohérente. Les masques fonctionnent dans les chats solo et dans les deux types de chat de groupe.

Qui reçoit la vérité dans son prompt :

- Dans un chat solo, ou avec la génération **Fusionné (narrateur)** : le personnage ou le narrateur qui répond.
- Avec la génération **Individuel** : le personnage qui a écrit le masque, le narrateur et les personnages que le masque nomme avec `known="name, name"`. Marinara ignore un nom inconnu ou qui correspond à deux personnages. Tous les autres reçoivent seulement la formule.
- Ton persona reçoit seulement la formule quand tu utilises **Impersonate** (incarner).

**Masked phrases** (formules masquées), sous l'interrupteur, règle ce que tu vois :

| Option | Ce que tu vois |
| --- | --- |
| **Hidden** (masqué, par défaut) | Rien ne signale la formule, et aucun avis n'indique qu'un personnage a utilisé un masque. |
| **Spoiler** | La formule est soulignée en pointillé. Sélectionne-la pour lire sa vérité ou pour choisir **Modifier**. |

Pour lire, modifier ou retirer un masque, même avec **Hidden** :

1. Sous le message, ouvre **More actions** (plus d'actions) et choisis **Masks**. Tant que la commande est active, chaque message a cette entrée : elle ne trahit donc aucun masque.
2. Modifie le texte sous **Truth** (vérité), puis choisis **Enregistrer**. Avec la génération **Individuel**, tu peux aussi activer des personnages sous **Who else knows the truth** (qui d'autre connaît la vérité).
3. Pour enlever un masque, choisis **Remove** (retirer). La formule reste dans le message. Les réponses suivantes ne reçoivent plus la vérité.

Tu peux écrire un masque dans ton propre message, ou quand tu modifies n'importe quel message. Quand tu modifies un message qui contient un masque, garde sa formule dans le texte. Si tu la supprimes ou la reformules, le masque disparaît aussi.

> **Remarque :** La vérité peut quand même te parvenir par d'autres voies. Un personnage peut la laisser échapper dans une réponse. Les agents qui lisent les murmures, comme les trackers et Lorebook Keeper, lisent aussi les masques, et ce qu'ils écrivent peut trahir la vérité. [Peek prompt](../chats/peek-prompt.md) affiche tout le prompt, avec chaque vérité.

Les résumés du chat et [Advanced memory recall](../agents/advanced-memory.md) lisent seulement la formule. Dans un salon multijoueur hébergé, les invités et les agents reçoivent eux aussi seulement la formule.

## Notes dans un groupe Merged

Avec la génération **Fusionné (narrateur)**, une seule réponse fait parler tous les personnages : le narrateur conserve donc toutes les notes et tous les rappels :

- Une note qui ne nomme aucun personnage appartient au narrateur, pour les fils de l'histoire qu'il veut garder en tête. Si tu as choisi un **Personnage narrateur**, la note appartient à ce personnage.
- Le narrateur peut aussi conserver une note pour un personnage, par exemple ses secrets ou ses projets. Dans le prompt, la note est indiquée comme connue de ce seul personnage.
- Si tu passes le groupe en génération **Individuel**, chaque note appartient de nouveau à son propriétaire. Un personnage ne reçoit de nouveau que ses propres notes, et le personnage narrateur continue de toutes les lire.

<a id="your-private-notes"></a>

## Tes notes privées

Active **Notes personnelles**, puis écris `[notes: content="your private note"]` dans ton propre message. Seul le narrateur reçoit ces notes, pas les autres personnages ni les agents partagés. Utilise les détails de commande du message pour en modifier ou en supprimer une. Si un personnage est désactivé ou retiré du groupe, le narrateur cesse de recevoir ses notes. Réactiver le personnage les rétablit.

Tu peux aussi garder une note sur un message :

1. Choisis **Marque-page, épingle ou note** sous le message.
2. Écris une **Note privée**. Par défaut, elle reste privée et n'est pas envoyée au modèle.
3. Pour la partager avec le modèle, active **Montrer la note au personnage narrateur** et choisis un personnage. Seul ce personnage reçoit la note, à côté de ce message. Le partage nécessite un chat solo ou une génération de groupe **Individuel**.

**Retirer la note** arrête aussi son partage.

<a id="video-clips"></a>

## Clips vidéo

Avant de commencer : ajoute l'agent Illustrator au chat et choisis une connexion vidéo sous **Vidéos de scène** dans Illustrator.

Active **Clips vidéo** pour permettre aux personnages de demander un court clip d'un moment clé avec `[video: subject="the moment" motion="what moves and how the camera moves" characters="names"]`. Le modèle reçoit pour consigne de le préférer à `[illustrate]` quand le mouvement est au cœur du moment. Le clip part de l'image choisie dans le réglage **Première image** d'Illustrator (une nouvelle image d'Illustrator, l'avatar ou le sprite du personnage, ou aucune). Le clip se lit dans la réponse une fois prêt. Les personnages ne peuvent demander un clip que lorsque **Intervalle de génération vidéo** le permet, et chaque clip compte dans **Vidéos max par réponse** (**Paramètres → Images et vidéo → Génération vidéo**).

<a id="character-interruptions"></a>

## Interruptions des personnages

Active **Interruptions** pour permettre à un personnage de couper le dernier message quand une interruption convient. La commande est `[interrupt: part="a verbatim phrase of at least three words"]`. Marinara retrouve cette phrase dans le message juste avant la réponse, coupe le message après cette phrase et ajoute un tiret. Une réplique de dialogue coupée conserve son guillemet fermant. Si la phrase manque ou apparaît deux fois, le message reste tel quel.

Pour retrouver l'original, ouvre les informations de commande de la réponse et choisis **Restaurer le message original**. Régénérer rétablit d'abord l'original complet, pour que la nouvelle réponse puisse choisir de nouveau. Choisir un swipe existant applique l'interruption de ce swipe, sauf si tu l'as restaurée. Tes modifications manuelles ultérieures sont conservées.

## Guides associés

- [Mode Roleplay : premiers pas](getting-started.md)
- [Rencontres de combat (Roleplay)](combat-encounters.md)
- [Agent Illustrator](../media/illustrator-agent.md)
- [Référence des commandes slash](../chats/slash-commands.md)
- [Choisir les commandes qu'un personnage peut utiliser](../conversation/getting-started.md#choose-which-commands-a-character-can-use) (mode Conversation)
