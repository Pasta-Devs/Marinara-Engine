# Vue d'ensemble des lorebooks

Un lorebook est un recueil de faits sur ton univers que l'IA lit quand leurs mots-clés apparaissent dans le chat. Utilises-en un pour les lieux, les factions, les histoires personnelles et les règles, pour ne pas avoir à les répéter dans chaque message.

Chaque lorebook contient des entrées. Une entrée a des mots-clés déclencheurs et un bloc de texte. Quand un mot-clé apparaît dans les messages récents du chat, Marinara ajoute le texte de l'entrée au prompt, le texte envoyé au modèle pour une réponse. Dans d'autres outils, les lorebooks s'appellent aussi World Info.

Par exemple, une entrée avec le mot-clé `Eldoria` et le texte ci-dessous fait connaître la ville à l'IA chaque fois que quelqu'un la mentionne.

```text
Eldoria is a rainy port city ruled by a council of nine merchants.
```

La correspondance par mots-clés fonctionne avec n'importe quel modèle, sans aucune configuration. Pour une correspondance par le sens plutôt que par les mots exacts, voir [Recherche sémantique pour les lorebooks](semantic-search.md).

## Créer un lorebook et ajouter une entrée

1. Ouvre le panneau **Lorebooks** depuis la barre supérieure.
2. Clique sur **Add** (ajouter, l'icône plus). La fenêtre **Créer un lorebook** s'ouvre.
3. Saisis un nom dans le champ **Name** (nom). Ce champ est obligatoire.
4. Ajoute une **Description** si tu veux.
5. Choisis une catégorie dans le menu **Category** (catégorie). La valeur par défaut est **Other**. Si tu comptes lier ce lorebook à un personnage, choisis **Character**, car le sélecteur du personnage n'affiche que cette catégorie.
6. Facultatif : active **Vecteurs** pour que les entrées puissent aussi correspondre par le sens une fois vectorisées. La valeur initiale suit **Paramètres → Avancé → Fonctionnalités → Vecteurs activés pour les nouveaux lorebooks**, désactivé tant que tu ne le changes pas. Voir [Recherche sémantique pour les lorebooks](semantic-search.md).
7. Clique sur **Créer un lorebook**. Le nouveau lorebook apparaît dans la liste.
8. Clique sur la ligne du lorebook. L'éditeur pleine page s'ouvre.
9. Clique sur l'onglet **Entries** (entrées).
10. Clique sur **Add entry** (ajouter une entrée). Une nouvelle ligne d'entrée vide apparaît.
11. Saisis un nom dans la ligne, par exemple `Eldoria`, puis clique sur la ligne pour l'ouvrir.
12. Dans **Primary keys** (clés principales), tape `Eldoria` et appuie sur <kbd>Enter</kbd>.
13. Dans **Content** (contenu), écris le texte destiné à l'IA.

L'entrée s'enregistre toute seule un instant après que tu as cessé de taper, et **Saved automatically** s'affiche. Désormais, l'entrée rejoint le prompt chaque fois que son mot-clé correspond. Pour les mots-clés, la position et le déclenchement, voir [Les entrées de lorebook : mots-clés, position et déclenchement](entries.md).

Si ça n'a pas marché : vérifie que le lorebook est actif dans le chat (voir plus bas), que son interrupteur **Enabled** (activé) est allumé, et que le mot-clé apparaît dans les derniers messages. Marinara n'examine que le nombre de messages indiqué par le réglage **Scan depth** (profondeur d'analyse).

## Rendre un lorebook actif dans un chat

L'IA ne reçoit les entrées d'un lorebook que si celui-ci est actif dans le chat ouvert. Il y a trois façons de l'activer.

| Façon | Où la régler | Actif dans |
| --- | --- | --- |
| Global | L'interrupteur **Global** de l'onglet **Overview** (vue d'ensemble) du lorebook | Tous les chats |
| Lié | L'onglet **Overview** du lorebook, ou l'éditeur de personnage ou de persona (le personnage que tu incarnes) | Les chats avec ce personnage ou ce persona |
| Ajouté à un seul chat | **Chat settings → Lorebooks** (réglages du chat → Lorebooks), ou le bouton de chat d'une ligne du panneau **Lorebooks** | Ce chat uniquement |

Un lorebook ne peut pas être à la fois global et lié. Activer **Global** efface ses liens vers des personnages et des personas au moment de l'enregistrement.

Pour donner les mêmes liens à un autre lorebook, clique sur **Copier les liens** dans l'onglet **Vue d'ensemble**, ouvre l'autre lorebook, clique sur **Coller les liens** et enregistre. Le collage ajoute les liens à ceux que ce lorebook a déjà.

Un lorebook actif a quand même besoin que son interrupteur **Enabled** soit allumé. Pour les liens, voir [Lier des lorebooks à des personnages et à des personas](linking-to-characters.md).

## Les réglages de l'onglet Overview

Ouvre un lorebook et clique sur **Overview** pour régler le comportement du lorebook entier.

| Réglage | Rôle | Par défaut |
| --- | --- | --- |
| **Scan depth** | Le nombre de messages récents que Marinara examine à la recherche de mots-clés. 0 analyse tout le chat. | 2 |
| **Token budget** | Le nombre maximal de tokens que ce lorebook peut ajouter à une réponse. 0 signifie aucune limite. | 2048 |
| **Entry limit** | Le nombre maximal d'entrées que ce lorebook peut ajouter à une réponse. Plage de 1 à 1000. | 100 |
| **Max depth** | Le nombre de passes supplémentaires pour la récursivité. Affiché seulement quand **Recursive** (récursif) est activé. Plage de 1 à 10. | 3 |

Les tokens sont de petits morceaux de texte que les modèles comptent ; en anglais, un token vaut environ trois quarts de mot. Pour le rôle de chaque limite et le sens de la récursivité, voir [Budgets de tokens et récursivité des lorebooks](token-budgets.md).

L'onglet propose aussi ces interrupteurs.

- **Enabled** active ou désactive le lorebook entier. Il est activé par défaut.
- **Global** rend le lorebook actif dans tous les chats.
- **Recursive** autorise le texte d'une entrée activée à déclencher d'autres entrées. Il est désactivé par défaut.
- **Vecteurs** permet aux entrées de correspondre aussi par le sens. Un nouveau lorebook reprend la valeur de **Vecteurs activés pour les nouveaux lorebooks** dans **Paramètres → Avancé → Fonctionnalités** (désactivé par défaut), ou le choix fait dans la fenêtre **Créer un lorebook**. Les mots-clés fonctionnent dans les deux cas.

Le panneau **Semantic search (embeddings)** (recherche sémantique), sous les interrupteurs, est traité dans [Recherche sémantique pour les lorebooks](semantic-search.md).

## Ajouter une image à un lorebook

L'image s'affiche dans le panneau **Lorebooks** et dans les sélecteurs de lorebooks.

1. Ouvre le lorebook et reste sur l'onglet **Overview** (vue d'ensemble). **Image** est la première section.
2. Clique sur **Upload image** (téléverser une image) et choisis un fichier, ou clique sur **Generate with AI** (générer avec l'IA) pour créer une couverture avec ta connexion de génération d'images. **Generate with AI** est grisé tant que tu n'as pas configuré de connexion.
3. Fais glisser le carré sur l'image pour choisir la partie visible et tire sur ses coins pour le redimensionner. L'aperçu rond affiche le résultat.
4. Clique sur **Save** (enregistrer).

Une nouvelle image s'affiche sans recadrage. Pour la retirer, clique sur **Remove** (retirer).

## Le panneau Lorebooks

En haut du panneau, **Download** (télécharger) ouvre le Card browser sur les lorebooks à télécharger (voir [Importer et exporter des lorebooks](import-export.md#download-a-lorebook-from-chub)).

En dessous se trouvent deux boutons.

- **Add** ouvre la fenêtre **Créer un lorebook**.
- **Import / Export** (importer / exporter) importe des fichiers de lorebook ou exporte des lorebooks. Voir [Importer et exporter des lorebooks](import-export.md).
- **More actions** (plus d'actions, les trois points) contient **Select lorebooks** (sélectionner des lorebooks), qui active la sélection multiple pour **Activer**, **Désactiver**, déplacer (**Move**), exporter (**Export**) ou supprimer (**Delete**) plusieurs lorebooks à la fois.

Sous les boutons :

- **Search lorebooks** (chercher des lorebooks) filtre par nom, description, nom du personnage ou du persona lié, et tags.
- **Sort order** (ordre de tri) propose **Manual order** (ordre manuel), **A-Z**, **Z-A**, **Newest**, **Oldest** , **Most tokens** (le plus de tokens) et **Fewest tokens** (le moins de tokens). Le tri par taille utilise la taille estimée de toutes les entrées d'un lorebook, y compris celles qui sont désactivées. Chaque ligne affiche cette estimation. Avec **Manual order**, fais glisser les lorebooks à leur place, ou utilise <kbd>Alt</kbd>+<kbd>Up</kbd> et <kbd>Alt</kbd>+<kbd>Down</kbd>.
- **New folder** (nouveau dossier) crée un dossier de bibliothèque. Fais glisser un lorebook dessus. Sur téléphone, maintiens le lorebook appuyé, puis fais-le glisser. Ces dossiers n'ont rien à voir avec les dossiers d'entrées à l'intérieur d'un lorebook. Un dossier peut contenir d'autres dossiers : voir [Sous-dossiers](../characters/library-organization.md#folders-inside-folders).

Chaque ligne comporte un bouton qui ajoute le lorebook au chat ouvert, **Copy** (copier, duplique le lorebook) et **Delete** (supprimer). Ils apparaissent quand tu passes le pointeur sur la ligne, et restent toujours visibles sur mobile. Un lorebook désactivé affiche un badge **OFF**. Clique sur l'image pour la téléverser ou la remplacer.

### Vue en grille

Les boutons **List view** (vue en liste) et **Grid view** (vue en grille) se trouvent au bout du titre **Lorebooks**, au-dessus de la liste. La grille montre une image par lorebook, avec plus de colonnes quand le panneau s'élargit. Fais glisser le curseur **Picture size** (taille des images), à côté des boutons, pour réduire ou agrandir les images, de 10 % à 300 %. Le bouton **Full screen** (plein écran) dans l'en-tête du panneau ouvre la grille sur toute la fenêtre. Ce bouton n'existe pas sur téléphone. Appuie sur **Escape** ou sur le bouton de fermeture pour revenir. L'ouverture d'un éditeur la ferme aussi.

Clique sur une image pour voir le lorebook en plus grand. **Edit lorebook** (modifier le lorebook) ouvre l'éditeur. **Active** (actif) active ou désactive le lorebook pour tous les chats, comme son interrupteur **Enabled**.

### Faire flotter le panneau Lorebooks (ordinateur)

Clique sur **Float Lorebooks** (faire flotter Lorebooks) dans l'en-tête du panneau (le bouton image dans l'image), ou tire fermement sur l'en-tête, pour ouvrir le panneau dans sa propre fenêtre à côté de ton travail. Étiré en largeur, il affiche les lignes de la liste sur deux colonnes, et sur trois dans une fenêtre très large. Le déplacement, l'ancrage et la fermeture fonctionnent comme pour Settings : voir [Faire flotter un panneau à côté de ton travail](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

### Les catégories

Une catégorie est une étiquette pour ta bibliothèque. Elle ne change pas le moment où le lorebook s'active. Les onglets sont **All**, **Active** (les lorebooks pertinents pour le chat ouvert), **World**, **Character**, **NPC**, **Spellbook** et **Other**. Tu peux changer la catégorie d'un lorebook dans son onglet **Overview**, où **Other** s'appelle **Uncategorized**.

## Enregistrer un ensemble de lorebooks

Un ensemble de lorebooks est un groupe nommé de lorebooks que tu utilises en même temps, par exemple les lorebooks d'un même univers. Tu choisis tout le groupe d'un coup au lieu de choisir chaque lorebook. Un ensemble pointe vers tes lorebooks et ne les copie pas.

1. Dans le panneau **Lorebooks**, clique sur **New set** (nouvel ensemble). Le nouvel ensemble s'ouvre sous **Lorebook sets** (ensembles de lorebooks).
2. Saisis un nom dans **Set name** (nom de l'ensemble).
3. Clique sur **Choose lorebooks** (choisir des lorebooks) et coche les lorebooks de l'ensemble. Chaque modification s'enregistre toute seule.

Pour modifier un ensemble plus tard, clique dessus sous **Lorebook sets**. Son bouton **Delete set** (supprimer l'ensemble) supprime l'ensemble, et ses lorebooks restent dans ta bibliothèque. Un lorebook que tu supprimes est retiré de tous les ensembles.

Choisis un ensemble dans **Use a saved set** (utiliser un ensemble enregistré), au-dessus de **Choose lorebooks**. Le champ apparaît dès que tu as un ensemble, aux endroits suivants :

- L'étape **Attach lorebooks** (attacher des lorebooks) d'un nouveau chat Roleplay.
- Les lorebooks fixes qui servent de source à un agent, comme ceux de Knowledge Router. Voir [Sources de connaissances : les agents Knowledge Retrieval et Knowledge Router](../agents/knowledge-sources.md#choose-the-sources).

Choisir un ensemble remplace les lorebooks choisis à cet endroit. Tu peux ensuite ajouter ou retirer des lorebooks pour ce chat ou cet agent, et l'ensemble enregistré ne change pas.

## Guides associés

- [Les entrées de lorebook : mots-clés, position et déclenchement](entries.md)
- [Budgets de tokens et récursivité des lorebooks](token-budgets.md)
- [Recherche sémantique pour les lorebooks](semantic-search.md)
- [Lier des lorebooks à des personnages et à des personas](linking-to-characters.md)
- [Importer et exporter des lorebooks](import-export.md)
- [Sources de connaissances : les agents Knowledge Retrieval et Knowledge Router](../agents/knowledge-sources.md)
