# Scènes : créer une branche d'un roleplay

Une scène est un roleplay court qui part d'un autre chat, généralement un chat Conversation. Utilise-en une pour un flash-back, un rendez-vous ou un combat, sans perdre le fil principal.

Chaque scène est un chat Roleplay à part entière, avec son propre arrière-plan, ses propres personnages et son propre message d'accueil. Tant qu'elle est ouverte, le chat Conversation d'origine affiche une carte qui indique **A scene is in progress**, avec un bouton **Go to scene** (aller à la scène).

Pendant qu'une scène se déroule, ses personnages ne répondent pas dans le chat Conversation, et un avis indique qu'ils sont dans une scène active. Pour qu'ils te répondent quand même à cet endroit, active **Autoriser les réponses ici** sur la carte. Ce réglage est désactivé par défaut. Une fois activé, les personnages de la scène répondent quand tu leur écris, mais n'envoient toujours pas de messages d'eux-mêmes.

## Lancer une scène

Avant de commencer : ouvre un chat Conversation qui contient déjà quelques messages. Voir [Mode Conversation : premiers pas](../conversation/getting-started.md).

1. Dans la zone de saisie, tape `/scene` et une courte description. `/rp` fait la même chose. Par exemple : `/scene we sneak into the old library at midnight`
2. Appuie sur <kbd>Enter</kbd>. **Configuration du prompt de scène** s'ouvre.
3. Si tu vois **Scene persona** (persona de la scène), choisis le persona qui te représente. **Use the conversation persona** (utiliser le persona de la Conversation) garde le persona de la Conversation.
4. Si tu vois **Scene characters** (personnages de la scène), laisse **Let the scene planner choose characters** (laisser le planificateur de scène choisir les personnages) activé pour que Marinara choisisse. Ou désactive-le et choisis au moins un personnage.
5. Choisis un **Prompt preset** (preset de prompt). Laisse-le sur **None** (aucun) pour utiliser le preset de ton [profil de réglages](../chats/settings-profiles.md#choosing-the-default-profile) Roleplay par défaut. Marinara mémorise ton choix pour la scène suivante.
6. Sous **POV** (point de vue), choisis **First person**, **Second person** ou **Third person**.
7. Sous **Tense** (temps), choisis **Past**, **Present** ou **Future**.
8. Facultatif : tape des notes dans **Extra instructions** (instructions supplémentaires) pour orienter la scène.
9. Clique sur **Planifier la scène**.

La scène s'ouvre comme un nouveau chat Roleplay dans ta liste de chats, avec un message d'accueil qui plante la situation. Clique sur **Cancel** (annuler) dans la fenêtre de configuration pour arrêter sans créer de scène.

`/scene` seul fonctionne aussi quand la conversation a assez d'historique. Si la conversation n'a encore aucun message, Marinara te demande d'abord d'ajouter une description ou de discuter un peu.

Un personnage peut aussi demander à lancer une scène. Une invitation **Set up scene** (configurer la scène) apparaît à côté de sa réponse. Clique dessus pour ouvrir **Configuration du prompt de scène**, puis continue à partir de l'étape 3. **Cancel** ferme la configuration, et l'invitation reste disponible, même après un rechargement.

Comment la scène s'ouvre :

- Elle part de ton profil de réglages Roleplay par défaut, comme tout nouveau chat Roleplay. Un [profil de réglages](../chats/settings-profiles.md) est un ensemble enregistré de réglages de chat.
- Marinara publie d'abord jusqu'à deux messages du narrateur : une courte note sur la façon de jouer la scène, puis la description de la scène. Si le plan de la scène n'a pas de note ou pas de description, le message correspondant est omis.
- Avec un seul personnage, l'ouverture est écrite dans la voix de ce personnage, avec les paroles entre guillemets doubles, sauf si tes instructions d'écriture demandent un autre style.
- Dans une scène de groupe, l'ouverture suit le mode de groupe du profil. **Merged (narrator)** (fusionné, avec narrateur) est le mode par défaut : une seule réponse fait parler tous les personnages. En mode **Individual** (individuel), le personnage qui ouvre la scène l'écrit. Voir [Chats de groupe](../chats/group-chats.md#choose-who-speaks).

## Utiliser la barre de scène

Dans une scène, les boutons d'une barre au-dessus de la zone de saisie permettent de choisir ce qu'il advient de la scène. Les boutons affichés dépendent du fait que la scène a été lancée depuis un chat Conversation ou non.

| Bouton | Ce qu'il fait |
| --- | --- |
| **Retour à la conversation** | Revient au chat Conversation qui a lancé la scène. La scène reste ouverte. Affiché uniquement si la scène a été lancée depuis un chat Conversation. |
| **End scene** (terminer la scène) | Enregistre un résumé et termine la scène. Ouvre d'abord la fenêtre **End scene**. |
| **Discard** (abandonner) | Supprime la scène sans rien enregistrer. Clique sur **Discard scene** (abandonner la scène) pour confirmer. |
| **Convert** (convertir) | Transforme la scène en Roleplay indépendant. Voir plus bas. |

Pour terminer la scène, clique sur **End scene** dans la fenêtre **End scene**. Le bouton affiche **Saving...** pendant que Marinara écrit un court résumé dans la conversation sous forme de souvenir, puis t'y ramène. **Cancel** laisse la scène ouverte. **Discard** ne garde rien. Terminer et abandonner retirent tous deux la scène de ta conversation.

## Modifier la façon dont le résumé de scène est écrit

Le résumé suit le **Scene summary prompt** (prompt de résumé de scène) : les instructions envoyées au modèle après les messages de la scène. Par défaut, il demande un résumé vivant mais concis d'au plus 200 mots. Ces réglages s'appliquent à toutes les scènes et sont distincts des prompts **Chat summary** (résumé du chat) de Roleplay. Voir [Mémoire et résumés de chat](../agents/memory.md#chat-summary-roleplay).

1. Dans la barre de scène, clique sur **End scene**.
2. Clique sur **Save as template** (enregistrer comme modèle), tape un nom, puis clique sur **Save as template** dans la boîte de dialogue qui s'ouvre. La valeur par défaut intégrée ne peut pas être modifiée : tu modifies donc ta propre copie.
3. Modifie le texte sous **Scene summary prompt**. Les modifications sont enregistrées quand tu cliques en dehors du champ.
4. Tape un nombre dans **Maximum words** (nombre maximal de mots). `{{maxWords}}` dans les instructions est remplacé par ce nombre.
5. Clique sur **End scene** pour écrire le résumé tout de suite, ou sur **Cancel**. Tes réglages restent enregistrés dans les deux cas.

Pour changer de prompt, choisis un modèle enregistré ou **Built-in default** (valeur par défaut intégrée) dans la liste à côté de **Scene summary prompt**. **Delete template** (supprimer le modèle) retire le modèle sélectionné. **Restore defaults** (rétablir les valeurs par défaut) revient à la valeur par défaut intégrée et à 200 mots, et garde tes modèles.

## Cloner une scène à partir d'un message

Pour copier une scène jusqu'à un message et la poursuivre séparément, pendant que l'original reste ouvert :

1. Survole le message à partir duquel tu veux créer une branche.
2. Clique sur son action **Clone from here** (cloner à partir d'ici).

Marinara crée un nouveau Roleplay indépendant avec les messages jusqu'à celui-ci inclus, affiche une confirmation et l'ouvre.

## Convertir une scène en Roleplay

Utilise **Convert** quand une scène est devenue une histoire que tu veux garder comme un Roleplay normal.

1. Clique sur **Convert** dans la barre de scène.
2. Lis **Convert this scene into a standalone roleplay?** Cela crée un nouveau chat Roleplay à partir de la scène et détache la scène d'origine de sa conversation. Aucun résumé de scène ni souvenir de personnage n'est écrit en retour.
3. Clique sur **Convert**, ou sur **Cancel** pour ne rien changer.

Le clonage garde la scène d'origine ouverte. La conversion, non.

## La classification du contenu d'une scène

Quand Marinara prépare une scène, il lui attribue la classification **SFW** ou **NSFW** selon son sujet, et les règles de contenu de la scène suivent cette classification. Une scène lancée depuis un chat Game mode suit plutôt les réglages de cette partie : sa classification du contenu, ses règles de classification, son niveau de violence, son style d'histoire et ses limites de contenu. Voir [Style de l'histoire, violence et limites de contenu](../game/story-settings.md#story-style-violence-and-content-boundaries).

## Scènes et chats connectés

Une scène est autonome. Elle ne reprend pas le contexte d'une Conversation connectée, même quand le chat parent le fait, et elle ignore les courtes consignes d'orientation qu'une conversation connectée peut envoyer à un Roleplay lié. Pour un lien permanent, dans les deux sens, entre une conversation et un roleplay, utilise un chat connecté. Voir [Connecter une Conversation à un Roleplay ou à une partie](../chats/connected-chats.md).

## Guides associés

- [Mode Roleplay : premiers pas](getting-started.md)
- [Branches de chat](../chats/branches.md)
- [Connecter une Conversation à un Roleplay ou à une partie](../chats/connected-chats.md)
