# Interrupteurs de fonctions

Certains comportements du serveur sont facultatifs. Tu les actives dans **Paramètres → Avancé → Fonctionnalités**. Tous les interrupteurs sont désactivés au départ.

Les changements s'appliquent immédiatement, sans redémarrage du serveur ni rechargement de la page.

<a id="overview"></a>

## Les interrupteurs en un coup d'œil

| Interrupteur | Clé du réglage | Valeur par défaut | Variable d'environnement |
| --- | --- | --- | --- |
| **Réutiliser les sélections de groupe du lorebook** | `stableLorebookGroupPicks` | Désactivé | `LOREBOOK_STABLE_GROUP_WINNERS` |
| **Réessayer en cas d'erreur de connexion au fournisseur** | `providerRetry` | Désactivé | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats** (statistiques des lorebooks et des outils) | `usageAndActivationStats` | Désactivé | aucune |
| **Conserver les messages Conversation supprimés** | `messageTrash` | Désactivé | aucune |
| **Activer Vecteurs pour les nouveaux lorebooks** | `newLorebookVectors` | Désactivé | `LOREBOOK_NEW_BOOK_VECTORS` |
| **Weighted shuffle** (mélange pondéré) | `weightedShuffle` | Désactivé | aucune |

Recherche `features` dans les réglages pour ouvrir cette section.

## Interrupteurs

<a id="stable-lorebook-picks"></a>

### Réutiliser les sélections de groupes de lorebook

Clé : `stableLorebookGroupPicks`. Variable d'environnement : `LOREBOOK_STABLE_GROUP_WINNERS`.

Activé : un groupe d'inclusion de lorebook conserve le même gagnant dans un chat tant que les candidats correspondants restent identiques. D'autres chats ou ensembles de candidats peuvent choisir autrement.

Désactivé : le gagnant est tiré à nouveau à chaque génération.

<a id="retry-failed-provider-calls"></a>

### Réessayer les erreurs de connexion au fournisseur

Clé : `providerRetry`. Variable d'environnement : `PROVIDER_RETRY_TRANSIENT_ERRORS`.

Activé : connexion refusée ou inaccessible, ou erreur de passerelle 502/503, réessayée au plus deux fois après un court délai aléatoire, uniquement avant la réception du moindre texte. Une 504 ou une connexion interrompue n'est jamais réessayée. Si la connexion possède un fallback, Marinara ne réessaie pas et utilise immédiatement le fallback.

Désactivé : seules les limites de fréquence sont réessayées.

### Statistiques des lorebooks et des outils

Clé : `usageAndActivationStats`. Aucune variable d'environnement.

Activé : une fois qu'une réponse est bien enregistrée, Marinara note les entrées de lorebook qui ont été activées. Tu peux ainsi trier et filtrer les entrées selon leur utilisation dans l'éditeur de lorebook. Le texte ajouté avec **Continuer** ne crée pas d'enregistrement d'activation.

Marinara compte aussi le nombre d'appels de chaque outil personnalisé et le nombre d'appels en échec. L'éditeur d'outil affiche ces chiffres et les cinq dernières erreurs. Consulte [Voir comment un outil se comporte dans tes chats](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats).

Désactivé : rien n'est enregistré, et l'éditeur de lorebook ainsi que l'éditeur d'outil masquent leurs statistiques.

<a id="recover-deleted-chat-messages"></a>

### Conserver les messages Conversation supprimés

Clé : `messageTrash`. Aucune variable d'environnement.

Malgré son nom, cet interrupteur couvre les chats Conversation et Roleplay.

Activé : les messages de chat supprimés vont dans l'onglet **Trash** (corbeille) de la recherche des chats. Utilise **Restore** (restaurer) dans cet onglet sous 30 jours ; passé ce délai, ils sont supprimés définitivement. Les messages de Game mode et les suppressions par retour en arrière restent définitifs.

Désactivé : les messages supprimés disparaissent immédiatement.

### Activer Vecteurs pour les nouveaux lorebooks

Clé du réglage : `newLorebookVectors`. Variable d'environnement : `LOREBOOK_NEW_BOOK_VECTORS`.

