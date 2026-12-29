# Lier des lorebooks à des personnages et à des personas

Quand tu lies un lorebook à un personnage ou à un persona (le personnage que tu incarnes), il s'active automatiquement dans les chats qui les utilisent. Tu peux aussi intégrer un lorebook dans une fiche de personnage, et gérer les lorebooks d'un seul chat. Tu débutes avec les lorebooks ? Commence par [Vue d'ensemble des lorebooks](overview.md).

## Lier ou intégrer

| Fonction | Lier (assigner) | Intégrer |
| --- | --- | --- |
| Ce qui se passe | Le personnage ou le persona pointe vers un lorebook de ta bibliothèque. | Le lorebook est écrit dans la fiche de personnage. |
| S'active | Dans les chats avec ce personnage ou ce persona. | Pareil, et il fait partie de la fiche. |
| S'exporte avec la fiche | Non | Oui |
| Disponible pour | Les personnages et les personas | Les personnages uniquement |

La plupart du temps, lie le lorebook. Ne l'intègre que si tu comptes partager la fiche avec son lorebook.

<a id="the-lorebook-tab-in-the-editor"></a>

## La section Lorebook dans l'éditeur

L'éditeur de personnage comme l'éditeur de persona ont une section **Lorebook**, dans le groupe **Leur univers**.

1. Ouvre un personnage ou un persona en édition.
2. Ouvre la section **Lorebook**. La partie **Lorebooks** a deux boutons, **New** (nouveau) et **Assign lorebook** (assigner un lorebook).

**New** crée un lorebook déjà lié à ce personnage ou à ce persona, avec sa catégorie réglée sur **Character**. **Assign lorebook** lie un lorebook que tu as déjà.

## Assigner un lorebook existant

Avant de commencer : le sélecteur n'affiche que les lorebooks dont le champ **Category** (catégorie) vaut **Character**, y compris pour les personas. S'il manque un lorebook, ouvre-le, règle **Category** sur **Character** dans l'onglet **Overview** (vue d'ensemble), puis réessaie.

1. Dans la section **Lorebook**, clique sur **Assign lorebook**.
2. Tape une partie du nom dans le champ de recherche.
3. Clique sur le lorebook. Une coche apparaît.
4. Laisse **Scope** (portée) sur **All chats with** suivi du nom, ou change-le (voir plus bas).
5. Clique sur **Assign lorebook** (assigner).

Le lorebook apparaît maintenant dans la liste des lorebooks assignés. Utilise le bouton **Scope** de sa ligne pour changer la portée, et l'icône de corbeille pour supprimer le lien. Clique sur le nom pour ouvrir le lorebook.

Un lorebook global ne peut pas être lié en plus. Voir [Vue d'ensemble des lorebooks](overview.md).

### Scope

**Portée** détermine quels chats peuvent utiliser le lorebook lié. Le lorebook ne peut s'activer que dans les chats qui incluent ce personnage ou utilisent ce persona.

| Portée | Résultat |
| --- | --- |
| **All chats with** (le nom) | Le choix par défaut. Le lorebook s'active dans chacun de ces chats. |
| **Disabled for all chats** | Le lien reste, mais le lorebook ne s'active jamais. Sers-t'en pour le mettre en pause. |
| **Specific chats** | Seulement les chats que tu coches dans la liste. Coche-en au moins un pour pouvoir enregistrer. |

Pour changer la portée plus tard, clique sur **Scope** dans la ligne, ajuste-la et clique de nouveau sur **Assign lorebook**.

## Intégrer un lorebook dans une fiche de personnage

Avant de commencer : assigne d'abord le lorebook au personnage (voir plus haut).

1. Ouvre le personnage et sa section **Lorebook**.
2. Sur la ligne du lorebook, clique sur **Embed into card** (intégrer à la fiche).

Un badge **Embedded** apparaît sur la ligne, et les entrées s'exportent désormais avec la fiche.

Une fiche ne peut contenir qu'un seul lorebook intégré. Si elle en a déjà un, le bouton **Intégrer à la fiche** est désactivé, et son infobulle indique de retirer d'abord le lorebook intégré actuel.

Après avoir modifié le lorebook lié, clique sur **Refresh** (actualiser) sur sa ligne pour réécrire la copie intégrée à partir des entrées actuelles.

### Gérer un lorebook intégré

Quand une fiche a un lorebook intégré, ces contrôles apparaissent sous la liste des lorebooks assignés, avec la liste de ses entrées en lecture seule.

- **Import embedded lorebook** (importer le lorebook intégré) transforme les entrées de la fiche en un lorebook normal dans ta bibliothèque, relié au personnage. Dès qu'une copie liée existe, le bouton affiche **Reimport embedded lorebook**.
- **Edit embedded lorebook** (modifier le lorebook intégré) ouvre ce lorebook lié. Tes modifications se répercutent dans la copie de la fiche.
- **Remove from card** (retirer de la fiche) supprime la copie intégrée. Un lorebook lié séparément n'est pas touché.

Beaucoup de fiches importées depuis d'autres outils arrivent avec un lorebook intégré. Tu peux créer le lorebook lié lors de l'import de la fiche (voir [Fiches avec un lorebook intégré](../characters/import-export.md#cards-with-a-built-in-lorebook)), ou plus tard avec **Importer le lorebook intégré**.

## La section Lorebooks des Chat settings

Chaque chat a ses propres contrôles de lorebooks.

1. Ouvre un chat.
2. Ouvre **Chat settings** (réglages du chat).
3. Repère la section **Lorebooks**. Un badge indique combien de lorebooks sont actifs.

Chaque lorebook actif porte un badge qui indique pourquoi il est activé.

| Badge | Signification |
| --- | --- |
| **Chat** | Tu l'as ajouté à ce chat. |
| **Global** | C'est un lorebook global. |
| **Character** | Il est lié à un personnage de ce chat. |
| **Persona** | Il est lié au persona de ce chat. |

Tu peux changer ce qui est actif pour ce chat uniquement.

- **Add lorebook** (ajouter un lorebook) ajoute un lorebook à ce chat. Il porte le badge **Chat**.
- L'icône de corbeille (**Remove from chat**, retirer du chat) retire un lorebook que tu as ajouté.
- L'icône d'œil barré (**Disable in this chat**, désactiver dans ce chat) masque ici un lorebook automatique sans supprimer son lien. Il affiche alors un nom barré et un badge **Disabled**.
- L'icône d'œil (**Enable in this chat**, activer dans ce chat) le réactive.

Pour activer ou désactiver des entrées individuelles dans un chat, clique sur l'icône de crayon (**Modifier les entrées du lorebook**) à côté d'un lorebook. L'interrupteur de chaque entrée ne change que ce chat. Les autres modifications faites ici changent le lorebook lui-même.

### Lorebook token budget

La section contient aussi le **Budget de tokens des lorebooks** du chat, la quantité maximale de texte de lorebook que ce chat peut ajouter. Voir [Définir le budget de tokens des lorebooks du chat](token-budgets.md#set-the-chats-lorebook-token-budget).

## Guides associés

- [Vue d'ensemble des lorebooks](overview.md)
- [Budgets de tokens et récursivité des lorebooks](token-budgets.md)
- [Importer et exporter des lorebooks](import-export.md)
- [Créer et modifier des personnages](../characters/creating-and-editing-characters.md)
- [Vue d'ensemble des Chat settings](../chats/chat-settings.md)
