# Envoyer des messages et le streaming

Saisis un message, envoie-le et regarde la réponse apparaître. Joins des fichiers, arrête une réponse, relance-la ou lis une erreur quand elle apparaît.

## Envoyer un message

Avant de commencer : ton chat a besoin d'un modèle. Voir [Se connecter à un fournisseur d'IA](../connections/connecting-to-a-provider.md).

1. Saisis ton texte dans la barre de saisie, en bas du chat.
2. Clique sur **Send** (envoyer), ou appuie sur <kbd>Enter</kbd> si **Send on Enter** (envoyer avec Enter) est activé pour ce mode de chat.

Ton message apparaît, puis la réponse arrive en streaming. Un chat ne peut générer qu'une réponse à la fois. Pendant le streaming d'une réponse, **Send** se change en bouton d'arrêt.

Si ça n'a pas marché : si aucun modèle n'est défini pour le chat, la réponse échoue aussitôt avec un message qui indique qu'aucune connexion n'est configurée. Choisis-en un dans [Chat Settings](chat-settings.md).

### Send on Enter

Ce réglage se trouve dans **Settings → General → Input & Editing** (Paramètres → Général → Saisie et édition). Il y a un interrupteur par mode de chat. Il est enregistré sur l'appareil où tu le règles. Tu peux donc avoir un réglage différent sur ton téléphone et sur ton ordinateur.

| Mode de chat | Par défaut | Quand il est désactivé |
| --- | --- | --- |
| Roleplay | Désactivé | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> sur Mac) envoie le message. |
| Conversations | Activé | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> sur Mac) envoie le message. |
| Game | Activé | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> sur Mac) envoie le message. |

Roleplay est désactivé par défaut, car les messages de roleplay sont souvent longs et ont besoin de sauts de ligne. Professor Mari a son propre interrupteur, **Enter sends to Professor Mari** (Enter envoie à Professor Mari), dans **Settings → General → Search and Professor Mari settings** (Paramètres → Général → réglages de Search et de Professor Mari).

## Joindre des images et des fichiers

1. Appuie sur le bouton plus dans la barre de saisie. Son menu s'ouvre au-dessus du bouton sur ordinateur et dans un volet qui monte du bas de l'écran sur téléphone.
2. Choisis **Attach files or photos** (joindre des fichiers ou des photos), puis sélectionne un fichier. Il s'affiche sous forme de petite pastille au-dessus de la saisie.
3. Envoie comme d'habitude.

Tu peux aussi coller une image ou un fichier dans la zone de message, ou le déposer dessus, sans ouvrir le menu.

Marinara accepte les images, les fichiers PDF et les fichiers texte brut (`.txt`, `.md`, `.markdown`, `.json`, `.jsonl`, `.csv`, `.log`, `.xml`, `.yaml`, `.yml`). Chaque fichier doit peser 20 Mo au maximum. Marinara refuse un fichier plus lourd ou d'un type non pris en charge et affiche un message.