Activé : un nouveau lorebook démarre avec **Vecteurs** activé, pour que ses entrées puissent être vectorisées et retrouvées par leur sens immédiatement.

Désactivé : un nouveau lorebook démarre avec **Vecteurs** désactivé. Les mots-clés fonctionnent toujours, et tu peux activer **Vecteurs** dans le lorebook plus tard.

Cet interrupteur définit uniquement la valeur de départ des lorebooks créés sans valeur **Vecteurs** propre : **Créer un lorebook** (qui affiche l'interrupteur pour que tu puisses le changer pour ce lorebook), les imports dont le fichier n'a pas de réglage propre, et les lorebooks créés par Game mode ou Lorebook Keeper. Les lorebooks existants gardent leur propre réglage. Les lorebooks créés par Professor Mari démarrent déjà avec **Vecteurs** activé.

### Mélange pondéré

Clé : `weightedShuffle`. Aucune variable d'environnement.

Activé : chaque modèle de Shuffle (le mélange de modèles) a un poids, et un modèle au poids plus élevé est choisi plus souvent. Les champs de poids s'affichent à côté des modèles dans la liste Shuffle du sélecteur de modèle d'un chat. Voir [Choisir certains modèles plus souvent](../connections/organizing-connections.md#pick-some-models-more-often).

Désactivé : tous les modèles de Shuffle ont les mêmes chances d'être choisis. Les poids enregistrés sont conservés.

## Priorité

1. **Variable d'environnement.** Si elle est définie, elle l'emporte sur le réglage enregistré, pour activer comme désactiver. Settings affiche l'interrupteur verrouillé avec le nom de la variable. Une valeur vide compte comme non définie.
2. **Interrupteur enregistré.** La valeur enregistrée dans **Paramètres → Avancé → Fonctionnalités**.
3. **Défaut.** Désactivé.

| Variable | Contrôle | Valeurs |
| --------------------------------- | ---------------------------- | -------------------------------------------------------------------- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | Sélections stables du lorebook | `true`, `1`, `yes` ou `on` activent. Toute autre valeur désactive. |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | Réessayer les appels fournisseur échoués | `true`, `1`, `yes` ou `on` activent. Toute autre valeur désactive. |
| `LOREBOOK_NEW_BOOK_VECTORS` | Activer Vecteurs pour les nouveaux lorebooks | `true`, `1`, `yes` ou `on` l'active. Toute autre valeur le désactive. |

Les variables sont lues à chaque vérification ; les changements de `.env` ne nécessitent donc pas de redémarrage.

## Pour les développeurs

<a id="where-the-settings-are-stored"></a>

Tous les interrupteurs sont enregistrés ensemble dans le réglage d'application `features`, un objet JSON de booléens. Seules les valeurs qui diffèrent du défaut sont stockées. Une clé absente, un objet vide ou une valeur illisible signifient tous le défaut : tout désactivé. Le serveur garde une copie en mémoire, et toute écriture de la ligne `features` l'actualise immédiatement. L'API est `GET` et `PUT /api/app-settings/features`. `PUT` remplace l'objet entier et refuse les clés inconnues et les valeurs qui ne sont pas booléennes.

Le registre est `packages/shared/src/schemas/feature-settings.schema.ts` : noms et valeurs par défaut. Ajoute un interrupteur dans `FEATURE_SWITCH_NAMES`, `FEATURE_SWITCH_DEFAULTS` et `featureSettingsSchema`, fournis libellé et aide sous `settings.features.<key>` dans le catalogue anglais (ou sous un autre nom indiqué dans `TEXT_KEYS`, dans `FeatureSwitchesSettings.tsx`), puis ajoute-le à `SERVER_SWITCHES` dans `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx` pour l'afficher dans Settings. Côté serveur, vérifie-le avec `isFeatureEnabled("<key>")` de `packages/server/src/services/features/feature-settings.ts`. Côté client, utilise `useFeatureEnabled("<key>")` de `packages/client/src/hooks/use-feature-settings.ts`.

## Guides associés

- [Vue d'ensemble des réglages](settings-overview.md)
- [Référence de configuration du serveur](../CONFIGURATION.md#feature-switches)
- [Actions sur les messages](../chats/messages.md)
