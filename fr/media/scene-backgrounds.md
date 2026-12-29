# Les arrière-plans de scène et la galerie

Les arrière-plans de scène générés par l'IA sont des images de décor que Marinara Engine crée depuis la **Gallery** (la galerie) pour la scène en cours. Crées-en un quand le chat n'a pas d'image pour un nouveau lieu. La galerie permet aussi de redessiner ou de relire n'importe quelle image du chat. Pour la bibliothèque d'images téléversées que tu choisis à la main, voir [Arrière-plans de chat](../appearance/chat-backgrounds.md). Pour l'agent qui choisit un arrière-plan à chaque tour, voir [Arrière-plans en Roleplay](../roleplay/backgrounds.md).

## Où fonctionnent les arrière-plans de scène

Les arrière-plans de scène fonctionnent dans les modes Roleplay et Game. Ils ne sont pas disponibles en mode Conversation, dont la galerie n'a donc pas de bouton **Background**.

Avant de commencer : il te faut un modèle d'image. Si ce n'est pas encore fait, commence par en configurer un. Voir [Fournisseurs de génération d'images et configuration](image-providers.md).

<a id="generating-and-applying-a-background-from-the-gallery"></a>

## Générer et appliquer un arrière-plan depuis la galerie

La **Gallery** contient les images et vidéos d'un chat. C'est une section de **Chat Settings** (réglages du chat). Sur ordinateur, tu peux en faire une fenêtre séparée (voir [Ouvrir une section dans sa propre fenêtre](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)). Son bouton **Background** (arrière-plan) crée le décor de la scène actuelle.

En Roleplay, le bouton **Arrière-plan** apparaît dès que l'agent **Illustrator** est installé. Tu n'as pas besoin de l'ajouter au chat ni d'activer les agents. Comme **Illustrer**, le bouton **Arrière-plan** exécute Illustrator une seule fois et ne lance pas d'exécutions automatiques.

Pour générer un arrière-plan :

1. Ouvre la section **Gallery** de **Chat Settings**.
2. Clique sur le bouton **Background**.
3. Le libellé du bouton devient **Generating...** pendant la génération de l'image.
4. Un message d'état indique : "Illustrator is generating a background image for this scene."
5. Une fois la génération terminée, la nouvelle image est ajoutée à ta bibliothèque d'arrière-plans et s'applique aussitôt à la scène en cours.

L'arrière-plan est construit à partir de la scène en cours. Dans une partie, cela comprend le genre, le cadre, le lieu, la météo et le moment de la journée. Les arrière-plans générés utilisent la taille de canevas **Backgrounds**, soit 1280 sur 720 pixels par défaut. Tu peux changer cette taille dans **Settings** (Paramètres), puis **Images & Video**, puis **Canvases**.

Si ça n'a pas marché : si Marinara ne trouve aucun modèle d'image à utiliser, l'étape échoue en Roleplay avec ce message :

```
No image model is set for Illustrator or as the Images default in the Connections sidebar.
```

Marinara utilise d'abord l'**Image model** (modèle d'image) propre au chat, puis celui de l'agent **Illustrator**, puis la tâche **Images**. Pour corriger cela, définis la tâche **Images** sur l'onglet **Jobs** (tâches) du panneau **Connections** (Connexions), ou donne à l'agent **Illustrator** son propre modèle d'image. Une partie n'utilise pas la tâche **Images** ici : active **Game Illustrator** et choisis son **Image model** dans les **Chat Settings** de la partie.

<a id="the-gallery-section"></a>

## La section Gallery

La **Gallery** a deux onglets, **Images** et **Videos**. Chaque onglet affiche le nombre d'éléments qu'il contient. L'onglet **Videos** contient les vidéos de scène dans les chats Roleplay et Game, et les messages vidéo dans les chats Conversation.

Cette galerie de chat est différente de la galerie d'une fiche de personnage ou de persona, qui conserve des illustrations durables avec la fiche. Voir [Galeries de personnages et de personas](../characters/galleries.md).

En haut de la section, les boutons d'action ne s'affichent que si la fonctionnalité correspondante s'applique au chat :

- **Illustrate** : lance l'agent Illustrator pour une image de scène ponctuelle. Voir [Agent Illustrator](illustrator-agent.md).
- **Selfie** : génère un selfie du personnage en mode Conversation.
- **Background** : génère et applique un arrière-plan de scène, comme décrit plus haut.
- **Video** : crée une vidéo de scène à partir de la dernière illustration. En mode Conversation, il envoie plutôt un message vidéo d'un personnage ; voir [Messages vidéo](../conversation/selfies.md#video-messages).
- **Create storyboard** : génère les images-clés du dernier tour de Game Mode ou d'un épisode de Roleplay terminé, quand Storyboard est actif.
- **View storyboard** : ouvre le dernier storyboard de Game Mode.

Sous les boutons se trouve un champ de recherche pour les images de chat, de personnage, de persona et de sprite. Clique sur un résultat pour l'ajouter à ton message. L'onglet **Images** contient la zone de dépôt **Upload Images** (téléverser des images). Fais-y glisser des images pour ajouter tes propres illustrations à la galerie de ce chat.

### Actions image par image

Passe le pointeur sur une image de l'onglet **Images**, ou touche-la sur mobile, pour voir ses actions :

- Ouvrir l'image en taille réelle (**Open gallery image**).
- **Épingler au chat** : épingle l'image au chat sous forme d'image flottante. Fais-la glisser pour la déplacer et utilise sa poignée d'angle pour la redimensionner. L'image épinglée garde sa position et sa taille quand tu recharges la page dans ce navigateur. Le bouton de verrou, à côté du bouton de fermeture, empêche de déplacer ou de redimensionner l'image tant que tu ne la déverrouilles pas.
- **Download image** : enregistre l'image sur l'appareil.
- **Animate illustration** : transforme cette image en vidéo de scène.
- **Copy prompt** : copie le prompt enregistré de l'image, c'est-à-dire le texte que Marinara envoie à l'IA. Si aucun prompt n'est enregistré pour l'image, le bouton affiche **No prompt saved** et reste inactif.
- **Delete gallery image** : supprime l'image après confirmation.

<a id="regenerating-an-image"></a>

### Régénérer une image

Tu peux refaire une image générée sans régénérer la réponse à laquelle elle appartient. Cela fonctionne pour les images de la galerie du chat qui ont un prompt enregistré, comme les illustrations, les selfies et les images de storyboard.

1. Ouvre l'image en taille réelle, depuis la galerie ou depuis le message qui la contient.
2. Clique sur **Regenerate image** (régénérer l'image), le bouton en forme de flèche circulaire en haut à droite de l'image.
3. Modifie ce que tu veux dans les champs sous l'image : **Prompt**, **Negative prompt** (prompt négatif), un champ pour chaque personnage sous **Character prompts** (prompts de personnage) si l'image en avait, et le modèle d'image.
4. Clique sur **Generate image** (générer l'image), ou sur **Cancel** pour laisser l'image telle quelle.

La nouvelle image devient la version sélectionnée dans le message. Les résultats précédents restent regroupés dans une seule vignette de la galerie, avec un compteur de versions. Chaque version conserve son prompt, son prompt négatif et les autres détails de génération enregistrés. Les images de référence sont renvoyées à partir des avatars actuels des personnages, suivies des images d'entrées de lorebook avec lesquelles l'image a été dessinée la première fois. Stability AI, Arli AI, SD Web UI et Draw Things ne reçoivent aucune image d'entrée. Certaines images plus anciennes n'ont pas enregistré leur prompt négatif ni leurs prompts de personnage ; l'éditeur l'indique le cas échéant.

### Versions d'image

Ouvre une image regroupée en pile pour choisir une version. Dans une galerie, les flèches gauche/droite, les touches fléchées et les balayages horizontaux permettent de passer d'une vignette à l'autre. Une image ouverte depuis un message du chat reste dans sa propre pile. Les commandes haut/bas, les touches fléchées et les balayages verticaux sur l'image permettent de passer d'une version à l'autre dans la pile actuelle. Dézoome avant de naviguer. Faire défiler le prompt ne change pas de version.

Clique sur l'image, l'en-tête du prompt ou le bouton de repli pour utiliser les touches Haut/Bas pour les versions. Clique sur le texte du prompt ou sur un bouton de copie pour utiliser ces touches pour le défilement à la place. Les commandes de version restent aussi visibles pendant la régénération ou l'édition. Applique ou efface un masque peint avant de changer de version ; les commandes sont désactivées pendant la génération.

La version que tu choisis est enregistrée et affichée dans le chat, même après un rechargement. Régénérer ou modifier une ancienne version ajoute un nouveau résultat à la même pile et conserve aussi les versions suivantes. Une branche du chat a sa propre sélection.

Quand **Save generated images to character galleries** (enregistrer les images générées dans les galeries des personnages) est activé, les régénérations et les modifications gardent les galeries de personnage et de persona où l'image d'origine était enregistrée. Ces galeries regroupent elles aussi les versions. Chaque galerie enregistre sa propre version sélectionnée : parcourir une galerie ne change donc pas l'image sélectionnée dans le chat. Les entrées de galerie partagent les fichiers d'images enregistrés et ne créent pas de copies supplémentaires. Ouvrir une galerie restaure aussi les versions manquantes des anciennes piles du chat quand leur entrée de galerie d'origine renvoie toujours au chat source. Les versions supprimées d'une galerie déjà regroupée restent supprimées.

Dans la galerie du chat, utilise **Supprimer l'image de la galerie** sur la vignette, ou le bouton de suppression dans la visionneuse, pour choisir ce que tu veux retirer :

- **Supprimer cette version** supprime la version affichée. Si elle était sélectionnée, la version restante la plus récente s'affiche.
- **Supprimer les autres versions** conserve la version affichée et supprime les autres.
- **Supprimer toute la pile** supprime toutes les versions et leurs pièces jointes d'image du chat.

Ces choix suppriment définitivement les versions enregistrées. **Annuler** les conserve toutes.

## Relire un prompt avant l'envoi

Tu peux vérifier et modifier le prompt avant que Marinara n'envoie une demande d'arrière-plan à ton service d'images.

1. Ouvre **Settings**, puis **Images & Video**, puis **Overall Generations**.
2. Active l'option **Review image and video prompts**.

Avec ce réglage activé, une fenêtre **Review Image Prompt** s'ouvre avant chaque envoi. Son texte d'aide indique : "Edit the prompt below before Marinara sends the image request to your provider."

Dans cette fenêtre, tu peux :

- Modifier le texte du prompt et le prompt négatif.
- Voir le type et la taille de l'image, ainsi qu'un compteur de caractères en direct.
- Cliquer sur **Cancel** pour tout arrêter, ou sur **Generate** pour envoyer.

Si l'un des champs de prompt est vide, le bouton **Generate** est désactivé et cette note apparaît : "Every image request needs a prompt." Le texte que tu saisis part exactement tel quel.

## Gérer les arrière-plans enregistrés

Chaque arrière-plan de scène que tu génères est enregistré dans ta bibliothèque d'arrière-plans. Tu peux aussi y ajouter tes propres images. Les arrière-plans téléversés acceptent les fichiers JPG, PNG, GIF, WebP et AVIF, jusqu'à 20 Mo chacun.

Les arrière-plans que tu as ajoutés se renomment, se taguent et se suppriment. Les tags s'écrivent en minuscules et acceptent lettres, chiffres, espaces, traits d'union et tirets bas, dans la limite de 40 caractères chacun. Les arrière-plans fournis avec les ressources de jeu apparaissent aux côtés des tiens, mais tu ne peux ni les renommer, ni les taguer, ni les supprimer.

Cette bibliothèque se gère depuis les réglages d'apparence, où tu définis aussi un arrière-plan par chat ou par défaut. Pour la bibliothèque complète, le sélecteur et le réglage **Background Blur**, voir [Arrière-plans de chat](../appearance/chat-backgrounds.md).

## Guides associés

- [Arrière-plans de chat](../appearance/chat-backgrounds.md) : la bibliothèque d'images téléversées dans laquelle tu choisis à la main.
- [Arrière-plans en Roleplay](../roleplay/backgrounds.md) : l'agent qui choisit tout seul un arrière-plan à chaque tour.
- [Agent Illustrator](illustrator-agent.md) : les illustrations de scène pour les modes Roleplay et Game.
- [Fournisseurs de génération d'images et configuration](image-providers.md) : configurer un modèle d'image.
- [Génération de vidéos de scène](scene-video.md) : transformer une image de la galerie en vidéo.