Pour créer une image à envoyer, voir [Générer une image](#generate-a-picture).

Un modèle ne peut voir une image que s'il prend en charge la vision. Pour un modèle qui ne traite que du texte, active **Image captioning** (description des images) dans **Chat Settings → Advanced Parameters** (réglages du chat → paramètres avancés). Ce réglage est désactivé par défaut. Marinara décrit alors chaque image en texte, avec un modèle de ton choix, et envoie cette description à la place de l'image.

<a id="generate-a-picture"></a>

## Générer une image

Dans la section **Joindre** du menu plus, **Generate a picture** (générer une image) crée une image avec ta connexion d'images et la joint à ton prochain message. Tape aussi `/photo` pour ouvrir le formulaire. Le texte après la commande sert de description.

1. Sous **What it shows** (ce que montre l'image), décris l'image. Marinara envoie ta description telle quelle au modèle d'images, avec le profil de style et le style artistique du chat.
2. Facultatif : sous **Qui figure dans l'image**, coche les personnages à représenter et **Me** (moi) pour ton persona. Leur apparence est ajoutée à la description.
3. Facultatif : active **Write the prompt for me** (écrire le prompt à ma place). Le modèle de prompt du chat transforme ta description et l'apparence des personnes choisies en prompt d'image, au lieu d'envoyer ton texte tel quel. Il ne lit que ces éléments, sans le chat. Le réglage est mémorisé pour tous les chats. Si le chat n'a pas de modèle de prompt ou si ce modèle échoue, le formulaire en indique la raison et aucune image n'est créée.
4. Choisis une **Forme** : **Carrée**, **Wide** (large) ou **Tall** (vertical). Ces formats utilisent les dimensions **Portraits**, **Arrière-plans** et **Illustrations** définies dans **Settings → Images & Video → Canvases**, adaptées à la forme choisie.
5. Choisis **Generate** (générer). Une image peut prendre une minute. Si **Vérifier les prompts d'image et de vidéo** est activé dans **Paramètres → Images et vidéo → Générations en général**, tu vois d'abord le prompt et tu peux le modifier.
6. Dans **How it's sent** (mode d'envoi), choisis comment le modèle reçoit l'image. Avec **Sent in the chat** (envoyée dans le chat), il comprend que tu l'as envoyée. Avec **Reference for the narrator** (référence pour le narrateur), il comprend que tu lui fournis une image de référence hors de l'histoire. À chaque ouverture du formulaire, Conversation choisit **Sent in the chat** et Roleplay **Reference for the narrator**. Le modèle lit ta description pour savoir ce que l'image montre.
7. Choisis **Joindre**. L'image s'affiche sous forme de pastille au-dessus de la saisie, comme un fichier joint, et part avec ton prochain message.

Avant de joindre l'image, **Modifier** l'ouvre dans la visionneuse complète. Tu peux y relancer la génération avec un prompt modifié ou, si ta connexion le permet, retoucher l'image en peignant sur une zone. **Joindre** utilise l'image affichée quand tu fermes la visionneuse. **Modifier la description** te ramène à la première étape.

Les images que tu ne joins pas sont supprimées à la fermeture du formulaire, même si tu changes de chat ou recharges la page. Les essais ne remplissent donc pas la galerie du chat. L'image jointe y reste.

Avec un modèle d'images NovelAI, le prompt d'image comprend une description de personnage pour chaque personne choisie qui a des tags d'image. Quand **Write the prompt for me** est activé, le modèle de prompt rédige aussi ces descriptions. La vérification du prompt affiche ces descriptions, et Marinara les envoie avec le prompt que tu confirmes.

L'envoi des avatars comme images de référence au modèle d'images suit le réglage du chat : celui des selfies en Conversation, celui d'Illustrator en Roleplay et le réglage propre à Game. Une [fiche de personnage](../characters/sprites.md#character-sheet) avec **Use as reference for illustrations** (utiliser comme référence pour les illustrations) activé est envoyée même quand ce réglage est désactivé. Une ligne sous l'image indique quand des avatars ou des fiches ont été envoyés comme références.

Une image jointe reste liée à la galerie. Clique dessus dans le message envoyé pour ouvrir la visionneuse, qui affiche le prompt et propose **Regenerate** (régénérer). Une nouvelle version remplace l'image dans le message. Si tu la supprimes de la galerie, elle disparaît aussi du message.

Conversation utilise la connexion d'images du chat, comme pour les selfies. Roleplay utilise celle de l'agent Illustrator. Si aucune de ces connexions n'est définie pour le mode, Marinara utilise la connexion d'images par défaut.

<a id="the-plus-menu"></a>

## Le menu plus

En plus de **Attach files or photos** et de **Generate a picture**, le menu plus propose les [commandes slash](slash-commands.md) les plus utilisées sous forme d'options. Tu n'as pas à les mémoriser.

| Section | Conversation | Roleplay |
| --- | --- | --- |
| **Attach** | **Attach files or photos**, **Generate a picture** | **Attach files or photos**, **Generate a picture** |
| **Fun** | **Selfie**, **Video message**, **Games**, **Roll dice** | **Illustrate**, **Video clip**, **Roll dice**, **Random event**, **HTML panel** |
| **Reference** | **Link with @** | aucune option |
| **Chat** | **Status**, **Remind me**, **New scene**, **Messages**, **Peek prompt**, **Help** | **Guide the reply**, **Impersonate**, **Speak as**, **Text a character**, **New scene**, **Messages**, **Peek prompt**, **Help** |

- **Jeux**, **Random event**, **Voir le prompt** et **Aide** s'exécutent aussitôt, comme si tu avais tapé `/games`, `/random`, `/prompt` ou `/help`. Ce que tu avais saisi reste dans la zone de message. **Voir le prompt** ouvre l'[aperçu du prompt](peek-prompt.md).
- Les autres commandes ouvrent un formulaire, dans une fenêtre sur ordinateur ou un volet qui monte du bas de l'écran sur téléphone. Le formulaire demande les détails et indique sous **Same as typing** (équivaut à taper) la commande à exécuter. Son bouton principal exécute la commande comme si tu l'avais tapée. Ce que tu avais saisi reste dans la zone de message.
  - **Message vidéo** te demande qui doit apparaître. Dans **Selfie**, tu peux sélectionner autant de personnages du chat que tu veux, et **Me** pour ton persona. La première personne choisie envoie le selfie, et les autres y figurent. Le formulaire te demande aussi ce que l'image doit montrer.
  - **Guide the reply** te demande qui doit répondre, avec l'option **Tout le monde**, et quelle direction donner à l'histoire.
  - **Status** te demande le statut, et le personnage à choisir si le chat en compte plusieurs.
  - **Roll dice** part de `1d20` et propose des boutons de d4 à d100. Tu peux taper n'importe quelle combinaison de dés, comme `2d6+3`.
  - **Remind me** demande combien de temps attendre, en heures et minutes ou avec un bouton comme **15 min**, et sur quoi porte le rappel.
  - **Incarner** en Roleplay ouvre un sous-menu. Voir [Sous-menus](#submenus-and-more). **Write it as a draft** (écrire un brouillon) place la réponse dans la zone de message pour te laisser la modifier. **Publier** l'écrit et l'envoie aussitôt. Les deux acceptent une consigne facultative. **Impersonate prompt** (prompt d'Impersonate) montre la consigne qu'Impersonate utilise dans ce chat. Tu peux la modifier ou la rétablir avec **Réinitialiser par défaut**. Voir [Génération guidée et Impersonate](guided-and-impersonate.md).
  - **Speak as** (parler en tant que) en Roleplay demande qui parle et quel message envoyer. Les fichiers joints dans la zone de saisie partent avec le message de ce personnage, comme avec `/as`. Laisse le message vide, sans rien joindre, pour que le personnage écrive sa propre réponse.
  - **Text a character** (écrire à un personnage) en Roleplay demande à qui tu écris, le message et, avec une Conversation liée, s'il va dans le chat lié ou dans un chat privé. Voir [Écrire à un personnage depuis l'histoire](connected-chats.md#text-a-character-from-the-story).
  - **New scene** (nouvelle scène) demande ce qui se passe. Si tu ne précises rien, la scène poursuit la conversation. Comme `/scene`, cette commande crée une branche de Roleplay à partir du chat.
  - **HTML panel** (panneau HTML) en Roleplay demande ce que le panneau doit montrer. Quatre modèles sont proposés pour commencer : **Carte**, **Lettre**, **Notice board** (tableau d'affichage) et **Fiche de personnage**. Le panneau est affiché comme une image fixe sans scripts : il n'est donc pas interactif.
  - **Messages** est un sous-menu avec **Hide messages** (masquer des messages), **Unhide messages** (réafficher des messages) et **Go to message** (aller au message). Les deux premiers demandent un numéro de message ou une plage du premier au dernier. Les numéros commencent au premier message du chat. En Roleplay, les deux peuvent s'appliquer à un seul personnage. **Go to message** demande un numéro et fait défiler le chat jusqu'à ce message.
  - **Illustrer** peut s'appuyer sur une plage de messages, par exemple de 4 à 9. Précise ce qu'il faut montrer et sélectionne autant de personnes que tu veux parmi les personnages du chat et **Me**. Pour que la scène décide qui apparaît, ne choisis personne. Laisse la plage vide pour utiliser les derniers messages.
  - Si un élément manque, par exemple le texte d'un rappel, le formulaire l'indique à côté du champ concerné et n'exécute pas la commande.
  - Quand tu fermes un formulaire, tes saisies restent mémorisées pour ce chat jusqu'à ce que tu exécutes la commande.
  - Tant qu'une réponse est en cours de génération, tu ne peux pas utiliser le bouton du formulaire.
  - Si deux personnages ont le même nom, tu ne peux choisir ni l'un ni l'autre, car la commande ne peut pas les distinguer. Il en va de même quand un nom désigne quelqu'un d'autre pour la commande, par exemple Me dans **Selfie**. **Illustrer** écrit les personnes sous forme de liste. Tu ne peux donc pas y choisir un nom qui contient une virgule ou un guillemet, ni **Me** si un personnage porte le nom de ton persona. Dans **Selfie**, un personnage dont le nom contient une virgule ou un guillemet peut envoyer le selfie. Il ne peut pas figurer dans la liste des autres personnes. Le formulaire l'indique et te demande de le choisir en premier. **Illustrer** refuse aussi les noms de plus de 100 caractères.
- **Link with @** tape `@` et ouvre la liste des personnages du chat, comme quand tu tapes `@` toi-même.

<a id="submenus-and-more"></a>

### Sous-menus et More

Une ligne avec une flèche, comme **Incarner** ou **Messages**, affiche ses options dans le même menu. Celui-ci reste ouvert et une ligne de retour en haut nomme le sous-menu actuel. Appuie sur <kbd>Right arrow</kbd> pour ouvrir un sous-menu, puis sur <kbd>Left arrow</kbd> ou <kbd>Escape</kbd> pour revenir. Depuis le premier niveau, <kbd>Escape</kbd> ferme le menu.

La dernière ligne, **Plus**, ouvre la liste de toutes les commandes du menu. Chaque ligne a une épingle. Au départ, toutes les lignes sont épinglées au premier niveau. Clique sur l'épingle d'une ligne (**Move … to More**) pour la retirer du premier niveau. Elle reste dans **Plus**. **Keep … in the menu** permet de l'épingler de nouveau. Pour réorganiser les lignes épinglées, fais glisser une ligne par sa poignée ou place le focus sur la poignée et appuie sur <kbd>Alt</kbd> + <kbd>Up</kbd> ou <kbd>Down</kbd>.

Roleplay et Conversation gardent chacun leurs propres épingles. Elles sont enregistrées avec tes réglages, donc tu retrouves le même menu sur tous tes appareils.

Une option ne s'affiche que si le chat peut utiliser sa commande. **Generate a picture**, **Selfie**, **Video message**, **Illustrate** et **Video clip** ont besoin de l'agent Illustrator.

Utilise les touches fléchées pour parcourir le menu et <kbd>Enter</kbd> pour choisir. <kbd>Escape</kbd> ferme le menu. Sur téléphone, tire le volet vers le bas ou appuie en dehors pour le fermer.

## Afficher une image de galerie dans un message

Les pièces jointes sont là pour que le modèle les voie. Un lien de galerie, lui, t'affiche une image à l'intérieur du texte du message. Les messages acceptent la syntaxe d'image Markdown, et Marinara résout les liens `card://` vers les fichiers de galerie :

```text
![a caption](card://characters/<character-id>/gallery/<filename>.png)
```

En Conversation et en Roleplay, la **Gallery** (galerie) du chat peut insérer un lien pour toi : tape dans son champ de recherche et clique sur une image dans les résultats. Tu peux aussi en coller un dans les messages, les salutations et les dialogues d'exemple.

Pour la galerie propre à un personnage, utilise la forme portable `card://self/gallery/<filename>`. Elle continue de fonctionner après l'export et l'import du personnage. Le bouton **Copy image reference** (copier la référence de l'image) de la galerie la produit. Voir [Galeries de personnages](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings).

## Le streaming de la réponse

Le streaming affiche la réponse mot après mot, au lieu de tout d'un coup. Ces réglages se trouvent dans **Settings → General → Responses** (Paramètres → Général → Réponses).

| Réglage | Par défaut | Ce qu'il fait |
| --- | --- | --- |
| **Stream responses** (activer le streaming) | Activé | Affiche la réponse pendant son écriture. Quand il est désactivé, la réponse entière apparaît une fois que le modèle a fini. |
| **Streaming speed** (vitesse du streaming) | 50 | Curseur de 1 à 100. Plus la valeur est basse, plus l'effet machine à écrire est lent. Cela ne change pas la vitesse d'écriture du modèle. |
| **Trim incomplete sentences from the response** (retirer les phrases incomplètes de la réponse) | Désactivé | Supprime une dernière phrase inachevée avant l'enregistrement de la réponse. Les réponses complètes et les fins en style commande restent telles quelles. |

## Indicateurs de saisie et de progression

Avant l'arrivée du premier mot, tu vois le nom du personnage avec trois points animés. Dans un chat de groupe, le nom de chaque personnage qui répond s'affiche. Pendant que le serveur prépare le prompt, une ligne de progression fait défiler ces libellés. Certaines étapes ne s'exécutent que si le chat utilise la fonctionnalité concernée : tu ne les verras donc pas forcément toutes.

- **Preparing context...**
- **Building prompt...**
- **Scanning lorebooks...**
- **Recalling memories...**
- **Running agents...**
- **Retrieving knowledge...**
- **Generating...**

Si le statut d'un personnage indique qu'il est occupé ou absent, un indicateur d'attente remplace les points. La réponse démarre quand le personnage est disponible.

Un service peut refuser une requête parce que tu en as envoyé trop en peu de temps. Marinara attend alors et réessaie, jusqu'à 6 fois. Pendant l'attente, une ligne à côté des points décompte les secondes et indique le prochain essai, par exemple **Rate limited. Retrying in 12s (3/6)…**. Si ton compte a une limite de **Requests per minute** (requêtes par minute), la ligne peut aussi afficher **Pacing requests. Continuing in 4s…**. Tu peux arrêter la réponse pendant l'attente.

## Voir la réflexion du modèle

Certains modèles renvoient une trace de raisonnement cachée, appelée "thinking". Quand une réponse en comporte une, une icône de cerveau, **View model thoughts** (voir les pensées du modèle), apparaît sur le message. Clique dessus pour lire le raisonnement.

Pour que cela fonctionne, le modèle doit renvoyer son raisonnement. Certains modèles l'encadrent de balises en texte brut. Pour ceux-là, définis **Thinking Tags** (balises de réflexion) dans les paramètres de génération, pour que Marinara puisse séparer le raisonnement de la réponse. Voir [Paramètres de génération](../prompts/generation-parameters.md).

## Arrêter une réponse

Clique sur le bouton d'arrêt, c'est-à-dire le bouton **Envoyer** pendant le streaming d'une réponse. Le texte déjà arrivé est en général conservé. Un arrêt volontaire n'affiche jamais d'erreur.

<a id="retry-without-retyping"></a>

## Relancer sans tout retaper

Si le dernier message est le tien et que l'IA n'a jamais répondu, laisse la zone de saisie vide et clique sur **Send** (ou appuie sur <kbd>Enter</kbd>). Marinara lance une nouvelle réponse sans ajouter de message en double. En mode Conversation, le bouton affiche une flèche circulaire dans cet état. Si la zone contient un brouillon, **Send** envoie plutôt ce brouillon.

En Roleplay, un **Send** à vide lance aussi une réponse toute neuve après que l'IA a déjà répondu. Il ne rallonge pas la réponse précédente. Pour prolonger la réponse précédente, utilise `/continue`. Voir [Actions sur un message](messages.md).

## Quand une erreur de génération apparaît

Une réponse qui échoue affiche une notification toast (un court message contextuel) en haut de l'écran pendant une quinzaine de secondes. Tu peux copier son texte. Marinara reformule certaines erreurs en prochaine étape à suivre :

| Cause | Ce que t'indique la notification |
| --- | --- |
| Le modèle refuse un paramètre qu'il ne prend pas en charge | Ouvre **Chat Settings → Advanced Parameters** et désactive **Send** pour ce paramètre. |
| Le modèle exige un paramètre qui est désactivé | Réactive **Send** au même endroit. |
| La réponse est revenue vide | Renvoie ton message. |
| Une réponse est déjà en cours de génération | Attends, ou arrête-la avec le bouton d'arrêt. |
| Aucune connexion n'est configurée | Configure une connexion pour le chat. |

Si une erreur revient sans cesse, voir [Dépannage](../TROUBLESHOOTING.md).

## Connexions lentes et onglets sur mobile

Une longue réponse peut prendre du temps. Tu peux l'arrêter à tout moment. Sur un téléphone, le navigateur peut mettre en pause l'onglet d'un chat quand tu passes à autre chose. Si une réponse était en streaming, Marinara affiche **Finishing in background...**, puis vérifie si la réponse s'est terminée sur le serveur. Si elle n'est pas apparue, actualise le chat un peu plus tard. Si la réponse a échoué pendant ton absence, l'erreur t'indique pourquoi.

## Guides associés

- [Actions sur les messages : modifier, supprimer, swipe et régénérer](messages.md) : ce que tu peux faire avec un message une fois envoyé.
- [Référence des commandes slash](slash-commands.md) : toutes les commandes du menu plus, et d'autres encore.
- [Galeries de personnages et de personas](../characters/galleries.md) : les images que tu peux afficher dans les messages.
- [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md) : des solutions aux erreurs qui reviennent.
