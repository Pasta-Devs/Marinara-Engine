# Chats de groupe et conversations de groupe

Un chat de groupe, c'est n'importe quel chat Conversation ou Roleplay avec deux personnages ou plus. Game mode utilise plutôt son propre système d'équipe.

Il n'y a pas de bouton "chat de groupe" à part. Un chat devient un chat de groupe quand tu ajoutes un deuxième personnage. Un chat de groupe n'est ni un **Folder** (dossier : une liste enregistrée de personnages que tu peux réutiliser) ni une **Chat branch** (branche de chat : une version alternative d'un même chat).

## Créer un chat de groupe

1. Dans le panneau **Chats**, ouvre l'onglet du mode voulu et clique sur **Ajouter** (le bouton **+**).
2. Un assistant de configuration s'ouvre. À l'étape **Persona & characters**, clique sur le champ des personnages. Une fenêtre de sélection s'ouvre avec une recherche et tes dossiers.
3. Clique sur au moins deux personnages pour les ajouter.
4. Termine l'assistant pour ouvrir le chat.

En Conversation, le libellé au-dessus du champ affiche **À qui veux-tu écrire ?**, puis **Chat de groupe · N membres** dès que tu choisis un deuxième personnage. Si tu ne renommes pas le chat, Marinara le nomme d'après les personnages, par exemple "Alice, Bob, Carol".

Le nombre de personnages n'a pas de limite fixe. Plus il y a de personnages, plus le prompt – le texte que Marinara envoie à l'IA – est long et plus chaque réponse coûte cher : n'ajoute donc que les personnages dont la scène a besoin.

Pour ajouter tout un dossier d'un coup, clique sur **Tout ajouter** sur la ligne du dossier dans le sélecteur. Les personnages déjà présents dans le chat sont ignorés. Voir [Organiser ta bibliothèque de personnages](../characters/library-organization.md). La ligne **Random** (aléatoire), signalée par l'étiquette **Dice pick**, ajoute au hasard un personnage qui n'est pas encore dans le chat.

## Gérer les membres

Ouvre **Chat settings** (réglages du chat) et repère la section **Characters**. Elle n'existe pas en Game mode. Chaque ligne de membre comporte un avatar, un nom, une poignée de déplacement, une icône d'œil et une icône de corbeille.

| Pour faire ceci | Fais cela |
| --- | --- |
| Ajouter un personnage | Clique sur **Add character** (ajouter un personnage) et lance une recherche. |
| Ajouter un dossier | Clique sur **Add character**, puis sur **Add all** (tout ajouter) sur la ligne du dossier. |
| En modifier plusieurs d'un coup | Clique sur **Add character**. Les membres déjà présents dans le chat sont cochés. Clique sur un nom pour l'ajouter ou le retirer. |
| Ouvrir la fiche complète d'un membre | Clique sur le nom du membre (**Open character card**, ouvrir la fiche de personnage). Le panneau **Chat settings** se ferme et la fiche s'ouvre. |
| Retirer un personnage | Clique sur l'icône de corbeille (**Remove from chat**, retirer du chat). |
| Réordonner | Fais glisser la poignée (**Drag to reorder**, glisser pour réordonner). Avec l'ordre **Sequential** (séquentiel), les personnages répondent dans cet ordre. |
| Mettre en pause un moment | Clique sur l'œil (**Disable in chat**, désactiver dans le chat). Clique à nouveau pour le réactiver (**Enable in chat**, activer dans le chat). |

Un personnage désactivé reste dans la liste, mais il est écarté de toutes les réponses. Sa fiche de personnage n'est pas envoyée au modèle et il ne peut pas être choisi pour parler. Si tu désactives tous les personnages, Marinara les considère tous comme actifs pour qu'une réponse ne soit jamais vide. Ce réglage est enregistré pour chaque chat et n'affecte pas les autres chats. Dans un groupe Roleplay en mode Merged, [Automate active characters](#automate-active-characters-merged-only) peut le régler à ta place.

<a id="choose-who-speaks"></a>

## Choisir qui parle

Ouvre **Chat settings → Group chat** (réglages du chat → chat de groupe). La section n'apparaît que si le chat compte deux personnages ou plus. Les deux modes utilisent le même interrupteur **Mode**.

- Une seule réponse fait parler tous les personnages. C'est **Merged (narrator)** (fusionné, avec narrateur) en Roleplay et **Grouped** (groupé) en Conversation. C'est la valeur par défaut. En Roleplay, le narrateur est une voix qui décrit la scène, et il fait partie de la même réponse.
- **Individual** (individuel) donne à chaque personnage sa propre réponse.

Changer de mode ne modifie jamais le texte des réponses enregistrées. En Roleplay, une réponse **Merged (narrator)** reste celle du narrateur après le passage à **Individual** : dans le chat, dans les exports et dans ce que lit le modèle. Les réponses fusionnées d'avant la version 2.5.2 n'indiquent pas que le narrateur a parlé : **Individual** les affiche donc sous le nom du premier personnage. Tant que le chat est en **Merged (narrator)**, il affiche toutes les réponses comme celles du narrateur, y compris celles que les personnages ont écrites en **Individual**. Pour corriger une seule réponse, utilise [Change speaker](messages.md#change-who-said-a-message) (changer d'intervenant).

En Conversation, passer à **Individual** affiche un avertissement, **Individual replies can use many tokens**. Chaque personnage qui répond utilise une requête distincte au modèle, et les grands groupes avec Autonomous messaging consomment vite des tokens.

### Color dialogues (Roleplay, Merged uniquement)

**Color dialogues** (dialogues colorés) est désactivé par défaut. Une fois activé, les répliques de chaque personnage utilisent ses propres couleurs, définies dans la section **Colors** (couleurs) du Character editor (l'éditeur de personnage). Dans un groupe Conversation, les répliques sont colorées automatiquement selon l'intervenant et il n'y a pas d'interrupteur.

<a id="response-order-individual-only"></a>

### Response order (Individual uniquement)

Quand **Mode** est réglé sur **Individual**, le réglage **Response order** (ordre des réponses) apparaît. **Sequential** est la valeur par défaut.

| Ordre | Ce qui se passe |
| --- | --- |
| **Sequential** | Les personnages répondent à tour de rôle, dans l'ordre de la liste **Characters**. En Conversation, les personnages hors ligne sont ignorés. |
| **Smart** | Un court appel caché au modèle choisit qui répond ensuite, en général un seul personnage. Une mention `@Alice` dans ton message prend le pas sur ce choix. En Conversation, il s'appuie sur la conversation, le statut d'emploi du temps et le niveau de bavardage. |
| **Manual** | Personne ne répond de lui-même. En Roleplay, utilise le sélecteur **Trigger response** (déclencher une réponse). En Conversation, mentionne un ou plusieurs personnages avec `@mention` ou utilise le sélecteur. |

Avec l'ordre **Smart** (intelligent), le modèle peut mettre plusieurs personnages en file d'attente. Seul le premier répond tout de suite. Utilise le sélecteur **Trigger response**, ou envoie un message vide, pour générer le personnage suivant de la file.

Si tu as choisi un [Decision model](../connections/decision-models.md) (modèle de décision), tu peux activer **Also use it to pick who speaks when Response order is Smart** (l'utiliser aussi pour choisir qui parle dans l'ordre Smart) juste en dessous. L'ordre Smart demande alors un score oui/non pour chaque candidat.

- Les questions partagent les cinq derniers messages et une liste indiquant, pour chaque candidat, son nom, son statut, son activité, son niveau de bavardage et un court extrait de sa personnalité. Un service hébergé reçoit aussi cette liste. Voir [Ce que voit le modèle](../connections/decision-models.md#what-the-model-sees).
- La vitesse et le coût dépendent du modèle et du nombre de candidats.
- En Roleplay, Marinara choisit l'intervenant le plus probable. En Conversation, tous ceux qui ont une raison de répondre le font, les plus probables d'abord. Le personnage qui vient de parler attend si quelqu'un d'autre a une raison de répondre.
- Si le Decision model ne donne aucune réponse, l'ordre Smart fait son appel habituel au modèle.

En Roleplay, en mode **Individual** avec l'ordre **Smart** ou **Manual** (manuel), la première option du sélecteur est **Smart**, signalée par une icône de personnes. Elle demande au modèle de choisir le prochain intervenant pour cette seule réponse. Ton ordre enregistré reste inchangé.

### Déclencher une réponse à la main

Utilise le sélecteur **Trigger response** pour choisir un intervenant. C'est un bouton à côté de **Send** (envoyer), avec l'étiquette **Trigger character response** (déclencher la réponse d'un personnage), sur ordinateur comme sur téléphone. Pour nommer un intervenant dans ton message, tape `@` suivi du nom du personnage. Une liste d'autocomplétion apparaît.

<a id="more-individual-settings"></a>

### Autres réglages Individual

- **Add turn to prompt** (ajouter le tour au prompt) est activé par défaut. Il ajoute une courte instruction qui indique quel personnage doit répondre.
- **Name prefix history** (préfixer l'historique par les noms ; Roleplay uniquement) est désactivé par défaut. Il change la façon dont les messages passés sont étiquetés avec le nom de leur auteur. Laisse-le désactivé, sauf si un personnage confond sans arrêt qui a dit quoi.
- **Profils publics des autres** est réservé à Roleplay et désactivé par défaut. Chaque personnage reçoit seulement sa propre fiche, donc il ne connaît les autres que par ce qui se passe dans le chat. Active ce réglage pour ajouter le texte **Public face** des autres personnages actifs à chaque tour d'un personnage. Il décrit ce que chacun dans la scène pourrait savoir d'eux, sans leurs secrets. Les personnages inactifs ou dont le champ Public face est vide sont exclus. Marinara ajoute ces textes juste après le premier message système. Si ton preset contient un marqueur **Profils publics des autres**, ils sont ajoutés à l'emplacement du marqueur. Pour remplir ce champ, voir [Personnalité et histoire](../characters/creating-and-editing-characters.md#personality--story). Pour le marqueur, voir [Éditeur de presets et gestionnaire de prompts](../prompts/presets.md).

En Roleplay, en mode Individual, le tour de chaque personnage n'envoie que sa propre fiche de personnage, avec son Example dialogue, son Depth prompt et ses Post-history instructions. Les entrées de lorebook qui s'appliquent à ce personnage, les Author's notes et les sections du preset restent entières, même quand elles décrivent un autre personnage : sers-t'en pour ce que tous les personnages doivent savoir. Pour donner aux personnages la fiche d'un autre membre, place la macro d'identifiant de fiche de ce membre dans une section du preset. Il faut pour cela un chat avec un preset de prompt. Voir [Faire référence à une autre fiche par son identifiant](../prompts/macros.md#reference-another-card-by-its-id).

En Conversation, en mode Individual, chaque tour laisse aussi de côté le texte marqué comme appartenant à un autre personnage, comme une entrée de lorebook entourée de balises `<Bob>`, ainsi que les copies du texte de la fiche d'un autre personnage.

### Chat scenario override (Roleplay)

**Chat scenario override** (scénario propre au chat) donne un scénario commun à tout le groupe. Le texte du champ remplace dans le prompt le scénario propre à chaque personnage. Un champ vide laisse chaque scénario tel quel. Il n'y a pas d'interrupteur. Pour éditer dans une fenêtre plus grande, clique sur l'icône d'agrandissement (**Expand editor**, agrandir l'éditeur) : l'éditeur qui s'ouvre s'intitule **Chat scenario override**. Ce texte s'applique uniquement à ce chat et n'est pas enregistré dans les profils de réglages.

Un chat Roleplay avec un seul personnage a le même champ dans **Chat settings → Chat scenario override**. Utilise-le quand tu veux le même personnage dans une autre situation sans modifier la carte.

### Character exchanges (Conversation)

Dans un chat de groupe Conversation, **Échanges entre personnages** (**Réglages du chat → Messages autonomes**) permet aux personnages de se parler entre eux, et pas seulement à toi. L'option est désactivée par défaut. Voir [Laisser les personnages du groupe se parler](../conversation/schedules.md#let-group-characters-talk-to-each-other).

## Réglages et valeurs par défaut

| Réglage | Emplacement | Par défaut |
| --- | --- | --- |
| **Mode** | Section Group chat | **Merged (narrator)** en Roleplay, **Grouped** en Conversation |
| **Color dialogues** | Roleplay, Merged | Désactivé |
| **Automate active characters** | Roleplay, Merged | Désactivé |
| **Response order** | Individual | Sequential |
| **Add turn to prompt** | Individual | Activé |
| **Name prefix history** | Roleplay, Individual | Désactivé |
| **Others' public faces** | Roleplay, Individual | Désactivé |
| **Chat scenario override** | Roleplay | Vide |
| **Character exchanges** | Conversation, Autonomous messaging | Désactivé |

Les profils de réglages enregistrent ces réglages, sauf **Chat scenario override** et les épingles de l'automatisation. Voir [Profils de réglages](settings-profiles.md).

## Référence

<a id="automate-active-characters-roleplay-merged-only"></a>

<a id="automate-active-characters-merged-only"></a>

### Automate active characters (Merged uniquement)

En mode Merged, la fiche de chaque personnage actif figure dans le prompt à chaque réponse. En Roleplay, **Automate active characters** (automatiser les personnages actifs) peut activer et désactiver les fiches à ta place, pour qu'un grand casting ne remplisse pas le contexte. Le réglage propose trois options et il est sur **Off** (désactivé) par défaut.

| Option | Ce qu'elle fait |
| --- | --- |
| **Off** | Tu choisis qui est actif avec les icônes d'œil. |
| **Decision model** | Avant chaque réponse, ton [Decision model](../connections/decision-models.md) répond à une question oui/non par personnage : ce personnage est-il dans la scène que la réponse prolonge, ou y entre-t-il ? Un personnage qui est seulement mentionné ou évoqué reste désactivé. |
| **Character Tracker** | Les personnages présents selon [Character Tracker](../agents/built-in-agents.md#character-tracker) dans la dernière réponse déterminent qui est actif. Cela ne demande aucun appel de modèle supplémentaire, mais il a un tour de retard : un personnage qui entre dans la scène maintenant est activé pour la réponse suivante. |

Une indication sous le réglage te signale ce qui manque : aucun Decision model choisi, Character Tracker désactivé dans ce chat, ou un tracker exécuté manuellement, qui ne change la liste qu'après que tu l'as lancé.

- **Épingles.** Tant que l'automatisation est active, chaque ligne de personnage affiche une épingle à gauche de son œil. Clique dessus pour épingler le personnage dans son état actuel, activé ou désactivé, pour que l'automatisation ne le modifie pas. Basculer un œil à la main épingle aussi ce personnage. Clique de nouveau sur une épingle pour la retirer. Passer l'automatisation sur **Off** retire toutes les épingles.
- **Le narrateur reste actif.** Le Narrator (narrateur) désigné n'est jamais désactivé.
- **La liste reste inchangée en l'absence de réponse.** En mode **Decision model**, si le modèle ne donne aucune réponse, la dernière scène de Character Tracker est utilisée quand il y en a une. Cela couvre aussi un modèle qui raisonne d'abord, sauf si **Also gate agents that run before the reply** (évaluer aussi les agents exécutés avant la réponse) est activé, ainsi qu'un casting trop grand pour l'entrée du Decision model. Si aucun des deux ne répond, la liste reste telle quelle.
- **Au moins un personnage reste actif.** Un résultat qui désactiverait tout le monde est ignoré.
- **Un agent Character activity est prioritaire.** Si le chat a un agent personnalisé avec le type de résultat **Character activity**, cet agent détermine qui est actif.

Character Tracker écrit son propre nom pour chaque personnage. Marinara le relie à une fiche d'abord par l'identifiant de la fiche, puis par le nom, puis par les **Other names** (autres noms) de la section **Basics** (informations de base) de la fiche. Si le tracker ne nomme aucun des personnages du chat, la liste actuelle est conservée. L'automatisation s'exécute avant chaque réponse, chaque swipe et chaque régénération, et ignore **Continue** (continuer) et l'impersonation. Le réglage est enregistré dans les profils de réglages. Les épingles s'appliquent uniquement au chat actuel.

## Guides associés

- [Mode Conversation : premiers pas](../conversation/getting-started.md) : messages autonomes et emplois du temps.
- [Organiser ta bibliothèque de personnages](../characters/library-organization.md) : créer les dossiers à partir desquels tu ajoutes des personnages.
- [Vue d'ensemble des réglages du chat](chat-settings.md) : les sections **Personnages** et **Chat de groupe**.
- [Modèles de décision](../connections/decision-models.md) : le modèle utilisé par **Automatiser les personnages actifs**.
