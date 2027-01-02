# Packages d'agents et de capacités optionnels

Statut : implémenté pendant le cycle de développement de la v2.3.0, dans le ticket #3612. La version actuelle de Capability API est la constante `supportedCapabilityApi` dans `packages/shared/src/schemas/capability-package.schema.ts` (1.885 lors de la vérification de cette ligne). Les sections de version ci-dessous ne sont pas classées par ordre numérique.

## Objectif

La distribution de base de Marinara Engine ne doit ni compiler ni livrer les implémentations d'agents et de capacités optionnels. Une installation neuve démarre sans aucun package optionnel. Une mise à jour conserve les capacités disponibles avant l'arrivée de ce système de packages.

Le catalogue officiel, les sources des packages, les artefacts reproductibles, les scripts de validation et le processus de contribution se trouvent dans [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Les artefacts installés sont placés sous le dossier de données Marinara configuré, pour que les mises à jour de l'application ne puissent pas les écraser.

## Modèle de package

Un package d'agent peut apporter un ou plusieurs agents déclaratifs, ainsi que des capacités exécutables de confiance en option :

- des points d'entrée serveur pour les routes, les hooks de cycle de vie, les fournisseurs de prompts, les gestionnaires de résultats et les migrations de stockage ;
- des points d'entrée client pour les panneaux, les surfaces de chat, les sections de réglages, les choix de configuration, les affichages d'exécution et les surfaces complètes de Game mode ;
- des schémas JSON partagés et des contrats de communication stables ;
- des ressources, de la documentation et des fragments de connaissances pour Professor Mari, tous détenus par le package.

Les packages ciblent une version précise de l'API de capacités Marinara. Ils ne doivent pas importer de chemins de source privés du moteur.

Les points d'entrée client s'exécutent sous la Content Security Policy (politique de sécurité du contenu) de la page du moteur, qui leur permet de compiler et d'exécuter du WebAssembly mais refuse `eval()` et `new Function()`. Un package qui utilise WebAssembly déclare Capability API 1.861, car les anciens moteurs le refusent.

Les éléments d'interface de capacité reçoivent la langue d'interface retenue par le moteur via leurs attributs `lang` et `dir` et via
l'objet `capabilityProps.localization`. Les interfaces détenues par un package gardent leurs propres fichiers de langue et retombent sur
l'anglais du package ; le moteur ne traduit ni les prompts du package ni les valeurs machine qu'il définit. Un changement de langue réutilise
l'événement `marinara-capability-props` existant : une interface installée se réaffiche donc sans redémarrer le moteur.

### Sélecteur de connexion partagé

Les éléments d'interface de capacité reçoivent aussi `capabilityProps.ui.pickConnection(options)`. Cette méthode ouvre le
sélecteur de modèles enregistrés du moteur, avec recherche, filtré par `chat`, `image`, `video`, `audio`, `decision` ou
`all`. Les modèles restent regroupés par compte, et les choix indisponibles expliquent leur état.

Le résultat distingue une sélection explicite (`{ status: "selected", value }`, où `null` désigne le choix hérité ou par
défaut de l'appelant) d'une annulation (`{ status: "cancelled" }`). Ouvrir ou utiliser le sélecteur n'enregistre pas les
réglages du package, ne modifie pas de chat et ne change pas les valeurs par défaut globales. Ces actions reviennent au package
après la sélection. Les anciennes versions du moteur peuvent ne pas avoir cette méthode d'interface facultative : détecte sa présence.

Consulte l'[API du sélecteur partagé et l'exemple de package](../../packages/shared/CONNECTION_PICKER.md) pour les types
TypeScript publics, la signification des filtres, le cycle de vie et l'utilisation du composant du moteur. Les packages ne doivent
pas importer de composants React privés du moteur ni construire un autre sélecteur uniquement pour lister les connexions.

### Distribution et mise en cache

Les fichiers des packages installés sont servis avec des validateurs forts dérivés des empreintes SHA-256 de chaque fichier du manifeste, les mêmes valeurs que le moteur utilise pour revérifier les octets à chaque lecture. Le bundle client (`/api/capability-packages/<id>/client`) et chaque ressource du package sont toujours revalidés (`no-cache` avec un `ETag`) : un fichier inchangé répond `304 Not Modified` au lieu d'être téléchargé à nouveau, tandis qu'un fichier republié est pris en compte immédiatement. Rien n'est servi avec `immutable` : la politique d'installation autorise la republication d'une même version avec des octets différents, aucune URL de package n'est donc adressée par contenu.

L'API de capacités 1.1 ajoute une façade d'exécution générique au contexte d'activation serveur.
Les packages peuvent lire l'état effectif du débogage d'agent et écrire dans le logger Pino
du moteur, y compris en forçant explicitement le mode débogage, sans importer le
logger privé ni les modules de configuration d'exécution. La façade expose des opérations,
pas les objets internes du moteur.

L'API de capacités 1.2 ajoute des opérations de chat et de message limitées à une transaction, des
écritures ciblées de métadonnées de chat, des lectures d'existence d'entrée de lore et le magasin de compatibilité
des instantanés spatiaux. Les packages peuvent valider des changements métier à l'intérieur d'une transaction du
moteur et valider de façon atomique des métadonnées avec un message propriétaire, un swipe ou un instantané
spatial, sans jamais recevoir de connexion à la base de données ni d'objet de table. Le moteur garde la main sur le
rollback et sur la compatibilité du stockage historique ; les packages gardent la validation et la politique métier. La même API expose
les enregistrements normalisés de chats et de personnages, la sélection des entrées de lore éligibles,
l'analyse des réponses au format JSON ou approchant, et les appels résolus au modèle de langage.
Les identifiants de connexion, les implémentations de fournisseurs, les connexions à la base de données et les objets de stockage
restent privés au moteur.

### Espace de noms client de l'hôte

Le moteur détient l'état de son client et ses bibliothèques, et les clients des packages d'agents s'en servent au lieu d'en embarquer des copies. Une copie embarquée garde son propre état séparé : les clients de packages qui embarquaient le store des réglages d'interface enregistraient une ancienne version de ce store par-dessus les réglages du moteur à chaque chargement (Pasta-Devs/Marinara-Agents#1478), et chaque store de chat embarqué continuait de pointer vers le chat ouvert au moment du chargement de la page.

Avant d'importer le premier client de package, le moteur définit une seule variable globale :

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

La propriété n'est ni accessible en écriture ni configurable, et l'espace de noms ainsi que ses objets `stores`, `services`, `modules`, `components` et `data` sont figés. Le chargeur de packages (`useCapabilityClientModules`) charge `lib/marinara-host.ts` avec `import()` et attend `ensureMarinaraHost()` avant d'importer le moindre client de package : l'espace de noms est donc complet quand un module de package est évalué. Un moteur sans client de package ne le charge jamais. S'il ne peut pas se charger (un chunk périmé après une mise à jour, par exemple), chaque package affiche son erreur de chargement habituelle et le reste du moteur continue de fonctionner. Le type TypeScript est `MarinaraHostV1`, dans `packages/client/src/lib/marinara-host-contract.ts`, avec les listes de cette page. Les builds des packages déclarent des types structurels correspondants au lieu d'importer le code source du moteur.

| Membre              | Valeur                                                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`           | `1`. Elle ne change que si l'espace de noms change de façon incompatible.                                                                                                                                   |
| `capabilityApi`     | Le `supportedCapabilityApi` du moteur, par exemple `{ major: 1, minor: 341 }`.                                                                                                          |
| `stores`            | Les stores zustand actifs `ui`, `chat`, `agent`, `sidecar`, `dialog`, `gallery`, `encounter`, `gameState` et `backfill`. `chat` inclut la tranche des transitions spatiales en attente. |
| `services.tts`      | Le module `lib/tts-service.ts` (`ttsService`, `playWhenAvailable`, ...).                                                                                                                |
| `services.audio` | À partir de Capability API 1.381, le module `lib/audio-service.ts` : lecteurs indépendants de musique et d'effets sonores, manifeste partagé des ressources et sélection de la musique par défaut ; à partir de la version 1.857, il enregistre aussi une source musicale fournie par un package. Consulte [Audio des paquets](#package-audio). |
| `services.dialogs`  | Le module `lib/app-dialogs.ts` (`showAlertDialog`, `showConfirmDialog`, `showPromptDialog`, `showChoiceDialog`).                                                                        |
| `services.imageDownloads` | Depuis Capability API 1.385, les fonctions existantes de la galerie `downloadUrlToDevice`, `shouldUseIosImageShare`, `prepareImageSave` et `savePreparedImageToDevice`. |
| `modules`           | Les modules de bibliothèques, indexés par spécificateur nu (voir plus bas).                                                                                                             |
| `queryClient`       | L'unique `QueryClient` React Query avec lequel le moteur fait son rendu.                                                                                                                |
| `components.Modal`  | Le `Modal` du moteur, avec son ordre de superposition et sa gestion d'Échap et du bouton Retour.                                                                                        |
| `components.Switch`, `components.Checkbox` | Depuis l'API de capacités 1.830, l'interrupteur et la case à cocher partagés du moteur. Le paquet reprend ainsi l'apparence de l'hôte. |
| `components.Spinner` | Depuis l'API de capacités 1.830, l'indicateur circulaire de chargement partagé du moteur. Les lecteurs d'écran l'ignorent sauf si tu passes un `label`, qui en fait une zone d'état. |
| `components.Tabs` | Depuis l'API de capacités 1.832, la barre d'onglets partagée du moteur. `variant="pill"` affiche une barre segmentée pour changer de vue. `variant="underline"` affiche des onglets textuels pour les sections d'un panneau ou d'une boîte de dialogue. Utilise les flèches, Début et Fin pour passer d'un onglet à l'autre. |
| `components.SearchInput` | Depuis l'API de capacités 1.832, le champ de recherche du moteur. Passe `value`, `onChange` et un `label` pour les lecteurs d'écran. Un bouton efface le texte, et la touche Échap efface d'abord le texte. `resultCount` affiche "4 found", `busy` affiche un indicateur de chargement, `size="compact"` tient dans les barres d'outils chargées, et `slashShortcut` permet de placer le focus sur le champ avec "/". |
| `components.showConfirmDialog` | Depuis l'API de capacités 1.830, la boîte de dialogue de confirmation du moteur. C'est la même fonction que `services.dialogs.showConfirmDialog`. |
| `components.Select` | Depuis l'API de capacités 1.831, le menu déroulant du moteur. Passe `value` (une chaîne ou `null`), `options` (`{ value, label, description?, icon?, group?, disabledReason? }`), `onChange(next)` et un `label`. `placeholder`, `disabled`, `id`, `title`, `aria-describedby`, `className`, `searchable` et `buttonRef` sont facultatifs. Sur ordinateur, il ouvre un menu flottant. Sur téléphone, il ouvre un panneau. La recherche apparaît à partir de huit options. Utilise ce composant à la place d'un `<select>` natif. |
| `components.Popover` | Depuis Capability API 1.836, la couche ancrée du moteur : passe `open`, `onClose`, `anchorRef` et le contenu ; facultativement, `side` (`top` / `bottom`), `align` (`start` / `center` / `end`), `gap`, `matchAnchorWidth`, `role`, `className` et `dismiss` (par exemple `{ outsideClick: false }`). Elle change de côté si la place manque, reste dans la fenêtre et se ferme avec Échap, une pression à l'extérieur ou le retour, en commençant par la couche du dessus : une fenêtre contextuelle dans une boîte de dialogue se ferme donc avant cette dernière. |
| `components.CharacterSelect` | Depuis Capability API 1.848, le sélecteur partagé de personnage et de persona du moteur (`kind` : `"character"` ou `"persona"`, `multiple`, `variant`, `value`, `onChange`, `exclude`, `allowNone` ; `variant: "controlled"` n'a pas de déclencheur et prend `open`, `onOpenChange`, `anchorRef`). Ouvre un menu flottant avec recherche sur ordinateur et un panneau inférieur sur téléphone, avec avatars et vignettes. |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | Depuis Capability API 1.848, les sélecteurs partagés avec recherche du moteur pour un ou plusieurs lorebooks (avec prise en charge de `"Add all"` par dossier et des ensembles de lorebooks enregistrés). |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow` | Depuis Capability API 1.848, les sélecteurs génériques avec recherche sous-jacents à `LorebookPickerField` / `LorebookListField`, pour toute liste d'éléments organisée par dossiers ou personnalisée. |
| `components.FloatingWindow` | Depuis Capability API 1.848, la fenêtre flottante partagée du moteur (`id`, `title`, `closeLabel`, `getDefaultLayout`, `children`), avec déplacement, redimensionnement, épinglage, verrouillage, bulle réduite et détachement. |
| `components.HelpTooltip` | Depuis Capability API 1.851, l'icône d'aide `?` du moteur (`text`, et facultativement `label`, `ariaLabel`, `side`, `wide`, `icon`). Le survol ou un appui affiche l'aide ; une seule reste ouverte à la fois. |
| `components.ContextMenu` | Depuis Capability API 1.859, le menu contextuel partagé du moteur, ouvert par un clic droit (`x`, `y`, `items`, `onClose`, et facultativement `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`, `targetDocument`). Reste dans la zone visible et prend en charge les séparateurs de section `dividerBefore`, la navigation au clavier et la disposition en panneau inférieur sur mobile. |
| `data.emojiCatalog` | Le module `lib/emoji-catalog.generated.ts`.                                                                                                                                             |
| `api`               | Le module `lib/api-client.ts` (`api`, `ApiError`, `getApiErrorMessage`, ...). Son `api.post` actualise aussi les messages d'un chat après qu'un coup ou un abandon dans un jeu au tour par tour a enregistré un résultat. |

Un package ne lit un membre qu'après l'avoir vérifié, par exemple
`const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`.
Pour télécharger des images, utilise `shouldUseIosImageShare()` afin de suivre les règles de la galerie pour chaque plateforme. Sur iPhone, prépare l'image avec `prepareImageSave(url, filename)` avant le geste d'enregistrement, puis appelle `savePreparedImageToDevice(prepared)` directement depuis ce geste. L'annulation du partage reste silencieuse et un échec n'est pas remplacé par un aperçu de téléchargement WebKit. Les autres plateformes utilisent `downloadUrlToDevice`. Ces fonctions enregistrent les images sur l'appareil du client, même si le serveur du moteur s'exécute dans Docker.
On ajoute seulement des membres à l'espace de noms. Chaque nouveau membre arrive avec une nouvelle version mineure de Capability API, et un package qui en a besoin exige cette version mineure. Les packages construits pour l'espace de noms exigent la version de Capability API qui l'a ajouté : un moteur plus ancien ne les installe donc jamais et garde la version qu'il a. Si un membre manque malgré tout, le package ne se rabat jamais sur une copie embarquée d'un service du moteur qui a un état : les stores `ui` et `chat` deviennent des copies en lecture seule qui n'écrivent jamais, et chaque autre membre signale que la fonctionnalité demande une version plus récente de Marinara Engine.

**Modules de l'hôte.** `modules[specifier]` est un espace de noms de module complet, y compris `default` quand la bibliothèque en a un. Dans le contrat client, `MARINARA_HOST_MODULE_IMPORTS` associe chaque slot public à la dépendance qu'il importe. La plupart gardent le même nom. Le slot stable `framer-motion` est associé à `framer-motion-v13` (un alias npm fixé exactement à Motion 13.5.1), tandis que le slot optionnel `motion/react` est associé à la dépendance principale `framer-motion` 14 du moteur. Les outils de package utilisent cette correspondance pour l'inventaire des exports comme pour les chemins TypeScript ; les noms des slots publics ne sont pas forcément des dépendances physiques. Les spécificateurs sont `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `@tanstack/react-query`, `zustand`, `zustand/middleware`, `sonner`, `zod`, `i18next`, `react-i18next`, `framer-motion`, `motion/react`, `tailwind-merge` et `clsx`. La build d'un package résout ces spécificateurs vers des shims qui lisent l'espace de noms. Le package s'affiche donc avec l'unique React du moteur et partage son cache React Query et ses notifications toast.

- Les packages n'affichent jamais de `<Toaster>` et ne créent jamais de `QueryClient`. Un `toast` de `sonner` s'affiche à la position des notifications toast choisie par l'utilisateur. Les valeurs par défaut des requêtes du moteur (`staleTime` de 30 secondes, une seule nouvelle tentative, pas de nouvelle récupération quand la fenêtre reprend le focus) s'appliquent sauf si une requête définit ses propres options, et une nouvelle clé de requête détenue par un package commence par l'identifiant du package.
- Un package garde sa propre instance i18next, issue de `i18next.createInstance()`, à l'intérieur de `<I18nextProvider>`. Il n'utilise jamais `initReactI18next`, `setI18n` ni `setDefaults`, qui remplaceraient l'instance du moteur. Les composants de l'hôte traduisent leurs propres libellés avec l'instance du moteur même à l'intérieur de ce dernier ; ce qu'un package leur passe comme enfants conserve celle du package.
- `lucide-react`, `chess.js`, `scheduler` et `@marinara-engine/shared` ne sont pas des modules de l'hôte ; les packages embarquent ce qu'ils en utilisent.
- Les packages sont construits pour ces versions majeures : `react` 19, `react-dom` 19, `@tanstack/react-query` 5, `zustand` 5, `sonner` 2, `zod` 3, `i18next` 26, `react-i18next` 17, `framer-motion` 13, `motion` 14 (le slot `motion/react`), `tailwind-merge` 3 et `clsx` 2. Remplacer la version majeure derrière un slot public existant exige une version **majeure** de Capability API. Ajouter un slot distinct est un changement additif : Capability API 1.377 ajoute `motion/react` sans modifier `framer-motion`. `scripts/regressions/marinara-host-namespace.regression.ts` fige la dépendance associée et la version majeure de chaque slot.
- Le moteur valide ses propres données avec Zod 4 natif. Les packages existants conservent Zod 3 grâce à la dépendance explicite
  de compatibilité `zod-v3`, à la fois dans l'emplacement client `zod` et dans les imports côté serveur des packages. Leurs enregistrements,
  valeurs par défaut et exports de modules existants sont ainsi préservés. L'alias contient le correctif de sécurité contrôlé pour
  les collections de taille bornée de `patches/zod@3.25.76.patch` ; il ne s'agit pas de Zod 3 sans modification. Ces anciens validateurs
  de packages conservent le comportement de Zod 3, à l'exception de cette correction de sécurité documentée. La mise à niveau du cœur
  ne leur applique pas les autres changements de validation de Zod 4.
- Les packages déjà installés gardent tout leur espace de noms Motion 13 et n'ont pas besoin d'être reconstruits. Un package qui choisit Motion 14 importe `motion/react` via le shim de l'hôte et déclare Capability API 1.377 ou une version plus récente. Les anciens hôtes rejettent cette déclaration plutôt que de remplacer discrètement Motion 14 par Motion 13. Garde une seule version dans chaque arbre d'animation : `AnimatePresence`, `MotionConfig`, `LayoutGroup`, les valeurs Motion et leurs consommateurs doivent venir du même slot. Les versions ont des contextes distincts ; aucun pont entre contextes n'est fourni. Les vues des packages montent leurs propres racines React, tandis que le `Modal` de l'hôte utilise des animations CSS. Ne compte pas sur une mise en page ou une présence partagées entre les versions.

**Champs de store que lisent les packages.** Les packages publiés lisent aujourd'hui ces champs. Le moteur les conserve tous, et en supprimer ou en renommer un demande une version majeure de Capability API (`MARINARA_HOST_STORE_FIELDS` les fige avec `Pick<>`) :

| Store       | Champs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`        | `achievementsEnabled`, `debugMode`, `includeReasoningInExports`, `enableStreaming`, `userStatus`, `enterToSendConvo`, `conversationCallVoiceVolume`, `conversationCallVoiceMuted`, `setConversationCallVoiceVolume`, `setConversationCallVoiceMuted`, `conversationTimeZone`, `noodleNavigation`, `setNoodleNavigation`, `noodleSelectedPersonaId`, `setNoodleSelectedPersonaId`, `reviewImagePromptsBeforeSend`, `musicPlayerEnabled`, `musicPlayerSource`, `sidebarOpen`, `setSidebarOpen`, `chatBackground`, `setChatBackground`, `characterDetailId`, `lorebookDetailId`, `presetDetailId`, `connectionDetailId`, `agentDetailId`, `toolDetailId`, `personaDetailId`, `regexDetailId`, `characterLibraryOpen`, `botBrowserOpen`, `gameAssetsBrowserOpen`, `modal`, `rightPanelOpen`, `closeModal`, `closeRightPanel`, `closeBotBrowser`, `closeAllDetails` |
| `chat`      | `activeChatId`, `activeChat`, `isStreaming`, `streamingChatId`, `abortControllers`, `reset`, `pendingSpatialTransitions`, `setPendingSpatialTransition`, `clearPendingSpatialTransition`, `setPendingSpatialTransitionStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `agent`     | `setYoutubePlay`, `setPackageActivity`, `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `sidecar`   | `modelDownloaded`, `modelDisplayName`, `fetchStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `dialog`    | `dialog`, `openDialog`, `closeDialog`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `gallery`   | `pinImage`, `pinVideo`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `encounter` | `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `gameState` | `current`, `setGameState`, `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `backfill`  | `resetBackfill`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**Stockage du navigateur détenu par le moteur.** Les packages peuvent lire ces clés, mais ne les écrivent ni ne les suppriment jamais : `marinara-engine-ui`, `marinara-engine-ui:host`, `marinara-active-chat-id`, `marinara-input-drafts` (stockage local et stockage de session), `marinara-pending-spatial-transitions`, `marinara-pinned-gallery-images` et `marinara_sidecar_prompted`. Ils n'ouvrent jamais la base de données IndexedDB `marinara-tts-audio-cache`. Pour changer un réglage, un package appelle l'action du store, par exemple `host.stores.ui.getState().setConversationCallVoiceMuted(true)`, et le moteur l'enregistre.

**Boîtes de dialogue de l'application.** Le moteur affiche ses boîtes de dialogue d'alerte, de confirmation, de saisie et de choix sur sa couche la plus haute, celle de la barre de commandes : une boîte de dialogue qu'ouvre un package s'affiche donc au-dessus de la superposition propre au package et prend le focus.

**Builds de packages antérieures à l'espace de noms.** Elles embarquent leur propre copie du store d'interface en version 74 et écrasent `marinara-engine-ui` avec les seuls réglages que connaît cette copie. Le moteur enregistre aussi chaque écriture dans une copie `marinara-engine-ui:host` réservée à l'hôte et, au chargement, ignore un blob enregistré plus ancien que sa propre version tant que cette copie est à la version actuelle. Le moteur définit toujours `globalThis.React` et `globalThis.ReactDOM` pour les bundles installés qui utilisent le runtime JSX classique.

### Capability API 1.7 : branches de chat

Capability API 1.7 ajoute des métadonnées de branche normalisées à `CapabilityChatRecord` :

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title` contient le nom de branche enregistré, sans espaces superflus. Les chats racines renvoient `null`. Les branches connues créées par le moteur exposent le chat parent direct, le message source de la bifurcation et le message enfant copié. Les branches vides utilisent des ancres de message null. Les anciennes branches, les métadonnées incorrectes et les chats frères de groupe importés sans relation connue renvoient des champs de filiation null ; le moteur ne déduit pas de relations historiques. L'exportation et l'importation génériques omettent les ID de parent et de message, car les ID changent d'une installation à l'autre. La suppression du parent ne modifie pas la filiation de l'enfant.

### Capability API 1.8 : expériences Game

Capability API 1.8 ajoute les expériences Game fournies par les packages, le contexte de prompt par tour de Game et les écritures de ressources.

Un package peut fournir un Game mode complet plutôt qu'un ajout au mode intégré. Il déclare l'emplacement `game-surface` et se choisit lors de la création d'une partie, dans le bloc Experiences de l'assistant de configuration. Le choix est enregistré sur la partie et reste fixe pendant toute sa durée : une expérience n'est jamais activée ou désactivée en cours de partie. Sa surface dessine son propre HUD, ses menus et ses combats sur la narration commune, puis déclare les systèmes intégrés qu'elle remplace. Tout élément non déclaré reste intégré ; une expérience ne désactive donc que ce qu'elle met réellement en oeuvre. Le champ facultatif `contributions.gameSurface.surfaceClass` nomme une classe appliquée par le moteur à la zone de jeu pendant le montage de la surface, ce qui permet à la feuille de style du package de modifier l'interface commune rendue hors de son propre élément.

Les packages dotés de l'autorisation `prompt-context` ajoutent du texte au prompt système de chaque tour de Game généré. Un package propriétaire d'un état actif peut ainsi maintenir la cohérence du modèle avec ce que voit le joueur. Une contribution peut aussi déclarer les systèmes intégrés qu'elle remplace ; le moteur cesse alors de demander au modèle de les piloter. Les contributions sont recueillies à chaque tour et ne sont jamais obligatoires : une contribution vide est ignorée ; si elle lève une erreur ou ne se termine pas dans le délai prévu, elle est journalisée puis ignorée sans affecter la génération.

La façade de ressources permet les écritures en plus des lectures. Le flux de configuration d'un package peut donc rechercher ou créer la Persona du joueur et son lorebook. Le stockage, la validation et l'identité restent sous le contrôle du moteur ; le contenu métier reste sous celui des packages.

### Capability API 1.10 : ressources de package

Capability API 1.10 ajoute la distribution générale des ressources statiques détenues par un package. Un manifeste peut déclarer `contributions.assets.paths`, une liste autorisée comportant jusqu'à 256 images (`png`/`webp`/`gif`/`jpg`/`jpeg`), fichiers JSON et, depuis 1.345, fichiers audio (`ogg`/`mp3`/`wav`) fournis dans le package. Le moteur les sert sous `/api/capability-packages/<id>/assets/<path>` avec la même chaîne de vérification que les icônes d'onglet : confinement du chemin, présence de l'empreinte dans `files[]`, liste autorisée de types de contenu passifs et nouvelle vérification de l'intégrité à chaque lecture. Le schéma refuse les types de documents actifs (SVG, HTML et scripts) ; chaque chemin déclaré doit être épinglé par une empreinte dans `files[]` ; et le fichier `manifest.json` interne au package ne peut jamais être servi, même s'il est déclaré. `contributions.assets` exige un manifeste `schemaVersion` 2 avec `capabilityApi` 1.10 ou plus récent ; un manifeste v1 ne peut pas le déclarer. Les ressources sont toujours revalidées : comme le bundle client, elles portent un `ETag` fort fondé sur l'empreinte du manifeste et répondent à une revalidation inchangée par `304 Not Modified`, sans corps. Un tileset n'est donc retéléchargé que lorsque ses octets changent vraiment. Les réponses ne sont volontairement jamais `immutable`, car la politique d'installation autorise la republication d'une même version avec d'autres octets et une URL portant un numéro de version n'est donc pas adressée par contenu. Une expérience `game-surface` peut ainsi fournir de véritables illustrations au lieu de les intégrer à son bundle client.

Un manifeste qui enfreint ces règles est refusé à l'installation avec l'un des messages suivants : "A declared package asset must be listed in the package file manifest", "contributions.assets requires schemaVersion 2 and capabilityApi 1.10 or newer", l'erreur d'extension du schéma pour un chemin d'un autre type de fichier, ou, pour les archives dont les noms ne diffèrent que par la casse et qui seraient confondus sur un système de fichiers insensible à la casse, "Package contains duplicate file" / "Package manifest declares files that collide on case-insensitive filesystems".

Chaque élément de capacité reçoit sa propre identité à cet effet : `capabilityProps.packageId` et `capabilityProps.packageVersion` arrivent avec `localization`. Un bundle construit donc ses URL de ressources sous la forme `/api/capability-packages/<packageId>/assets/<path>`, éventuellement avec `?v=<packageVersion>` pour qu'un changement de version invalide tout cache intermédiaire, sans récupérer à nouveau la liste des packages installés ni analyser sa propre URL d'importation.

### Capability API 1.11 : interface de combat des expériences

Capability API 1.11 ajoute des commandes de combat aux propriétés de capacité `game-surface`. `combatActive` devient vrai dès que l'interface de combat intégrée est montée, contrairement à `chatMeta.gameActiveState`, l'état narratif de la scène du GM, qui réagit plus tard et peut indiquer "combat" sans rencontre existante. `combatStyle` contient le style effectif (`classic`, `tactical` ou, depuis 1.878, `narrated`). Une partie `narrated` n'a pas d'interface de combat : `combatActive` y reste donc à false, et l'état de la scène du GM indique si un combat est en cours ; `requestCombat()` en lance un sans rencontre. `requestCombat()` demande au moteur de générer une rencontre par le même processus que le bouton manuel Start combat, sans boîte de confirmation puisque l'interface de l'expérience a déjà exprimé l'intention. Le processus de génération du moteur décide toujours du contenu de la rencontre. Un package ne peut volontairement pas fournir directement les combattants ou l'état du combat : le combat reste géré par le moteur.

`requestCombat()` garde une identité stable, reste silencieux sur le chemin du package et renvoie un code dont l'expérience tire son propre retour : `"started"`, ou un refus, `"combat-active"`, `"pending"` (une génération est déjà en cours), `"no-turn"` (le GM n'a encore écrit aucun tour) ou `"unavailable"` (session terminée ou rediffusion). `combatPending` et `combatError` reflètent l'avancement et l'échec de la génération pour qu'un package n'attende pas indéfiniment `combatActive` après un échec. Comme les ajouts de 1.7 et 1.8, mais à la différence de `contributions.assets` de 1.10, que les déclarations plus anciennes ne peuvent pas utiliser, ces propriétés sont remises à tous les packages `game-surface`, quel que soit le `capabilityApi` déclaré. Le numéro 1.11 indique seulement quand elles ont été ajoutées ; un package qui en dépend déclare 1.11 et les anciens moteurs le refusent proprement.

### Capability API 1.12 : événements spatiaux pour l'expérience propriétaire

Capability API 1.12 adresse aussi les événements de capacité spatiale au package de l'expérience propriétaire de la partie. `spatial_transition_committed`, `spatial_transition_rejected` et le signal non typé `spatial_context_refresh`, auparavant adressés uniquement à `hierarchical-maps` dans l'événement de fenêtre `marinara-capability-server-event`, sont désormais aussi distribués avec `packageId` défini sur le `gameExperienceId` du chat. Les charges diffèrent : un événement validé transporte `{ chatId, commandId, currentLocationId, definitionRevision, travel? }` ; un événement rejeté transporte `{ chatId, commandId, code?, message? }`, sans champ d'emplacement puisque le déplacement n'a pas eu lieu ; le signal d'actualisation transporte `data: null`. Une expérience qui a envoyé une commande de voyage avec l'argument `pendingSpatialTransition` de `sendMessage` peut donc confirmer ou effacer son trajet dès que l'hôte connaît le résultat, au lieu de le déduire de lectures ultérieures. La version 1.12 ferme aussi une lacune qui touchait World Maps : les transitions rejetées sur l'un des deux chemins HTTP silencieux, la validation avant diffusion du tour propriétaire pendant une génération ou la validation REST autonome, ne produisaient auparavant aucun événement. Les deux synthétisent désormais `spatial_transition_rejected`, uniquement sur une preuve définitive, soit un code d'erreur `spatial_*` autre que `already_applied`. Les échecs non concluants, comme une erreur réseau qui a peut-être perdu une validation réussie, émettent plutôt le signal non typé `spatial_context_refresh`, pour que les abonnés se resynchronisent avec le serveur au lieu de se fier à un résultat supposé. Un événement validé dont `travel.mode` vaut `"step_by_step"` et `complete: false` signifie que le trajet continue ; conserve l'état en attente jusqu'à l'événement final. Comme en 1.11, les événements sont distribués quel que soit le `capabilityApi` déclaré. Ne déclare 1.12 que si le package en dépend.

### Capability API 1.13 : repli temporaire de la narration

Capability API 1.13 ajoute `requestsCollapsedNarration` à la déclaration d'interface qu'un package `game-surface` transmet à `setExperienceChrome`. Tant que le drapeau est true, le panneau de narration du Game mode se replie sur sa poignée fine, afin qu'une expérience libère l'écran pour une cinématique ou une séquence en plein écran.

Ce drapeau est une DEMANDE, pas une préférence enregistrée. Le réglage de repli du joueur n'est jamais modifié et le drapeau n'est respecté que tant que l'expérience constitue la surface active. Retire le drapeau ou cesse d'être la surface active, et le panneau reprend le choix du joueur. C'est la garantie qu'il se rouvre toujours ensuite ; un package ne peut volontairement pas rendre le repli permanent.

Les règles de sécurité du moteur ont priorité. Le panneau s'ouvre de force lorsque la saisie de texte du joueur est affichée, y compris au tout début d'une scène avant tout segment. Cette saisie est le seul moyen de jouer un tour ; un package capable de la masquer pourrait bloquer définitivement le joueur. Le panneau peut en revanche se replier sur les contrôles d'avancement du segment : la poignée reste à l'écran et affiche son indicateur d'attention tant qu'il reste de la narration à lire, et lorsqu'une nouvelle tentative d'analyse de scène, de génération ou de génération de combat est en attente. Si le joueur ouvre manuellement le panneau pendant une demande, il reste ouvert jusqu'à la fin de celle-ci. Comme en 1.11 et 1.12, le champ est respecté quel que soit le `capabilityApi` déclaré. Le numéro 1.13 indique seulement quand il a été ajouté ; un package qui en dépend déclare donc 1.13.

### Capability API 1.14 : surfaces de suivi et cycle de vie des agents

Capability API 1.14 ajoute deux valeurs de `contributions.slots` pour les paquets d'agents Roleplay actifs et activés disposant d'un point d'entrée client :

- `roleplay-tracker` monte la vue `toolbar` du paquet dans le HUD Roleplay. Ses propriétés comprennent `chatId`, `chatMode`, `mobileCompact`, `toolbarButtonClass` de l'hôte, `onRerunTracker`, `trackerRetryBusy`, `lockMode` et `onToggleLockMode`. Les callbacks sont facultatifs : vérifie leur présence avant de les appeler.
- `chat-activity` (Capability API 1.820) monte la vue `activity` du package dans le panneau
  d'activité des agents du chat. Voir [Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity).
- `tracker-panel` monte la vue `tracker` dans le Tracker panel existant avec `chatId`, `chatMode` et `detached`. Réutilise cette surface au lieu d'ouvrir un second panneau. Les deux emplacements reçoivent aussi les propriétés habituelles d'identité et de localisation des capacités.

Les contributions de contexte restent enregistrées par `api.registerPromptContext` et nécessitent `prompt-context`. La requête expose maintenant `targetCharacterIds`, `personaId` et `placedAgentTypes`, facultatif pour la compatibilité. `placedAgentTypes` indique au contributeur quelles sections de données d'agents le preset a déjà placées, pour qu'il évite de dupliquer son contexte. L'hôte conserve l'identité du paquet de chaque contribution dans `packageBlocks` pour placer son texte dans la section d'agent correspondante. Un texte destiné à un public particulier doit respecter les identifiants de personnages cibles reçus. Depuis Capability API 1.849, `api.registerPromptContext(contributor, { timeoutMs })` peut demander un délai plus long que les 2 s par défaut, jusqu'à 5 s (voir [Capability API 1.849](#capability-api-1849-lorebook-management-for-packages)). Depuis 1.849, la requête transporte aussi `regenerateMessageId` lors d'une régénération ou d'un swipe : le message en cours de remplacement. L'analyse de lorebook propre au moteur l'écarte ainsi que tout ce qui le suit ; un contributeur qui lit le chat doit donc en faire autant. Elle transporte également `currentLocation` (`locationId`, fil d'Ariane `path`, `lorebookEntryIds` liés) lorsque World Maps est ajouté au chat et que sa carte appartient au mode du chat. Un package qui revendique des lorebooks doit injecter lui-même ces entrées liées : une revendication les ignore aussi dans l'analyse du moteur. L'aperçu en direct de Peek prompt et l'exécution à blanc appellent également les contributeurs, avec `preview: true` : renvoie le même texte, mais n'enregistre rien.

Un point d'entrée serveur peut aussi enregistrer son service de cycle de vie de post-traitement via `api.registerService("agent-runtime:<package-id>", service)`. La permission `agent-runtime` est requise ; enregistrer un autre identifiant de paquet est refusé. Les hooks facultatifs sont :

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext` s'exécute avant le post-traitement ; son résultat non nul appartient à l'agent et entre dans son prompt comme contexte d'exécution sérialisé. `finalizeResult` reçoit cette valeur et le résultat généré, puis renvoie un `AgentResult`. La génération et les relances manuelles attendent la finalisation avant de publier. Chaque hook asynchrone a deux secondes : une préparation ratée est journalisée et ignorée ; une finalisation ratée transforme le résultat en échec sans appliquer une sortie non validée. Ce sont de courts hooks de l'hôte, pas un emplacement pour un autre appel lent au modèle.

Ces ajouts n'ont pas de contrôle de version 1.14 par champ. Un paquet peut détecter les propriétés facultatives et fonctionner avec moins de possibilités sur un ancien moteur ; s'il exige ces surfaces, leur placement ou ce cycle de vie, il doit déclarer `capabilityApi: { major: 1, minor: 14 }` dans son manifeste v2 pour qu'un ancien moteur refuse proprement l'installation.

### Capability API 1.15 : configuration actuelle des embeddings

`api.runtime.resolveEmbeddings()` renvoie un nouveau `Promise<CapabilityEmbeddingHost>` utilisant la configuration actuelle de connexion de l'agent du paquet. Appelle-le au début de chaque opération d'embeddings au lieu de conserver `api.runtime.embeddings`, un instantané de l'activation qui ne suit pas les changements ultérieurs sans réactivation.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

L'hôte renvoyé possède `spaceId`, `label` et `embed(texts, signal?, inputType?)` (voir Capability API 1.68 pour le type d'entrée). Il utilise la source configurée et se replie sur le générateur local MiniLM intégré si aucune source n'est disponible ou si la résolution de configuration échoue. `embed` peut renvoyer `null` ; les lots vides, plus de 128 textes ou plus de 200 000 caractères cumulés sont refusés. Un nouvel hôte ne recalcule pas les vecteurs existants : le paquet doit traiter un changement de `spaceId` avant de comparer les nouveaux vecteurs aux anciens.

Les moteurs actuels exposent cette méthode quelle que soit la version d'API déclarée. Déclare API 1.15 si le suivi des changements de connexion est nécessaire. Pour accepter les anciens moteurs, tu peux vérifier `typeof api.runtime.resolveEmbeddings === "function"` et utiliser sinon `api.runtime.embeddings`, avec sa limite à l'état d'activation.

### Capability API 1.16 : verbes du Game Master déclarés par un package

Capability API 1.16 permet à un package Experience de déclarer une courte liste fermée d'actions nommées du Game Master, les verbes, qu'Engine affiche dans le rappel de format du GM, retrouve dans la narration terminée et exécute pour le compte du package. Aucun code serveur du package ne s'exécute pour cela : une Experience `game-surface` qui n'a que des points d'entrée `agents` et `client` peut quand même laisser le GM changer son monde dans la prose.

Toute la fonctionnalité est implémentée : le schéma, les règles de noms réservés et de propriété des clés, le lecteur de table, le rendu dans le prompt et l'exécuteur. Un package qui fournit une table et détient `chat-write` voit ses verbes affichés dans le rappel du GM à chaque tour Game d'un chat qui lui est lié, et exécutés quand le GM en utilise un. Un chat lié à aucun package, ou à un package qui ne déclare aucune table, résout zéro verbe, et son tour est identique octet pour octet à un tour d'avant cette fonctionnalité.

Un package déclare sa table sous le nom `gm-verbs.json`, listée dans `contributions.assets.paths` et fixée par hash dans `files[]` comme toute autre ressource. La découverte passe par ce nom de fichier réservé, ce qui est une nouvelle convention : le moteur trouve tous les autres fichiers du pipeline des packages à partir d'un chemin déclaré dans le manifeste (`entrypoints`, chemins d'icônes, chemins de ressources), et non d'après leur contenu. Servir la table comme une ressource a deux conséquences. Premièrement, si un fichier est livré dans `files[]` mais absent de `contributions.assets.paths`, aucun problème n'est signalé. L'installation et la compilation du catalogue réussissent, et le package n'a aucun verbe, sans diagnostic nulle part. Deuxièmement, une ressource déclarée est servie sans protection sur `/api/capability-packages/<id>/assets/gm-verbs.json`, car la route des ressources n'a aucun contrôle d'accès privilégié : une table de verbes ne doit donc jamais contenir quoi que ce soit de sensible. Comme en 1.11 à 1.13, aucune déclaration de version n'est requise : un Engine plus ancien voit une ressource JSON ordinaire et l'ignore, si bien qu'un package peut livrer une table et rester installable sur les anciens Engines. Ne déclare `capabilityApi` 1.16 que si ton package _exige_ que les verbes s'exécutent, car tous les Engines antérieurs à 1.16 refusent alors l'installation.

Le document est `{ "schemaVersion": 1, "verbs": [ … ] }`, avec un à seize verbes. Chaque verbe est strict : le moteur refuse un verbe qui contient une clé inconnue au lieu d'ignorer cette clé. Les champs inconnus à côté de `schemaVersion` et `verbs` sont traités différemment à deux endroits, volontairement : la lecture propre à Engine les retire, si bien qu'une table écrite pour un Engine plus récent fournit quand même les verbes que celui-ci comprend, tandis que le schéma de document partagé, celui qu'un outil de création utiliserait pour valider, est strict et les refuse. Valider ta table avec ce schéma est donc plus strict qu'Engine à l'exécution, ce qui est utile pendant que tu écris une table :

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

Un nom de verbe suit `[a-z][a-z0-9_]*`, compte au plus 32 caractères et ne peut pas être l'une des balises entre crochets du GM propres à Engine. Cette vérification ignore la casse, car le rappel écrit `[Note:` et `[Book:` avec une majuscule alors que l'expression régulière d'analyse livrée est insensible à la casse : un verbe `note` en minuscules prendrait la place de la balise du journal. L'ensemble réservé est dérivé de toutes les balises que les rappels du GM et de l'équipe peuvent produire dans toutes leurs branches, et de toutes les balises que les cinq analyseurs de narration d'Engine retrouvent dans un tour terminé : l'analyseur de balises et le formateur de narration du client, l'éditeur de segments du serveur, l'analyseur de scènes du sidecar et la réécriture des dialogues de la route de génération. Les analyseurs reconnaissent plus de balises que les rappels n'en produisent, notamment les balises de dialogue `main`, `side`, `extra`, `action`, `thought` et `whisper`, ainsi que le couple QTE `qte_bonus` / `qte_result`, que seul le formateur de narration reconnaît. Ces balises reconnues uniquement par les analyseurs expliquent pourquoi un test de régression vérifie l'ensemble réservé : un verbe nommé `whisper` ferait retirer `[whisper:Tam]` d'une ligne de dialogue avant l'enregistrement du tour, et la ligne cesserait pour de bon d'être une ligne de dialogue. Le test de régression vérifie aussi le code qui extrait les noms : chaque analyseur qui fournit un nom qu'aucun autre ne fournit (les `party-chat` / `party-turn` de l'analyseur de balises, le couple QTE du formateur) doit continuer à le fournir, si une source cesse d'être analysée, la compilation échoue au lieu de laisser l'ensemble réservé se réduire sans avertissement ; les trois analyseurs qui n'apportent rien d'unique sont balayés quand même, pour qu'une balise qui apparaîtrait d'abord dans l'un d'eux soit tout de même détectée. Le test ne garantit pas que l'ensemble est complet : une balise intégrée ajoutée dans un fichier hors de l'ensemble balayé, ou écrite sous une forme que l'extracteur ne sait pas lire, passerait encore inaperçue ; ajoute donc chaque nouvel analyseur aux fichiers parcourus. Des mots d'apparence ordinaire sont réservés pour la même raison (`action`, `state`, `status` et `note` sont tous des balises intégrées) : un refus sur un nom de verbe banal vient donc généralement de cette règle plutôt que d'une faute de frappe. La `description` tient sur une ligne de 1 à 200 caractères, sans crochets ni sauts de ligne, car elle est reproduite telle quelle dans la ligne du verbe, dans le bloc `COMMANDS:` du rappel. "Saut de ligne" a ici un sens plus large que CR et LF : il inclut `U+0085`, `U+2028` et `U+2029`, qui terminent une ligne pour tout ce qui relit le bloc, et la description est aussi refusée si elle contient des caractères de contrôle C0 ou DEL (une tabulation étant le cas le plus probable), car ils changent la disposition du bloc sans terminer une ligne. La description est copiée telle quelle dans le bloc, mais le traitement des macros du rappel s'y applique encore : tout le rappel est développé par les macros avant l'envoi, si bien que `{{…}}` dans une description est développé au lieu d'être affiché, y compris les macros qui _écrivent_ des variables de chat, comme `{{setvar::…}}`. Cela ne donne pas plus d'accès que la permission `chat-write` n'en accorde déjà à un package, mais il est facile de le faire par accident : garde les accolades de macro hors d'une description, sauf si tu les veux vraiment. Un verbe prend jusqu'à six arguments, chacun de la forme `{ name, type, enum?, maxLength?, optional? }`, nommés selon `[a-z][a-zA-Z0-9_]*` sur 32 caractères au plus, une règle volontairement plus large que celle des noms de verbe, qui n'admet aucune majuscule, car un nom d'argument est une clé JSON et non une balise entre crochets. Seul un argument de type chaîne peut porter un `enum` (de 1 à 16 valeurs, qui doivent être distinctes : une valeur répétée n'ajoute rien à un ensemble et elle est refusée comme tout autre doublon dans une table de verbes) ; un argument de type chaîne _sans_ enum doit déclarer `maxLength` (de 1 à 500), car l'analyseur de l'exécuteur n'a pas de limite de longueur propre et un argument de texte libre sans limite pourrait transmettre tout un fragment de narration au package ; enfin, un argument qui porte à la fois un `enum` et un `maxLength` est refusé, car l'enum borne déjà la valeur. Les charges utiles sont du JSON plat sur une seule ligne (un `}` imbriqué termine trop tôt la correspondance de la balise), et une seule occurrence par nom de verbe et par message est analysée : un verbe répété dans une même narration n'est appliqué qu'une fois.

Tu n'as rien de tout cela à préciser dans la description. La ligne du rappel est construite à partir de la table analysée : chaque verbe s'affiche sous forme de charge utile schématique, puis la description, puis un exemple à copier :

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

La charge utile schématique indique au GM les valeurs autorisées. Elle montre chaque argument dans l'ordre de déclaration, les arguments facultatifs marqués `"name"?:` hors de la chaîne JSON, un enum sous forme d'alternative complète, une chaîne sans enum avec sa longueur maximale, et un nombre ou un booléen sans guillemets, puisque le validateur refuse `"3"` pour un nombre au lieu de le convertir. L'exemple n'est qu'une instance concrète et ne peut jamais montrer qu'une seule valeur d'enum, et c'est pourquoi il n'enseigne pas les valeurs autorisées au GM : un GM qui n'a reçu que `{"word":"fair"}` écrit "sunny", le validateur refuse un mot qu'on ne lui a jamais montré, et ce refus est invisible, car la balise est retirée dès que le nom correspond et non quand la validation réussit : la narration paraît normale et le monde ne change pas. Tirer le schéma et l'exemple de la même table analysée est aussi ce qui les empêche de diverger : une description ne peut pas promettre une valeur que le validateur refuse, parce que la description ne liste pas les valeurs. Consacre les 200 caractères à _quand_ utiliser le verbe, pas à répéter ses arguments.

Chaque verbe inutilisable est écarté séparément. Un verbe que cet Engine ne peut pas utiliser (un `effect` plus récent, une forme qu'il ne sait pas représenter, ou une déclaration qu'il refuse d'emblée, comme un nom réservé ou une clé qui n'appartient pas au package) est écarté seul, avec une ligne de log, tandis que chaque verbe qu'il comprend continue de fonctionner : c'est la règle que `parseCapabilityCatalogWithCompat` applique déjà aux entrées du catalogue. Un verbe refusé échoue donc sans erreur : lis la ligne de log si un verbe que tu as déclaré n'apparaît jamais. Un document inutilisable dans son ensemble (un `schemaVersion` que cet Engine ne connaît pas, un tableau `verbs` vide, autre chose qu'un objet) produit une table vide et une seule ligne de log. La table est aussi refusée d'après son `files[].bytes` _déclaré_, au-delà de 64 KB, avant même d'être lue, puisque `files[]` admet jusqu'à 100 MB et que rien d'autre ne plafonne une ressource avant sa lecture. Aucun de ces échecs ne change le tour.

Un verbe qui déclare `metadataKey` est un **verbe d'état** : ses arguments sont écrits en bloc sous cette clé dans la ligne de métadonnées du chat, et le package voit le changement à travers les propriétés qu'il reçoit déjà. Un verbe sans `metadataKey` est un **verbe d'événement** : il est livré immédiatement au package sous forme d'événement client de capacité. Rien n'est enregistré, mis en attente, rejoué ni confirmé. `metadataKey` est refusé sur un verbe d'événement, pour qu'un tel verbe ne puisse pas revendiquer une clé qu'il n'écrit jamais, et obligatoire sur un verbe d'état.

Les verbes d'état et d'événement se comportent différemment : apprends ces différences avant d'en choisir un. Une écriture d'état est durable et ne revient jamais en arrière : passer à un autre swipe du tour, modifier le tour ou le supprimer laisse la valeur en place, et le symptôme visible est que c'est le dernier swipe _généré_ qui l'emporte, et non le dernier swipe _affiché_ : la narration et le monde peuvent donc se contredire pendant une session sans que rien ne corrige l'écart. Un événement n'est pas du tout enregistré. Il s'agit d'une trame envoyée une seule fois de façon synchrone, qui est perdue sans message, si le tour est interrompu, si l'onglet est fermé ou rechargé pendant le streaming, si l'envoi arrive avant le premier montage du package, si le joueur a quitté ce chat, et tant que le package est encore en cours de chargement. Rien ne le renvoie. En échange, l'effet d'un événement revient en arrière avec l'histoire quand le package le conserve dans un endroit qu'un retour en arrière reconstruit, ce qu'un verbe d'état ne peut pas faire : une ligne de métadonnées de chat ne revient pas en arrière. Un événement peut aussi être appliqué à l'état courant puis perdu sans laisser de trace lors d'un rechargement forcé avant la prochaine sauvegarde du package.

Les deux types de verbes refusent donc les changements relatifs par conception. Un verbe d'état ne peut pas exprimer "ajouter cinq pièces d'or", par construction, puisque l'écriture remplace la valeur par une valeur absolue. Un verbe d'_événement_ relatif est refusé par principe, car régénérer un tour crée un nouvel indice de swipe et ne reporte pas les marques du swipe précédent : un verbe relatif s'accumulerait donc une fois par swipe généré. Dédupliquer sur `chatId:messageId:swipeIndex` protège contre un renvoi, que ce canal ne fait de toute façon pas, et ne protège pas contre la régénération, qui, elle, aura lieu. Un verbe peut être appliqué deux fois sans risque uniquement parce qu'il définit des valeurs absolues, et non parce que les opérations appliquées sont enregistrées. Si tu as besoin d'un changement relatif, reformule-le pour définir une valeur absolue par message.

Sur un tour qui porte les deux types, l'envoi synchrone de l'événement atteint le package _avant_ que le rechargement asynchrone du verbe d'état n'aboutisse. Un gestionnaire d'événement ne doit pas lire l'effet d'un verbe d'état du même tour en s'attendant à voir la nouvelle valeur.

Le refus d'un package a un sens différent selon le type de verbe, et c'est voulu. Engine ne valide que la forme (noms et types des arguments, appartenance aux enums, plafonds des chaînes), car seul le package connaît le sens des valeurs : un nom de PNJ ne peut pas être énuméré au moment de la déclaration quand le monde est compilé pour chaque chat. Pour un verbe d'état, le refus propre au package n'est donc qu'_indicatif_, puisque la ligne de métadonnées est déjà enregistrée au moment où le package la voit. Pour un verbe d'événement, le même refus est _contraignant_ : rien n'a été enregistré côté Engine, si bien qu'un package qui rejette un nom inconnu l'a réellement rejeté.

Le `metadataKey` d'un verbe d'état doit être une clé que le package déclarant a le droit d'écrire, selon trois règles. La clé commence par l'identifiant du package normalisé en camel case (`hierarchical-maps` → `hierarchicalMaps`) ; elle continue par un suffixe non vide qui commence à une frontière de majuscule, ce qui empêche le préfixe d'un package de correspondre à l'espace de noms d'un autre ; et ni l'identifiant normalisé ni la clé ne doivent être un espace de noms de métadonnées appartenant à Engine, ni en prolonger un à une frontière de majuscule. Cette liste d'espaces de noms est construite à partir de toutes les clés de premier niveau de `ChatMetadata`, des constantes de clés de métadonnées propres à Engine, et des clés couvertes uniquement par la signature d'index de l'interface et non déclarées : `encounterActive`, `internalAssistant`, `imageGenConnectionId` et le reste des métadonnées de chat non déclarées d'Engine, que les deux premières sources ne voient pas du tout. Trouver ce troisième groupe demande sept sources, car Engine écrit et lit les métadonnées de chat sous plusieurs formes : l'objet que passe un appel `patchMetadata`/`updateMetadata`, l'objet qu'un callback de mise à jour _renvoie_ (une forme presque aussi fréquente que la première), la mutation `useUpdateChatMetadata()` propre au client et sa propriété `onMetadataChange` (qui ne touchent jamais `patchMetadata`), les appels directs `PATCH /chats/:id/metadata` du client (qui contournent aussi ce hook : la surface Game écrit ainsi ses clés de combat, de scène et de narration), les lectures de propriétés `chatMetadata.key` et `chat.metadata.key`, les lectures sur un résultat de `parseChatMetadata(…)` (la forme qu'Engine utilise le plus, et la seule qui révèle des clés comme `scenario`) et, enfin, la liste des clés de métadonnées par chat qu'Engine tient déjà à la main pour les profils de réglages de chat, où se trouvent les clés écrites et lues uniquement par l'intermédiaire d'autres fonctions.

Un test de régression vérifie tout cela, y compris le code qui extrait les clés. L'analyse ne couvre volontairement pas deux cas. Premièrement, une écriture qui reçoit une variable ou la valeur de retour d'un auxiliaire (`patchMetadata(id, hydratedMeta)`, ou la même forme sur la route des métadonnées) enregistre des clés qu'aucun balayage statique ne peut lire ; il existe aujourd'hui vingt appels de ce type et la régression fixe ce nombre : un vingt-et-unième fait échouer la compilation jusqu'à ce que quelqu'un le lise à la main. Deuxièmement, une lecture qui a lieu _à l'intérieur_ d'une fonction auxiliaire, à partir d'un paramètre, traverse plusieurs fonctions et ne peut donc pas être repérée par l'analyse des lectures. C'est le cas de `spatialContext`, écrit dans les métadonnées du chat par le client propre au package `hierarchical-maps`, qui est livré depuis le dépôt Agents et non depuis celui-ci, puis relu ici à travers un auxiliaire et une analyse locale au fichier. C'est ce second angle mort que comble la liste tenue à la main, et c'est pourquoi l'une des sept sources est une liste tenue à la main plutôt qu'une analyse automatique. Le code qui construit la liste documente ce qu'il ne peut pas détecter. Une entrée de la liste, `persona`, a été ajoutée à la main et aucune source ne la produit aujourd'hui. La troisième règle refuse délibérément les clés d'état de certains packages entiers : `conversation-calls` se normalise en `conversationCalls`, et `conversationCalls` + `Enabled` est une clé existante d'Engine, si bien que ce package ne peut pas posséder de clés de métadonnées de chat sous son propre identifiant ; `noodle` et `background` sont dans la même situation, `background` parce que `background` est à lui seul une clé de métadonnées de chat d'Engine. Un tel package peut toujours déclarer des verbes d'événement, qui ne possèdent aucune clé. Les clés sont plates et de premier niveau parce que c'est la forme que le réconciliateur d'un package lit déjà.

Les verbes ne s'exécutent que pour un package qui déclare `chat-write`, est installé et prêt. Cette permission contrôle aussi les écritures via l'API de persistance du package : messages, métadonnées du chat, événements de roleplay et instantanés spatiaux. `chat-read` contrôle la lecture des chats, messages, états du jeu et instantanés spatiaux. Les mêmes contrôles s'appliquent dans les transactions de persistance et les verrous de chat ; le droit d'écriture ne donne pas implicitement le droit de lecture. Les appels de persistance propres à Engine restent de confiance.

Après installation, la vue détaillée de **Agent organizer** (organisateur d’agents) affiche les permissions déclarées par la version installée. Si la version du catalogue demande d'autres permissions, elle les affiche séparément. Installer ou mettre à jour du code exige toujours l'approbation existante liée à cette version et à cette somme de contrôle exactes ; les commandes du modèle ne demandent pas une approbation séparée à chaque tour.

Ce sont des contrôles d'API, pas un environnement JavaScript isolé. Les permissions de réseau, de stockage et d'interface sont des déclarations d'accès. Le code du package côté navigateur et serveur reste du code de confiance et peut accéder à son environnement hôte ; installe uniquement des packages auxquels tu fais confiance. Le moteur vérifie que le package est prêt, et pas seulement que ses fichiers peuvent être servis : une mise à jour laissant le package en `restart-required` suspend la résolution de ses verbes jusqu'au redémarrage d'Engine.

### Capability API 1.17 : préparer une Experience avant son premier tour

Un package `game-surface` peut déclarer `contributions.gameSurface.prepareBeforeStart: true` avec la version 2 du schéma et Capability API 1.17. Engine monte cette surface lorsque la partie est prête, avant d'activer **Start game** (démarrer la partie). Les parties classiques et les packages sans cet indicateur conservent leur déroulement de démarrage habituel.

La surface principale qui active cette option reçoit deux propriétés supplémentaires :

- `startup: boolean` reste à true jusqu'à ce que le joueur termine l'introduction d'Engine avec **Continue** (continuer). Suspends la simulation du monde et les actions du joueur pendant ce temps.
- `setStartupReady(context: string | null): void` signale l'état de préparation. Envoie `null` pendant le chargement, l'enregistrement ou la récupération après un échec. N'envoie une chaîne qu'une fois le monde réel enregistré durablement et utilisable ; une chaîne vide autorise le démarrage sans contexte supplémentaire.

L'hôte bloque **Start game**, sa confirmation de préparation des widgets et les nouvelles tentatives du premier tour jusqu'à réception d'une chaîne signalant que tout est prêt. Pendant le blocage, l'interface de chargement et d'échec avec nouvelle tentative du package reste visible. Une fois prêt, le package est masqué derrière l'introduction habituelle d'Engine. **Continue** ouvre la surface ordinaire, qui peut être remontée : rends la préparation du monde idempotente et restaure l'état enregistré au lieu de le générer à nouveau. Revenir dans une partie dont l'introduction est déjà terminée ne répète pas la préparation initiale.

Le contexte d'ouverture est limité à **8 000 caractères**. Un contexte invalide ou trop long maintient le démarrage bloqué et affiche une erreur ; l'hôte ne tronque pas les faits du monde. Fournis une description compacte du lieu de départ préparé et des personnages qui s'y trouvent réellement. Engine ajoute ce texte à son `generationGuide` existant du premier tour avec la source `game_start`, afin que l'ouverture utilise le monde effectivement préparé. Cela n'enregistre pas de contexte pour les tours suivants ; continue d'utiliser la contribution habituelle du package au prompt ou son contexte de génération de tour.

Les fonctions de rappel de disponibilité appartiennent au chat, à la partie et au package montés. Les rappels tardifs d'un autre périmètre sont ignorés. Un échec du module ou de l'environnement d'exécution bloque le démarrage au lieu de considérer l'absence de contexte du monde comme une réussite. Après un rechargement, le package doit signaler sa disponibilité à partir de son monde enregistré. Le fournisseur de contexte du prompt côté serveur reste en lecture seule et soumis à son délai court ; ne l'utilise ni pour générer le monde ni comme barrière de démarrage prolongée.

### Capability API 1.19 : outils fournis par les packages

Capability API 1.16 permet à un package d'agir sur ce que le modèle _dit_. Capability API 1.19 lui permet de proposer quelque chose que le modèle peut _appeler_. Un package doté de la nouvelle permission `tools` enregistre un outil nommé depuis son point d'entrée serveur. Engine le propose avec les outils intégrés à chaque tour de chaque chat hors des salons multijoueurs hébergés, valide l'appel avec le JSON Schema du package et transmet les arguments à son gestionnaire.

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

Ce sont des appels d'outils plutôt qu'un format de réponse, et c'est voulu. Un format de réponse contrôle toute la réponse : la narration devrait alors être un champ dans un objet JSON et ne pourrait pas arriver en streaming. Un appel d'outil arrive à côté de la narration sans la modifier : le modèle écrit son tour normalement et appelle l'outil au passage. Le package reçoit aussi des arguments que le fournisseur lui-même a contraints au schéma, au lieu de les extraire de la narration terminée en comptant sur le modèle pour respecter un format.

C'est surtout pour les enums que cela compte. Un package qui connaît les douze lieux de son monde peut inscrire ces douze chaînes dans le schéma, et un appel qui en nomme un treizième est refusé avant que le gestionnaire ne le voie. Les refus réutilisent le validateur d'arguments d'outils propre à Engine, qui nomme les valeurs qui auraient fonctionné : le modèle reçoit ainsi une indication exploitable plutôt que "must be equal to one of the allowed values". Ce que renvoie le gestionnaire est montré au modèle comme résultat de l'outil.

Avant d'écrire un outil, retiens ces règles :

- Les noms reçoivent l'espace de noms `<packageId>_<name>`, avec `-` aplati en `_` : le `set_time` de `world-clock` parvient donc au modèle sous le nom `world_clock_set_time`. Un nom qualifié déjà pris par un autre package est refusé. Les outils intégrés et les outils personnalisés activés restent propriétaires des noms en conflit ; la définition du package est omise et c'est le gestionnaire intégré ou personnalisé qui s'exécute. Les noms qualifiés doivent respecter la limite des fournisseurs de **64 caractères**. La résolution passe d'abord par les outils intégrés, puis personnalisés, puis ceux des packages, aussi bien dans les définitions montrées au modèle que dans l'exécuteur : le propriétaire d'un nom est donc toujours celui qui exécute l'appel.
- Les outils du package sont toujours joints tant qu'il est actif. Il n'existe pas de second interrupteur par chat comme pour les outils intégrés : déclarer la permission et enregistrer l'outil suffit à le joindre. Le fournisseur choisi doit prendre en charge les appels d'outils natifs.
- Le schéma des paramètres est copié et compilé lors de l'enregistrement. Si Engine ne peut pas le compiler, l'activation échoue, ce qui rend le problème visible pendant le développement plutôt qu'au milieu d'un tour.
- Un gestionnaire qui lève une exception est signalé au modèle comme un appel d'outil en échec et journalisé ; son message n'est pas transmis. Un gestionnaire qui n'a pas abouti en **10 secondes** est abandonné de la même façon : il continue de tourner, mais le tour cesse de l'attendre.
- Les résultats doivent être sérialisables sur au plus **64 KiB**. Un résultat plus gros ou non sérialisable fait échouer l'appel au lieu de remplir le contexte du modèle. Les descriptions et résultats sont du contenu de package considéré comme fiable. Vérifie `chatId` avant de lire ou modifier les données d'un chat.
- Chaque définition est sérialisée dans la requête au fournisseur à chaque tour et comptée dans l'ajustement du contexte. Les limites sont **16 outils par package**, **64 pour tous les packages**, **512 caractères** par description et **8 KiB** par schéma. Les dépasser lève une erreur qui fait échouer l'activation. Réenregistrer un nom appartenant au package remplace l'outil sans prendre de place supplémentaire.
- Le contexte d'activation cesse de fonctionner après son démontage. Un package qui conserve `api` et appelle `registerTool` depuis un callback ultérieur est refusé : une ancienne exécution ne peut ni enregistrer des outils ni remplacer ceux d'une nouvelle activation.
- Désactiver, mettre à jour ou supprimer un package libère ses outils : un outil n'est donc jamais proposé à un modèle alors que son package n'est plus là pour y répondre. Les outils sont retirés avant d'attendre le nettoyage du package, dont chaque callback dispose d'un délai de 8 secondes.

Ces délais limitent uniquement l'attente asynchrone. Les packages s'exécutent comme du code de confiance dans le processus serveur ; un minuteur ne peut pas interrompre un traitement synchrone qui bloque la boucle d'événements. Une annulation forcée nécessiterait un worker ou un processus séparé, ce que cette API ne fournit pas.

`api.registerTool` n'existe que sur les Engines qui prennent en charge 1.19. Un package qui en dépend doit déclarer `capabilityApi` 1.19 et refuse de s'installer sur une version antérieure.

## Énoncés de décision et modèle de décision

Le **Decision model** (Modèle de décision) de l'utilisateur répond aux énoncés oui/non et à choix sur le chat récent. Consulte [Modèles de décision](../connections/decision-models.md) pour son rôle et sa configuration.

Un modèle de prompt d'agent livré par un package peut utiliser des énoncés de décision exactement comme le fait l'agent personnalisé d'un utilisateur : `{{#if decision:"..."}}` et `{{#if decision_choice:"..." == "..."}}`. Engine les trouve dans le modèle, les pose avant l'exécution de l'agent (après la réponse, pour un agent de post-traitement) et résout le modèle avec les réponses. Aucune version de capability API n'entre en jeu. Consulte [Prompts conditionnels](../prompts/conditional-prompts.md#asking-the-decision-model) pour la syntaxe et les conseils de formulation, et [Créer des agents personnalisés](../agents/custom-agents.md#decision-statements-in-the-agents-prompt) pour la façon dont les phases d'agent les lisent.

Le code serveur d'un package peut aussi poser au modèle de décision configuré par l'utilisateur des questions oui/non et à choix, en nombre limité, sur un contexte fourni par le package, via `api.runtime.decisions.evaluate(...)`. Il utilise le même modèle de décision que les questions d'activation des agents et les conditions de prompt (un modèle local géré ou une connexion de décision) et n'expose jamais de clés ni d'éléments internes d'Engine. `decisions` est facultatif et ne demande ni API de capacités plus récente ni permission : vérifie `typeof api.runtime.decisions?.evaluate === "function"` et prévois un repli sur les anciens moteurs.

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages` est le contexte propre au package, du plus ancien au plus récent (200 messages et 200 000 caractères au maximum ; le `name` d'un message compte 100 caractères au maximum). Les messages les plus anciens sont écartés pour tenir dans le modèle.
- Chaque `question` compte 500 caractères au maximum ; les identifiants doivent être uniques. Une question à choix a au moins deux `options`, et sa réponse est l'une d'elles ou `"none of these"`.
- Une requête peut demander au plus autant de réponses que la limite **Decision statements per turn** (énoncés de décision par tour) de l'utilisateur ; chaque option d'une question à choix compte une fois, plus un. Une requête invalide lève une `TypeError`.
- `answers` contient la probabilité de oui pour chaque question oui/non, et une question absente n'a pas reçu de réponse. Compare-la à `threshold`, le point de fonctionnement propre au modèle : les probabilités ne sont pas comparables d'un modèle de décision à l'autre.

Conçois chaque usage pour quelqu'un sans modèle de décision. Un énoncé sans réponse vaut non : la branche `{{else}}`, ou rien, doit fournir un comportement par défaut raisonnable. Écris pour un modèle de décision en général, sans exiger Jev : les modèles de chat locaux et les autres backends compatibles emploient la même syntaxe, mais peuvent répondre différemment. Consulte [Seuils](../connections/decision-models.md#thresholds) et [Limites et coût](../prompts/conditional-prompts.md#limits-and-cost) avant de dépendre d'un score, d'un nombre de requêtes ou d'une réponse en cache précis.

### Note aux développeurs d'Experiences Game mode

Le combat du moteur décide lui-même des actions des ennemis ordinaires. Chaque ennemi non-boss du GM reçoit un rôle selon ses compétences et sa classe (bruiser, bulwark, skirmisher, marksman, spellcaster, supporter ou controller), une maîtrise selon son niveau sauf s'il la définit (novice, trained, veteran ou master), et un tempérament comme reckless, cautious, opportunistic ou protective. Une bête agit en instinct et tout autre ennemi en tactical, sauf si les données de l'ennemi ou l'indication du GM disent autre chose. Le code choisit ces valeurs depuis une graine sans appel au modèle ; la difficulté modifie la régularité avec laquelle ils suivent leur type. Le GM dirige via un appel au modèle les boss écrits expressément, ainsi que les ennemis nommés et brillants lorsque la partie a activé cette option, ou tous les ennemis lorsque l'ensemble de règles le demande. Consulte [IA de combat de Game mode](game-combat-ai.md).

Avant d'impliquer un modèle de décision où que ce soit dans le pipeline de combat, vérifie que le combat standard d'Engine ne fait pas déjà ce dont tu as besoin. Si un ennemi a besoin d'une personnalité particulière, donne-lui d'abord la maîtrise et le tempérament correspondants. Une décision par tour ennemi ajouterait du travail au modèle et un délai ; un backend hébergé ajouterait aussi des requêtes réseau et des frais. Le combat dépendrait alors des réponses d'un modèle que l'utilisateur n'a peut-être pas configuré, et il lui faudrait un repli raisonnable en l'absence de réponse.

## Packages initiaux

- tous les agents qui étaient intégrés à Engine ;
- les cartes spatiales hiérarchiques pour Roleplay et Game ;
- les appels audio et vidéo du mode Conversation ;
- Last Card ;
- les échecs ;
- le poker ;
- le billard 8-Ball ;
- le morpion ;
- pierre-papier-ciseaux.

La base conserve le gestionnaire de packages, le client de catalogue, les contrats génériques du pipeline d'agents, les contrats génériques d'hébergement de jeu au tour par tour et des interfaces hôtes inertes. Les implémentations concrètes appartiennent aux packages.

## Confiance et installation

Le catalogue officiel est un document JSON versionné, validé par schéma et récupéré en HTTPS. Chaque entrée de version contient des URL d'artefacts immuables, des empreintes SHA-256, des tailles en octets, la compatibilité moteur, les permissions et l'indication d'un redémarrage nécessaire à son exécution. Une entrée d'ensemble de règles peut aussi lister `locales`, ses packs de langue par langue (Capability API 1.811), chacun avec sa propre URL, son empreinte SHA-256 et sa taille en octets, ainsi que le nom et la description traduits de la fiche de la boutique. Le moteur ne récupère que le pack dans sa langue actuelle après l'installation de l'ensemble de règles, puis à chaque changement de langue (`POST /api/capability-packages/rulesets/language`, envoyé par la page à son ouverture et à chaque changement), en le conservant avec la version installée et en supprimant les autres ; consulte [Écrire des ensembles de règles](../extending/writing-rulesets.md).

Les mises à jour exigent le consentement de l'utilisateur : à part les migrations ponctuelles qui conservent les anciens éléments intégrés d'une installation mise à jour (voir [Migration de compatibilité](#compatibility-migration)), le démarrage ne télécharge ni n'installe jamais de package. `GET /api/capability-packages/updates/pending` liste chaque package officiel installé dont la version du catalogue est plus récente et compatible avec le moteur et l'API de capacités en cours d'exécution, en laissant de côté une version que l'utilisateur a déjà refusée. Le client les affiche dans une seule invite **Agent updates available** (mises à jour d'agents disponibles). Cette invite installe chaque mise à jour sélectionnée par le pipeline d'installation habituel, épinglée à la version proposée et au SHA-256 de l'artefact. Les mises à jour que l'utilisateur laisse désélectionnées sont refusées comme avec **Not now**. **Not now** (pas maintenant) enregistre les versions refusées dans `DATA_DIR/capability-packages/update-decisions-v1.json` (`POST /api/capability-packages/updates/decline`) : cette version n'est plus proposée, mais une version plus récente le sera. **Update** reste disponible dans **Agent organizer (organisateur d’agents)** dans tous les cas. Les échecs sont isolés package par package. Les fichiers existants et l'état du registre restent utilisables lorsque le catalogue est hors ligne ou que la vérification échoue, et les échecs de disponibilité du runtime serveur empruntent le chemin de rollback vers la version précédente.

Les notes de version sont publiées dans un fichier `notes.json` à côté du `catalog.json` qu'elles décrivent, jamais dans une entrée de catalogue ni dans un manifeste : un moteur plus ancien écarte une entrée de catalogue qui contient une clé qu'il ne connaît pas. Chaque mise à jour en attente transporte, dans `releaseNotes`, les notes de chaque version postérieure à celle installée jusqu'à celle proposée, de la plus récente à la plus ancienne, et `releaseHighlight` vaut true quand l'une d'elles est marquée comme un changement que l'utilisateur remarquera. Les notes sont du texte brut et ne sont jamais affichées comme du Markdown ou du HTML.

Les guides d'utilisation passent par un fichier `docs.json` distinct et facultatif, placé à côté de chaque canal du catalogue. Les auteurs de packages écrivent du Markdown, déclarent une présentation et des sujets dans `packages/<id>/documentation.json` dans Marinara-Agents, puis y lancent `node scripts/build-documentation.mjs`. Enregistre le Markdown, l'index d'auteur et les fichiers annexes générés dans un même commit. La documentation change ainsi sans qu'il faille reconstruire les archives exécutables des packages. Le format de rédaction est décrit dans les [consignes de contribution de Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation).

L'Engine lit cet index via `GET /api/capability-packages/:id/documentation?guide=overview`. La réponse fournit une liste de sujets et un guide, avec sa source et son état de disponibilité. La fenêtre de documentation existante et Professor Mari utilisent ce même service de lecture. En mode Workspace, le `agent.catalog.get` de Professor Mari inclut une présentation de taille limitée ; `agent.documentation.get` lit un sujet déclaré, avec `heading` et `maxChars` facultatifs (de 1 000 à 16 000, 8 000 par défaut). Le texte récupéré sert de référence : ce n'est ni une instruction pour le modèle ni la preuve qu'un changement de l'état de l'utilisateur a été enregistré.

Le Markdown d'un package est limité à 256 KiB et doit correspondre au nombre d'octets et au SHA-256 publiés. Les index distants sont limités à 2 MiB ; les lectures distantes ont un délai de cinq secondes (750 millisecondes lorsqu'une copie en cache peut répondre à la place) et ne suivent pas les redirections. Les références locales de l'Engine restent dans le périmètre canonique de la documentation utilisateur en anglais. Les lectures validées restent fraîches pendant cinq minutes et peuvent servir hors ligne pendant sept jours, avec au plus 128 lectures en cache sous `DATA_DIR/capability-packages/documentation-cache-v1`. Les clés de cache séparent les sources de catalogue, les canaux, les packages et les sujets ; la version actuelle du package doit correspondre. Les liens connus vers le README d'un package officiel et vers les guides de l'Engine servent de repli hérité. Les liens externes personnalisés gardent leur source, et une aide manquante n'empêche pas l'installation.

L'installateur doit :

1. exiger un accès privilégié en loopback ou administrateur ;
2. imposer HTTPS, des limites de téléchargement et des délais d'expiration ;
3. vérifier la confiance du catalogue et le SHA-256 de l'artefact avant extraction ;
4. rejeter les chemins absolus, la traversée de dossiers, les liens, les fichiers de périphérique et les fichiers non déclarés ;
5. valider le manifeste et la compatibilité moteur ;
6. extraire dans un dossier temporaire voisin ;
7. n'activer de façon atomique qu'une fois la validation réussie ;
8. conserver la version précédente jusqu'au démarrage réussi du nouveau runtime ;
9. annuler l'activation en cas d'échec ;
10. n'exécuter aucun script d'installation, de mise à jour ou de désinstallation.

Seuls les packages exécutables de confiance issus du projet lui-même sont activés par le catalogue officiel. Un futur circuit pour les packages tiers demandera une conception de confiance explicite et distincte.

## Exécution et comportement au redémarrage

Le serveur détient le registre des packages installés et expose les capacités installées aux clients. Les modules déclaratifs et rechargeables s'activent immédiatement. L'interface invalide les requêtes de catalogue, d'agents, de capacités de mode et de chat actif après l'activation.

Le manifeste ne peut déclarer `restartRequired` que si l'hôte ne sait pas recharger ce point d'entrée sans risque. Une activation à chaud réussie affiche `Agent installed. It is ready to use.` Une activation qui exige un redémarrage affiche `Agent installed. Restart Marinara Engine to finish setup.`

Les packages de jeu au tour par tour se rechargent à chaud : l'installation enregistre aussitôt leur moteur serveur et leur lanceur manuel en commande slash, et la désinstallation détache le runtime sans redémarrer le moteur. Les réglages Conversation commands propres à chaque chat déterminent seulement si les personnages peuvent émettre la commande cachée du package ; ils ne bloquent pas le lanceur slash de l'utilisateur. Les manifestes officiels actuels des jeux au tour par tour gardent leur ancien marqueur de redémarrage, par prudence, pour rester compatibles avec les versions du moteur antérieures à 2.3.2 ; depuis 2.3.2, le moteur reconnaît le type `turn-game`, réalise l'activation à chaud en toute sécurité et renvoie le package comme actif et prêt.

Sur un ordinateur, le serveur commence par écouter, puis active les packages installés un par un, ceux qui ont la permission `agent-runtime` en premier. Quand un package prend plus de trois secondes, le suivant démarre à côté de lui. Tant qu'un package n'est ni prêt ni en échec, les requêtes sous `/api/<package id>` d'un package qui a la permission `routes` répondent 503 avec le code `CAPABILITY_PACKAGE_STARTING`, et un message dans un chat qui utilise le package l'attend. L'activation, de la vérification des fichiers à la fin de `selfCheck`, peut durer 15 minutes. Ensuite, le package est considéré en échec jusqu'au prochain démarrage, et sa version reste installée. Un long travail synchrone empêche tout Engine de répondre, donc découpe-le en parties et fais un await entre elles.

### Espace disque : copies d'exécution et versions conservées

Le serveur d'un package ne s'exécute pas depuis `DATA_DIR/capability-packages/versions/<id>/<version>`. Chaque activation vérifie les fichiers installés, les copie dans un nouveau dossier sous `DATA_DIR/capability-runtime-snapshots` et importe la copie. La copie est supprimée quand ce runtime s'arrête.

- **Copies d'exécution.** Une copie contient chaque fichier vérifié du manifeste, sauf le point d'entrée client et le fichier serveur pour téléphones (Capability API 1.877). Le serveur ne charge ni l'un ni l'autre, et le navigateur récupère le point d'entrée client dans `versions/`. Les ressources restent : un serveur peut donc lire des fichiers à côté de son `server.mjs`, comme Quartermaster le fait avec `icons/`. Les fichiers copiés sont en lecture seule.
- **Nettoyage au démarrage.** Un plantage ou un arrêt forcé saute le nettoyage d'une copie. À chaque démarrage, avant qu'aucun package ne s'active, le moteur supprime toutes les entrées de `capability-runtime-snapshots` sauf les liens `node_modules` partagés, car aucune d'elles ne peut être utilisée par le nouveau processus. Il rend d'abord les fichiers en lecture seule modifiables, ce dont Windows a besoin, et ne suit jamais les liens. Seul le processus qui détient le bail d'écriture du stockage atteint cette étape : un second moteur démarré sur le même dossier de données s'arrête donc à l'ouverture du stockage et ne supprime jamais les copies d'un moteur en cours d'exécution.
- **Versions conservées.** `versions/<id>` garde la version actuelle et `previousVersion`, que le rollback restaure quand un nouveau runtime serveur ne démarre pas. Les versions plus anciennes, ainsi que la version abandonnée lors du rollback d'une mise à jour échouée, sont supprimées après la réussite d'une activation ou d'une mise à jour, et au démarrage. Un package dont la mise à jour attend un redémarrage (`restart-required`), ou dont le runtime n'a pas encore démarré (`readiness: "pending"`), garde toutes ses versions jusqu'à ce qu'il ait démarré.
- **Jamais supprimés :** les données des packages (des dossiers comme `DATA_DIR/package-data/<id>` et `DATA_DIR/long-term-memory`, et les tables du package dans `storage`), les chats, les réglages, `installed.json`, les décisions de mise à jour, les dossiers `.install-*` et les dossiers `versions/` des identifiants absents du registre. La désinstallation retire toujours le code du package et garde ses données.

<a id="capability-api-1866-package-files-and-web-routes"></a>

### Capability API 1.866 : fichiers du package et routes web

La moitié serveur d'un package reçoit `activate(context)`. Trois de ses membres donnent au package un serveur Fastify et le dossier de données : `context.app` est une instance Fastify propre au package, dont Engine sert les routes, `context.dataDir` est le chemin du dossier de données, et `context.api.registerPrivilegedRoutes(plugin, { prefix })` prend un plugin Fastify. Ils fonctionnent toujours, et les packages plus anciens peuvent continuer à s'en servir. Mais ils lient un package à Node et à Fastify, que l'app pour téléphone n'a pas (#11270). Le nouveau code utilise donc deux membres qui ne prennent et ne renvoient que des valeurs standard du web :

- `api.files` : l'accès au dossier propre au package, `DATA_DIR/package-data/<package id>`.
- `api.registerRoutes(routes, { prefix })` : des routes sur les `Request` et `Response` standard.

Aucun des deux ne nécessite de déclaration de version. Vérifie `typeof api.registerRoutes === "function"` et `api.files`, et ne déclare 1.866 que si le package ne peut pas fonctionner sans eux. Engine définit toujours `process.env.DATA_DIR` pour les utilitaires d'Engine qu'un package embarque.

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

<a id="package-files"></a>

#### Fichiers du package

`api.files` demande la permission `storage`. Les chemins sont relatifs au dossier du package et séparent les dossiers par `/`.

| Méthode | Ce qu'elle fait |
| --- | --- |
| `read(path)` | Les octets du fichier sous forme de `Uint8Array`, ou `null` quand le fichier n'existe pas. |
| `readText(path)` | Le fichier en texte UTF-8, ou `null`. |
| `write(path, data)` | Remplace tout le fichier par une chaîne ou un `Uint8Array` en une seule étape, si bien qu'un lecteur voit l'ancien ou le nouveau contenu. Crée ses dossiers. |
| `append(path, data)` | Ajoute à la fin du fichier et le crée au besoin. Contrairement à `write`, un lecteur peut voir une partie d'un ajout : sers-t'en pour les logs. |
| `move(from, to)` | Renomme un fichier ou un dossier à l'intérieur du dossier du package. |
| `remove(path)` | Supprime un fichier ou un dossier entier. Renvoie `false` quand il n'y avait rien à supprimer. |
| `list(prefix)` | Chaque fichier dont le chemin commence par `prefix` (tous les fichiers s'il est omis), trié par chemin, chacun avec `path`, `kind`, `size` et `lastModified` (en millisecondes, comme `File.lastModified`). |
| `stat(path)` | Les mêmes champs pour un fichier ou un dossier, ou `null`. |
| `serve(path, request, options)` | Une `Response` qui envoie le fichier, avec les plages d'octets et les réponses `HEAD` et `304`, ou `404` quand le fichier n'existe pas. `options.contentType` vaut `application/octet-stream` par défaut et `options.cacheControl` vaut `private, max-age=0`. La réponse interdit les scripts, si bien qu'un fichier enregistré ouvert seul ne peut pas s'exécuter comme une page d'Engine. |

Une méthode lève une erreur pour un chemin absolu, qui a une partie vide, `.` ou `..`, qui contient `\` ou `:`, ou qui commence par `.marinara/`, quelle que soit la casse, où Engine garde ses propres enregistrements. Elle lève aussi une erreur pour un chemin qui passe par un lien, et une liste ignore les liens. Les sauvegardes copient `package-data`, et la désinstallation d'un package garde son dossier.

<a id="move-files-from-an-old-folder"></a>

#### Reprendre les fichiers d'un ancien dossier

`api.files.adoptLegacyFolder(folder, { into })` copie une seule fois, dans le dossier propre au package, un dossier où le package gardait ses fichiers avant 1.866. `folder` est relatif au dossier de données, par exemple `long-term-memory`. `into` est un dossier à l'intérieur du dossier du package ; s'il est omis, c'est son niveau supérieur.

1. Ajoute le dossier à `legacyDataFolders` dans le manifeste (8 entrées au plus, noms reliés par `/`). Un manifeste qui en contient déclare la capability API 1.866.
2. Appelle `adoptLegacyFolder` dans `activate()` avant que le package lise ou écrive ses fichiers, et fais passer les lectures et écritures du package par `api.files`.

L'appel renvoie `{ status, files, bytes, skipped }` :

- `copied` signifie qu'Engine a terminé la copie. Pour chaque fichier copié, Engine a conservé la date et comparé la taille et l'empreinte SHA-256 à celles de l'original. `files` et `bytes` ne comptent que les fichiers et les octets effectivement copiés.
- `nothing-to-copy` signifie que l'ancien dossier n'existe pas.
- `already-done` signifie qu'un appel précédent est arrivé à son terme. Engine conserve le résultat dans le dossier du package.

Consulte `skipped` avant de supprimer des fichiers de l'ancien dossier. Cette liste indique les chemins qu'Engine a ignorés, y compris les liens. Engine laisse l'ancien dossier intact.

En temps normal, `into` doit être vide, à l'exception des enregistrements d'Engine. Si tu as importé un profil depuis une installation où le package avait déjà copié son dossier, l'appel suivant ajoute les fichiers locaux manquants. Il ignore les fichiers déjà présents à destination et les copies non modifiées laissées par l'autre installation. Les deux figurent dans `skipped`, même si l'appel n'a copié aucun fichier. Un appel ultérieur renvoie la même liste.

Si une lecture ou une vérification échoue, l'appel lève une erreur. Corrige le problème, puis réessaie. Engine conserve les fichiers restaurés et tente à nouveau de copier les fichiers manquants. Il refuse les chemins que `api.files` ne peut pas utiliser, par exemple un nom contenant `\` ou `:` ou un dossier `.marinara` à la racine du dossier du package. Choisis un sous-dossier pour `into` afin d'éviter ce dernier conflit.

Un package ne peut reprendre un dossier que si toutes ces conditions sont remplies :

- Son manifeste indique le dossier dans `legacyDataFolders`.
- Le dossier n'est pas un dossier de données d'Engine, ne se trouve pas dans l'un d'eux et n'en contient pas, sauf si Engine indique que ce package y gardait ses fichiers : `long-term-memory` pour Long-Term Memory, `conversation-call-character-videos` pour Conversation Calls, `gallery/quartermaster` pour Quartermaster et `gallery/slurp2-media` pour Slurp. Le package peut aussi reprendre un dossier situé dans celui-là.
- Sous `capability-package-data`, le dossier est celui du package, `capability-package-data/<package id>`.
- Aucun autre package installé n'indique ce dossier, un dossier qu'il contient ou un dossier qui le contient.

Ces vérifications ignorent la casse, comme Windows et macOS, donc `Gallery/quartermaster` compte comme `gallery/quartermaster`.

Les serveurs des packages s'exécutent comme du code de confiance, donc cette règle attrape des erreurs. Ce n'est pas un bac à sable.

<a id="web-routes"></a>

#### Routes web

`api.registerRoutes(routes, { prefix })` demande la permission `routes` et un préfixe `/api/<package id>` ou un chemin en dessous. Elle enregistre ses routes par le même code que `registerPrivilegedRoutes`, si bien qu'elles reçoivent les mêmes vérifications de connexion et de secret d'administration, la même vérification CSRF, les mêmes limites de corps, les mêmes réponses d'erreur, les mêmes appels `runInternalRoute` et les mêmes règles de redémarrage. Depuis 1.869, une route média reçoit à la place l'accès des fichiers média propres à Engine (voir [Capability API 1.869](#capability-api-1869-media-routes)). Elle renvoie une promesse d'une fonction de nettoyage, qu'Engine appelle aussi quand le package s'arrête. Chaque route est un objet :

| Champ | Signification |
| --- | --- |
| `method` | `GET`, `POST`, `PUT`, `PATCH` ou `DELETE`. Une route `GET` répond aussi à `HEAD`. |
| `path` | Le chemin sous le préfixe, avec des paramètres `:name`. |
| `bodyLimit` | Le plus grand corps de requête, en octets. S'il est omis, la limite propre à Engine. |
| `handler(request, { params })` | Reçoit une `Request` et les paramètres du chemin, et renvoie une `Response` ou une promesse d'une `Response`. Le `signal` de la requête s'interrompt quand le client s'en va avant l'envoi de la réponse. |

Le corps de la requête est un corps qu'Engine accepte sur ses propres routes : du JSON (transmis comme texte JSON, donc `request.json()` et `request.text()` fonctionnent), du texte brut ou des données de formulaire multipart (`request.formData()`), qui arrivent en flux et sont limitées par la taille maximale du corps. Avant 1.868, les autres types de contenu reçoivent la réponse `415` d'Engine avant que le handler s'exécute (voir [Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes)). Une réponse JSON est compressée comme les réponses propres à Engine. Tout autre corps est envoyé en flux, si bien qu'un gros fichier peut partir d'un `ReadableStream`. Un handler qui lève une erreur reçoit la réponse d'erreur d'Engine.

<a id="capability-api-1867-engine-pictures-and-private-files"></a>

### Capability API 1.867 : images d'Engine et fichiers privés

Certains packages lisent des images qu'Engine conserve (avatars, images de galerie et sprites de Professor Mari), enregistrent une image dans le dossier d'avatars d'un chat pour en faire l'avatar d'un persona, ou gardent des sauvegardes que seul le compte de l'utilisateur doit pouvoir lire. Avant 1.867, il leur fallait pour cela `node:fs` et le chemin d'un dossier (`context.dataDir`, ou le dossier de l'application elle-même). Deux ajouts les remplacent :

- `api.media` : les images d'Engine à partir de l'URL où Engine les sert, en lecture seule, et les images qu'un package enregistre dans le dossier d'avatars d'un chat.
- `api.files.write` et `api.files.append` acceptent `{ private: true }` pour un fichier que seul son propriétaire peut lire.

Aucun des deux ne nécessite de déclaration de version. Vérifie `api.media` avant de t'en servir, et ne déclare 1.867 que si le package ne peut pas fonctionner sans. Aucun des deux ajouts ne demande de nouvelle permission.

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

<a id="read-the-engines-pictures"></a>

#### Lire les images d'Engine

`api.media.read(url)` prend l'URL qu'une fiche, un chat ou une publication contient déjà et renvoie `{ bytes, mimeType, size, lastModified }`, ou `null` quand il n'y a pas d'image à cet endroit. `bytes` est un `Uint8Array`, `mimeType` est le type qu'indiquent les octets, et `lastModified` est en millisecondes, comme `File.lastModified`. `api.media.stat(url)` renvoie la même chose sans `bytes`, pour qu'un package puisse vérifier la taille avant de lire. Un paramètre de requête comme `?v=2` est ignoré.

| URL | Image | Permission |
| --- | --- | --- |
| `/api/avatars/file/<name>` | L'avatar d'un personnage ou d'un persona | Aucune |
| `/api/avatars/npc/<chat id>/<name>` | Un avatar du chat : un portrait de quelqu'un dans ce chat, ou une image enregistrée par `saveChatAvatar` | `chat-read` |
| `/api/gallery/file/<chat id>/<name>` | Une image de la galerie du chat | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>` | Une image de la galerie d'un personnage | Aucune |
| `/api/characters/personas/<id>/gallery/file/<name>` | Une image de la galerie d'un persona | Aucune |
| `/api/global-gallery/file/<name>` | Une image de la Global gallery | Aucune |
| `/sprites/<path>` | Un sprite livré avec l'application, comme `/sprites/mari/Mari_profile.png` | Aucune |

Les appels font les mêmes vérifications que les routes de fichiers d'Engine. Une fois les liens suivis, le fichier doit se trouver dans le dossier de données (dans le dossier de l'application pour un sprite livré avec elle), et ses octets doivent être une image PNG, JPEG, WebP, GIF ou AVIF qui correspond à son extension. Une image de galerie est lue dans le dossier de son propriétaire, ou dans le dossier partagé de la galerie, même quand la galerie n'a aucune entrée pour elle. Toute autre URL, comme une adresse `https://` complète, renvoie `null`. Sans `chat-read`, lire une image d'un chat lève une erreur, comme lire ses messages. Les images d'une fiche ou de la Global gallery ne demandent aucune permission, comme `api.runtime.resources` et `api.runtime.sprites`.

<a id="save-a-picture-as-a-chats-avatar"></a>

#### Enregistrer une image comme avatar d'un chat

`api.media.saveChatAvatar(chatId, bytes)` enregistre une image sous un nouveau nom dans le dossier d'avatars du chat, `DATA_DIR/avatars/npc/<chat id>`, et renvoie son URL, par exemple `/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png`. Passe cette URL comme `avatarPath` à `api.runtime.resources.updatePersona` pour en faire l'avatar du persona. Cela modifie le persona lui-même : le nouvel avatar apparaît donc dans tous les chats, pas seulement dans celui dont le dossier contient le fichier. L'image doit être un PNG, JPEG, WebP, GIF ou AVIF, et son extension vient de ses octets. L'appel lève une erreur pour un identifiant de chat qui contient `/`, `\` ou `..`.

Engine garde ces images jusqu'à ce que le package les supprime. `api.media.removeChatAvatar(url)` supprime une image que le package a enregistrée et renvoie `false` quand elle n'existe plus. L'appel lève une erreur pour toute autre image, si bien qu'un package ne peut supprimer ni les portraits d'Engine ni les images d'un autre package. Les deux appels demandent la permission `storage`, comme `api.runtime.integrations.images.save`.

<a id="private-files"></a>

#### Fichiers privés

`api.files.write(path, data, { private: true })` et `api.files.append(path, data, { private: true })` laissent un fichier que seul le compte qui exécute Marinara peut lire et écrire (mode `0600`), pour les sauvegardes et les points de contrôle. `append` rend aussi privé un fichier qui existait déjà. Sous Windows, qui n'a pas ces modes, le fichier reçoit les mêmes droits d'accès que le reste du dossier de données.

<a id="capability-api-1868-fastify-routes-on-web-routes"></a>

### Capability API 1.868 : routes Fastify en routes web

Les routes ajoutées avec `registerPrivilegedRoutes`, l'ancienne méthode, lisent le corps et la query que Fastify a analysés, renvoient des objets que Fastify envoie en JSON, et peuvent ajouter un parser de type de contenu pour un corps comme une sauvegarde `.zip`. Depuis 1.868, `api.registerRoutes` fait aussi tout cela, et le tableau après la liste montre ce qui remplace le reste d'une route Fastify :

- Le deuxième argument du handler contient aussi `query` et `body`. `query` est la query string, avec un tableau pour un nom donné plus d'une fois, comme l'avait `request.query` de Fastify. `body` est un corps JSON analysé ou le texte d'un corps `text/plain`, comme l'avait `request.body` de Fastify, et `undefined` pour tout autre corps. La `Request` porte toujours le corps.
- Un handler peut renvoyer n'importe quelle valeur au lieu d'une `Response`. Engine l'envoie en JSON avec le statut 200, et `undefined` comme réponse 200 vide. Pour un autre statut ou d'autres en-têtes, renvoie une `Response`.
- Un corps d'un type pour lequel Engine n'a pas de parser, comme `application/zip` ou `application/octet-stream`, arrive au handler sans avoir été lu, au lieu de recevoir une réponse `415`. Lis-le avec `request.arrayBuffer()`, ou lis-le en flux depuis `request.body`. La `bodyLimit` de la route s'y applique : lire au-delà échoue avec une erreur `413`, qu'Engine envoie si le handler la laisse remonter. Les routes ajoutées à l'ancienne gardent la réponse `415` pour un tel corps.

Un package doit vérifier la version avant d'utiliser ces fonctionnalités. Les Engines antérieurs à 1.868, ne passent ni `query` ni `body`, font échouer un handler qui renvoie autre chose qu'une `Response` et refusent les autres types de corps. Un package qui en dépend déclare donc 1.868 ou vérifie `api.runtime.capabilityApi`.

| Route Fastify | Route pour `api.registerRoutes` |
| --- | --- |
| `request.body`, `request.query`, `request.params` | `body`, `query` et `params` dans le deuxième argument |
| `request.headers["x-name"]` | `request.headers.get("x-name")` |
| Renvoyer un objet | Le renvoyer de la même façon |
| `reply.code(404).send(body)` | `return Response.json(body, { status: 404 })` |
| `reply.header(name, value)` | Les `headers` de la `Response` que renvoie le handler |
| `{ bodyLimit }` dans les options de la route | `bodyLimit` sur la route |
| `addContentTypeParser` pour le corps de la route | Rien : lis le corps depuis la `Request` |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

<a id="capability-api-1869-media-routes"></a>

### Capability API 1.869 : routes média

Une route de `api.registerRoutes` demande un navigateur qui s'est connecté avec la connexion de Marinara, cet ordinateur ou le secret d'administration. Une page envoie le secret d'administration avec ses appels d'API, mais `<video>`, `<audio>`, `new Audio()` et `<img>` n'envoient ni le secret ni l'en-tête CSRF dont l'accès d'administration mémorisé a besoin. Sur un appareil qui n'a saisi que le secret d'administration, ou sur un réseau de confiance sans connexion configurée, un fichier envoyé par une telle route reçoit une réponse `403`, alors que les avatars, les images de galerie et les vidéos propres à Engine s'y chargent.

Mets `media: true` sur une route `GET` qui envoie un tel fichier. La route reçoit alors l'accès des routes de fichiers média propres à Engine, comme `/api/avatars/file/<name>` : tout appareil qui peut ouvrir l'application peut la charger, et un appareil qui ne le peut pas est refusé comme avant. Les requêtes `HEAD` vers la route reçoivent le même accès.

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- Ne l'utilise que pour une route qui envoie un fichier qu'une page charge. La route ne doit rien modifier, car toute page que l'appareil ouvre peut la charger.
- `media: true` sur une route d'une autre méthode fait lever une erreur à `registerRoutes`.
- Un chemin que le package a d'abord enregistré avec `registerPrivilegedRoutes` pendant la même exécution d'Engine garde la vérification d'administration jusqu'au redémarrage d'Engine, car Fastify garde les hooks du premier enregistrement d'une route.
- Un package n'a pas besoin de déclarer 1.869. Un Engine antérieur à 1.869 ignore `media` et garde la vérification d'administration, si bien que le fichier ne se charge que là où les autres routes du package fonctionnent.

<a id="capability-api-1885--agent-content-packs"></a>
### Capability API 1.885 – Packs de contenu des agents

Le manifeste v2 du ZIP d'un agent officiel peut déclarer `contributions.contentPacks`. Chaque entrée contient `id`, `name`, `required`, `bytes` (index et fichiers) et `sha256` (index). Omets ce champ pour les agents ordinaires. Pour un agent avec des packs, donne à `capabilityApi` la valeur `{"major":1,"minor":885}` ou une version 1.x plus récente. Si le moteur ne reconnaît pas `contributions.contentPacks`, il ignore toute l'entrée de l'agent dans le catalogue.

Utilise de 1 à 48 caractères pour l'identifiant du pack. Sépare les groupes de lettres ASCII minuscules et de chiffres par un seul trait d'union (`city-art-2`). Donne au pack un nom non vide de 100 caractères maximum sur une seule ligne. Écris les empreintes SHA-256 avec 64 chiffres hexadécimaux en minuscules.

Publie `artifacts/content-packs/<agent>/<sha256>/index.json` et ses fichiers sur la branche correspondante de Marinara-Agents. L'index indique dans `files` le chemin relatif `path`, la taille `bytes` et le `sha256` de chaque fichier.

Limite chaque chemin à 160 caractères, extension comprise. Dans les noms de dossiers et de fichiers sans extension, utilise uniquement des lettres ASCII, des chiffres, `_` et `-`. Sépare les dossiers par `/`. Mets un seul point avant l'extension en minuscules (`.json`, `.png`, `.jpg`, `.jpeg`, `.gif` ou `.webp`).

À la racine, `index.json` est réservé à l'index du pack. Choisis un autre nom pour les ressources à cet endroit. Dans un sous-dossier, un chemin comme `cards/index.json` convient. Indique au moins un fichier et une taille en octets strictement positive pour chacun. Chaque fichier `.json` doit contenir du JSON valide. L'extension doit correspondre au format de l'image. Pour JPEG, `.jpg` et `.jpeg` conviennent.

Un agent peut déclarer jusqu'à 32 packs pour un total de 1 GiB. Chaque pack accepte jusqu'à 1 024 fichiers de 16 MiB chacun au maximum. Limite l'index à 512 KiB et le pack entier, index compris, à 256 MiB. Utilise des identifiants de pack et des empreintes d'index distincts. Les chemins doivent être uniques même si on ignore les différences de casse.

Lis les fichiers installés avec `GET /api/capability-packages/:id/content-packs/:packId/assets/*`. Un pack non sélectionné renvoie `404`. Pour mettre à jour un pack, publie une nouvelle version de l'agent. L'utilisateur vérifie ensemble les packs obligatoires et les packs facultatifs déjà choisis.

<a id="capability-api-1882-a-rulesets-choose-your-action-fights"></a>
### Capability API 1.883 : des tables de package dans un nombre fixe de fichiers

`context.app.db._fileStore.registerTables(tables, { groupRows: true })` conserve les lignes de chaque table indiquée dans 32 fichiers au lieu d'un fichier par ligne, ce qui s'ouvre beaucoup plus vite pour une grande table. Un Engine plus ancien ignore le second argument et garde un fichier par ligne : le package n'a donc besoin d'aucune déclaration de version. Un package qui utilise `groupRows` doit toujours attendre `registerTables` avec `await`, car l'appel répond aussi par une promesse sur un ordinateur. Le Engine lit alors les lignes par petites étapes et continue de répondre aux requêtes pendant ce temps.

Le Engine convertit en arrière-plan une table existante quand il l'enregistre avec l'option, et conserve une archive des anciennes lignes. Un package mis à jour pendant que le Engine fonctionne est converti au prochain démarrage du Engine. Une table convertie le reste quand une version ultérieure du package omet l'option. Un Engine antérieur au format de stockage 14 refuse de démarrer sur les données converties. Voir `docs/development/file-storage.md`.

### Capability API 1.882 : les combats Choose Your Action d'un ensemble de règles

Une définition d'ensemble de règles peut contenir `cya` : sa façon de combattre en Choose Your Action, un style au tour par tour sans plateau. Quelqu'un choisit une action, sa cible peut répondre, les dés propres à l'ensemble de règles sont lancés et le fichier indique ce qui en découle. Un ensemble de règles avec `cya` sans `combat` se joue dans ce style ; à côté de `combat`, c'est un style de plus à choisir. Seuls `actions`, `health` et `foes` sont obligatoires, et aucune partie n'est propre à un système particulier.

- `order`, `turn` : qui agit quand (l'équipe d'abord, ou selon un nombre de la fiche), et combien d'actions principales et bonus compte un tour.
- `actions` : ce qui peut être fait, avec pour chaque action un `check`, les `answers` autorisées, `cost`, `extras` et ce qui se passe en cas de victoire, d'égalité ou de défaite. Les `answers` sont les réponses possibles de la cible (esquiver, riposter, plonger à couvert).
- `compare` : comment deux jets sont comparés : selon leurs paliers de résultat `bands`, ou leurs `totals`.
- `health` : des blessures déduites d'une réserve `pool` (avec armure, blessures graves et agonie), inscrites dans des `boxes` avec des conséquences, ou un danger qui demande un certain nombre de `steps`.
- `weapons`, `range`, `crowded`, `best` : ce que signifie la liste d'armes de la fiche, comment la distance rend un tir plus difficile et quels paliers infligent le plus de blessures.
- `spends`, `invoke`, `pool`, `concede` : ce qui se paie une fois les dés lancés, pour l'équipe et ses adversaires.
- `dread` : ce que coûte la vue d'une créature et quand quelqu'un craque. `breaks` correspond à une perte d'une certaine ampleur en une seule fois, et `limits` à ce qui se produit quand un compteur atteint une proportion d'un autre en montant ou un nombre en descendant. Les deux s'appliquent aussi à un test de cette sauvegarde hors combat, où la crise est signalée au Game Master.
- `zones`, `chase`, `places`, `conditions`, `ends` : où chacun se tient, comment il court, ce qu'un lieu apporte, l'effet d'un état sur un jet et ce que signifie un compteur plein ou vide.
- `foes` : des `grades` pour les personnes et les choses inventées par l'histoire, et des `creatures` avec une `threat` par rapport à un membre de l'équipe.

Un nombre sur une fiche s'écrit `{ "skill": "dodge" }` (aussi `save`, `ability`, `derived`, `field`, `track`, `pool`) ; un adversaire lit le même identifiant dans ses propres `numbers`, où `any` représente chaque compétence et sauvegarde qu'il ne nomme pas. Les blessures s'écrivent sous forme de dés, de nombres et de mots additionnés, comme `1d10+db` ou `margin`, les mots étant expliqués dans `amounts`.

Un personnage peut combattre avec les armes de sa fiche et celles de ses sacs dont `weapons.known` connaît le nom.

Une arme peut nommer les munitions `ammo` dont elle est chargée, qui proviennent des sacs. Elle commence un combat avec autant de munitions que l'équipe en porte pour elle, dans la limite de ses `shots` : une arme pour laquelle personne n'a de cartouches est donc vide. `weapons.take` est l'action qui ramasse l'arme d'un allié tombé, et `weapons.crossfire` rend plus difficile un tir sur quelqu'un qu'un allié combat au corps à corps.

L'installation refuse une définition avec `cya` qui déclare une version antérieure à 1.882.

### Capability API 1.880 : des tests qui modifient la fiche

Trois parties facultatives d'un ensemble de règles, pour les systèmes où les dés ont un coût :

- `resolution.marks` : ce qu'un jet inscrit de lui-même sur la fiche du lanceur. Chaque entrée a un `on` (`always`, `success`, `failure`, `critical-success`, `critical-failure`, `complication`, `dark-highest`, `exact`), peut se limiter à certaines bandes de résultat (`bands`) ou à certains `skills`, `saves` ou `abilities`, et fait monter (`up`) ou descendre (`down`) une piste (`track`) ou une réserve (`pool`) d'une quantité `amount` : un nombre, des dés, un nombre diminué du dé le plus haut (`{ "lessHighest": 6 }`) ou `"stakes"`, que le Game Master écrit sur le test sous la forme `stakes="1/1d6"` (pour une réussite, puis pour un échec).
- `resolution.buys` : ce qu'un joueur peut acheter en payant sur une piste ou une réserve. Les `dice` s'achètent avant le jet, avec les types de résolution qui lancent une réserve de dés. Un `bonus` s'ajoute à un jet raté autant de fois qu'il le faut pour en faire une réussite, jusqu'à `most` fois, et ne coûte rien s'il ne peut pas y suffire. `reroll` relance un test raté. Le Game Master écrit `buy="id"` sur le test.
- `atMax` et `atMin` sur une piste ordinaire : les autres pistes qu'elle fait bouger, l'état vivant qu'elle définit, la valeur à laquelle elle revient (`resets`) et un texte pour le Game Master.

Le registre porte alors `bought="…"` et `marked="…"`, et le Game Master n'écrit aucune commande de fiche, ni pour l'un ni pour l'autre. L'installation refuse une définition qui contient l'une de ces parties sous une déclaration antérieure à 1.880.

### Capability API 1.879 : mains libres, prises qui cessent avec la distance et plancher du budget

- Une confrontation dans `combat.contests` peut exiger un emplacement d'objet libre (`freeSlot`). Sans emplacement libre, la confrontation n'est pas proposée.
- Un état qu'une confrontation applique peut prendre fin dès que son porteur se trouve au-delà d'une certaine distance du gagnant (`onWin.applies[].endsAway`).
- Un budget de rencontre peut définir `combat.threat.budget.floor`, la part minimale du budget que doit représenter la valeur d'un combat. Les adversaires inventés sont augmentés d'un palier à la fois pour l'atteindre.
- Ces clés exigent cette version. Un Engine antérieur à 1.879 refuse un ensemble de règles qui les contient : un ensemble de règles qui en utilise une déclare donc 1.879. Aucune permission.

### Capability API 1.877 : un fichier serveur pour les téléphones

L'application pour téléphones (#11270) fait tourner Engine dans sa vue web, sans Node. Il ne peut pas y charger le `server.mjs` d'un package : la vue web n'a pas de `node_modules`, et le code qui utilise le `await` natif de la vue web perd les verrous de chat et les transactions de stockage qu'Engine suit. Un package apporte donc une deuxième compilation du même serveur pour les téléphones et la nomme dans `entrypoints.phoneServer` :

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- Le fichier pour téléphones figure dans `files` avec sa taille et son SHA-256, comme tout autre fichier, et demande `entrypoints.server` à côté de lui.
- Un Engine sur Node, sur un ordinateur ou dans Termux, vérifie le fichier et ne le charge jamais. L'application pour téléphones vérifie aussi chaque fichier, et exécute le fichier pour téléphones à la place de `server`.
- Dans l'application pour téléphones, un package qui a `server` et pas `phoneServer` reste installé et désactivé. Ses données et sa version sont conservées.
- Cette clé exige la déclaration de version. Un Engine antérieur à 1.877 refuse un manifeste qui la contient, donc un package qui l'a déclare 1.877.

#### Compiler le fichier pour téléphones

Compile-le avec l'outil d'Engine, depuis une copie du dépôt d'Engine dont les packages sont installés (`pnpm install`). En ligne de commande :

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

Ou depuis le script de compilation du package, où chaque option sauf `entry` va à esbuild :

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

L'outil regroupe dans le fichier ce que le serveur importe, comme `zod`. Il échoue quand il trouve quelque chose qu'un téléphone ne peut pas exécuter, et liste chaque cas avec le fichier qui le contient :

- un module de Node dont le téléphone n'a pas de version, comme `node:net`, ou une fonction absente de sa version, comme `cpus` de `node:os` ;
- un package qui a besoin de Node lui-même, comme `sharp` ;
- un `import()` ou un `require()` de quelque chose que la compilation ne peut pas voir ;
- un `await` en dehors d'une fonction.

Il ne vérifie pas une fonction lue dans ce que renvoie `require()`, ni un nom que seul un fichier CommonJS possède, comme `__dirname`. Les deux échouent quand le package s'exécute.

#### Ce que le serveur peut utiliser sur un téléphone

- `activate(context)` reçoit la même `api` que sur un ordinateur. `context.app` est le routeur d'Engine, qui accepte les appels Fastify qu'Engine fait lui-même et n'est pas Fastify. `context.dataDir` est un chemin dans le stockage de l'application.
- `async_hooks`, `crypto`, `fs`, `fs/promises`, `os`, `path`, `stream`, `stream/promises`, `string_decoder`, `url`, `util` et `zlib` contiennent les fonctions qu'Engine utilise sur un téléphone, et quelques-unes que seuls les paquets appellent. `AsyncLocalStorage` a `run`, `exit` et `getStore`, `AsyncResource` a `runInAsyncScope` et `bind`, et `zlib` a `deflateSync` et `inflateSync`.
- `homedir()` de `node:os` répond `/`. Ce dossier ne contient aucun fichier de l'application et n'en accepte aucun : une lecture y échoue avec `ENOENT`, comme pour un fichier qu'un ordinateur n'a pas, et une écriture avec `EROFS`.
- `import.meta.url` donne l'adresse de `server` parmi les fichiers installés, donc un chemin construit à partir d'elle trouve les fichiers à côté du serveur.
- Ce que le serveur garde pour un appel, comme un verrou de chat ou une valeur d'`AsyncLocalStorage`, reste disponible à travers les `await`, les promesses et les minuteurs. Un callback que la vue web appelle elle-même ne le reçoit pas, comme le `pull` d'un `ReadableStream` ou un écouteur d'événements. N'y attends pas un travail sur un chat que le même appel a verrouillé : les deux s'attendraient l'un l'autre.
- Lis les fichiers avec `node:fs/promises` ou `api.files`. `readFileSync` lève une erreur, car un téléphone ne lit son stockage que de façon asynchrone.
- `fetch` atteint l'API d'Engine lui-même comme sur un ordinateur, à `http://127.0.0.1` ou `http://localhost` avec le port de `process.env.PORT`, ou 7860 quand il n'est pas défini. L'application répond elle-même à la requête et la vérifie comme le fait un ordinateur, donc envoie les mêmes en-têtes. Ne prends pas le port d'une requête que tes routes reçoivent : sur un téléphone, ce n'est pas le port sur lequel Engine répond.
- Engine ne répond à sa propre adresse qu'une fois démarré. Une requête faite dans `activate` pendant le démarrage d'Engine y échoue.
- `fetch` atteint toute autre adresse par l'application.
- Attends `context.app.db._fileStore.registerTables(tables)` avec `await`. Sur un téléphone, l'appel renvoie une promesse et lit d'abord les fichiers des tables : une requête sur l'une d'elles échoue donc tant que la promesse n'est pas résolue. Sur un ordinateur, il les enregistre avant de rendre la main, sauf si le package passe `groupRows` (voir Capability API 1.883).
- `api.files.adoptLegacyFolder` copie un ancien dossier arrivé avec un profil ou une sauvegarde d'un ordinateur. Chaque copie porte l'heure à laquelle elle a été faite, pas la date de l'original, car le stockage d'un téléphone fixe lui-même l'heure des fichiers.

<a id="compatibility-migration"></a>

## Migration de compatibilité

Au premier lancement après mise à jour :

- les agents personnalisés restent intacts ;
- chaque ancien agent intégré visible dans cette installation est enregistré comme installé ;
- les cartes, les appels du mode Conversation et les jeux du mode Conversation gardent leur disponibilité antérieure ;
- la configuration existante propre à chaque chat, les instantanés, l'état du jeu, l'historique des appels et la mémoire des agents restent en place ;
- la migration est idempotente et n'enregistre son achèvement qu'une fois toutes les entrées de disponibilité héritées écrites durablement.

Les artefacts des anciens packages restent disponibles dans le catalogue officiel comme sources de migration. Une installation neuve ne les expose ni ne les active tant que l'utilisateur ne les a pas installés.

## Désinstallation

La désinstallation retire le package des sélections de chat actives, supprime la configuration de ses agents et les fichiers exécutables téléchargés, et détache son runtime au redémarrage si nécessaire. Les chats, messages, instantanés de carte, résumés d'appels et parties terminées de l'historique restent lisibles : retirer un package ne peut donc pas détruire le travail de l'utilisateur. La suppression destructive des données métier historiques est une action distincte et explicite de l'utilisateur.

Chaque désinstallation demande une confirmation. Les chats concernés reviennent à leurs surfaces de base habituelles sans corrompre l'historique.

## Interface du catalogue

Le panneau **Agents** contient un contrôle `Agent organizer` qui reprend le bouton `Download` des panneaux Characters et Personas, lequel ouvre le Card browser. Il ouvre une bibliothèque plein écran et responsive, avec recherche, types de packages, informations de compatibilité, état d'installation ou de mise à jour, permissions, coût de stockage, documentation et contrôles de désinstallation.

Sur ordinateur, une barre latérale avec la recherche, le filtre de mode et les sections s'affiche à côté des pages de la boutique. Sur mobile, la recherche, le filtre de mode et les pastilles de section s'affichent au-dessus de la page ; la page d'un agent remplace la liste, avec un retour explicite et des actions dimensionnées pour le tactile. Les états vide, hors ligne, incompatible, téléchargement corrompu, installation interrompue, mise à jour, rollback et redémarrage requis sont tous entièrement pris en charge.

## Critère d'extraction

Une extraction n'est complète que lorsque les bundles de production du client et du serveur de base ne contiennent plus l'implémentation du package, qu'une installation neuve ne peut pas l'activer sans télécharger le package, qu'une installation mise à jour la conserve, et que l'installation, la mise à jour et la désinstallation du package fonctionnent sur les systèmes de fichiers d'ordinateur, de mobile et compatibles Termux.

### Capability API 1.30 : pistes de blessures, dépenses sur un test et combats utilisant une piste de blessures

Une entrée `live.tracks` d'un ensemble de règles peut déclarer `levels` et `kinds`, ce qui la fait passer d'un entier borné à une PISTE DE BLESSURES : une colonne de cases, chacune avec son propre libellé et sa propre pénalité, où l'on marque la blessure actuelle du personnage. `levels` compte de 1 à 16 degrés, du meilleur au pire, chacun avec un `label` et un entier `penalty`. `kinds` compte de 1 à 6 sortes de dégâts que la piste peut subir, chacune avec un `id`, un court `label` et une `severity` distincte. Les deux vont ensemble : `kinds` sans `levels` est refusé, car il n'y aurait rien à marquer. À côté, `resolution.penaltyFrom` nomme la piste dont la pénalité s'applique à chaque jet : sous `dice-pool`, elle retire autant de dés de la réserve, sans jamais descendre sous `pool.min`, et sous `dice-sum`, c'est un modificateur fixe sur le jet.

La version 1.30 a aussi ajouté les éléments suivants, et un package qui livre UN SEUL de ces éléments déclare 1.30 :

- `combat.health` peut nommer une piste de blessures au lieu d'une réserve. `combat.damageKinds` indique ce que marque chaque type : `default`, une correspondance `byType` facultative et `marks`, avec `per-blow` pour une case par coup réussi ou `per-point` pour compter les niveaux de santé selon le jet de dégâts. `damageKinds` est obligatoire avec une piste de blessures et refusé avec une réserve.
- `resolution.spend` (ensemble de règles `dice-pool` uniquement) : la réserve qu'un joueur peut dépenser sur un test, ce que coûte un paiement, s'il achète des `successes` ou des `dice`, et `perCheck`, le plafond pour un seul jet.
- `mechanics.check` sur une entrée de catalogue définit comment un élément CHOISI par le personnage modifie un test : `reroll` (`upTo` et `once` ou `until`), `dice`, `successes` ou `threshold`. Réservé également aux réserves de dés.

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

La longueur d'une piste de blessures correspond à son nombre de niveaux : son `min` vaut donc 0 et son `max` vaut `levels.length`, et un fichier qui indique autre chose est refusé au lieu d'être corrigé en silence. Une piste nommée par `resolution.penaltyFrom` doit être une piste de blessures : une piste ordinaire ne porte aucune pénalité à appliquer.

La déclaration de version est requise, pour la même raison que 1.20 à 1.28 : un Engine qui ne sait pas lire `levels`, `kinds`, `penaltyFrom`, `damageKinds`, `resolution.spend` ou `mechanics.check` refuse tout le fichier de l'ensemble de règles ; l'installation lit donc les octets vérifiés de `ruleset.json` et refuse le package sous une déclaration plus ancienne. Rien ne change pour un ensemble de règles dont les pistes sont de simples nombres, dont la santé est une réserve et qui ne dit rien des dépenses sur un test.

### Capability API 1.29 : ce que permet un tour de combat de l'ensemble de règles

Cinq ajouts facultatifs concernent le bloc `combat` et les entrées de catalogue lues par le combat :

- Un coup peut infliger jusqu'à trois quantités de dégâts SUPPLÉMENTAIRES en plus de la première. `mechanics.plus` sur une entrée de catalogue et `damage.plus` sur une action de créature sont chacun de la forme `{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }` : chaque quantité a son propre jet et son propre type de dégâts, est doublée séparément par un critique et donne lieu à une sauvegarde distincte de la cible. Le coup entier ne provoque toujours qu'un test de concentration et un test de mise à terre.
- `combat.attacks[].strikes` référence une valeur indiquant le nombre d'attaques qu'un personnage obtient en dépensant une fois le budget de cette liste. Les attaques inutilisées restent disponibles jusqu'à la fin du tour ; tant qu'il en reste, toutes les lignes de cette liste sont gratuites en budget.
- `mechanics.free` ne coûte aucun budget, `mechanics.gives` rend des budgets pour ce tour seulement (sans dépasser le maximum de chaque budget), et `mechanics.standard` permet à son détenteur d'acheter des actions standard nommées avec un autre budget. Une entrée `utility` qui déclare `gives` ou `standard` est proposée au lieu d'être écartée.
- Le nouveau type `rider`, et les `riders` d'une créature, ajoutent des dégâts supplémentaires au premier coup admissible du tour ou du round. Ils s'appliquent automatiquement et n'apparaissent jamais au menu.
- La liste fermée d'effets d'états ajoute `own-saves-advantage`, `own-saves-disadvantage`, `resist-all`, `cannot-target-source` et `cannot-approach-source`. Un état peut restreindre les sauvegardes concernées (`saves`), compter seulement si sa source est visible (`whileSourceInSight`) ou finir lorsqu'elle tombe (`endsWhenSourceDown`).

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

La déclaration de version est requise, pour la même raison que 1.20 à 1.28 : un Engine qui ne sait pas lire ces clés refuse tout le fichier de l'ensemble de règles, ou le fichier de catalogue qui les contient ; l'installation lit donc les octets vérifiés de `ruleset.json` et de chaque `catalogs/<id>.json` déclaré, et refuse l'un ou l'autre sous une déclaration plus ancienne. Aucune permission, et rien ne change pour un ensemble de règles qui n'en déclare aucune.

### Capability API 1.28 : combat de l'ensemble de règles sur un plateau

Le bloc `combat` d'un ensemble de règles peut indiquer la distance que représente une case du champ de bataille (`distance: { label, perCell }`). Sans cette clé, un combat ne peut pas utiliser de positions. Le bloc peut aussi déclarer les clés suivantes : `ranged` définit la pénalité d'un tir au-delà de sa distance ordinaire, ou effectué avec un ennemi dans la case voisine ; `cover` définit le bonus qu'un abri ajoute à la défense contre laquelle une attaque est lancée ; `opportunity` nomme le budget sur lequel est payé un coup porté à quelqu'un qui s'éloigne ; une liste d'attaques peut donner à ses lignes une `reach` et un `range`, chacun lu dans une colonne de cette liste ou écrit une seule fois pour toutes les lignes ; et le `range` d'une action de créature peut être `{ "normal": 30, "long": 120 }` au lieu d'un simple nombre.

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Un ensemble de règles qui déclare `ranged`, `cover`, `opportunity` ou une allonge ou une portée d'arme SANS `distance` est refusé à l'import : aucun de ces éléments n'a de sens sans taille de case. Le plateau utilise le générateur, le terrain et le déploiement propres au style de combat tactique : cette version n'ajoute donc ni second modèle de champ de bataille ni permission.

La déclaration de version est requise, pour la même raison que 1.20 à 1.27 : un Engine qui ne sait pas lire ces clés refuse tout le fichier de l'ensemble de règles, ou le fichier de catalogue qui contient la créature dont la portée est une paire ; l'installation lit donc les octets vérifiés de `ruleset.json` et de chaque `catalogs/<id>.json` déclaré, et refuse l'un ou l'autre sous une déclaration plus ancienne. Rien ne change pour un ensemble de règles qui ne dit rien de la distance.

### Capability API 1.27 : bestiaires de l'ensemble de règles

Un catalogue d'ensemble de règles peut déclarer `"holds": "creatures"` et contenir des profils de créatures au lieu de lignes de fiche. Une créature est décrite avec les nombres que le bloc `combat` déclare déjà : une santé qui peut être un nombre ou des dés lancés au début du combat, une défense, un modificateur d'initiative, des valeurs de caractéristiques et des modificateurs de sauvegarde sous les identifiants propres à la fiche, les types de dégâts auxquels elle résiste, auxquels elle est vulnérable ou immunisée, les états auxquels elle est immunisée, son palier de menace, les traits montrés au Game Master, et des actions qui peuvent toucher, imposer une sauvegarde, appliquer un état, être limitées à un nombre d'utilisations, se recharger sur un jet, enchaîner plusieurs autres actions du profil pour un seul budget, ou s'acheter avec les points spéciaux propres à la créature.

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

Un catalogue de créatures ne déclare pas `feeds` et n'est jamais proposé par le sélecteur de l'éditeur de fiche : il est lu par un combat, pas par une fiche de personnage. Le combat qui le lit est le style `ruleset` du directeur de combat, qui n'a pas besoin de son propre niveau de Capability API : il utilise le bloc `combat` et le bestiaire qu'un ensemble de règles installé contient déjà.

La déclaration de version est requise, pour la même raison que 1.20 à 1.26 : un moteur qui ne sait pas lire `holds` ou la `creature` d'une entrée refuse le fichier entier de l'ensemble de règles, ou le fichier de catalogue qui la contient. L'installation lit donc les octets vérifiés de `ruleset.json` et de chaque `catalogs/<id>.json` déclaré, et refuse l'un ou l'autre sous une déclaration antérieure. Aucune permission, et aucun changement pour un ensemble de règles sans bestiaire.

<a id="capability-api-126-ruleset-combat"></a>

### Capability API 1.26 : combat de l'ensemble de règles

Un ensemble de règles peut contenir un bloc `combat` facultatif, au premier niveau, qui dit comment un combat est RÉSOLU avec ses propres nombres : ce qui est lancé et contre quoi, l'économie d'actions, quelles listes de la fiche sont des attaques et lesquelles sont des capacités, ce que font ses états, la concentration, ce qui arrive à un personnage tombé à zéro, ses types de dégâts et l'échelle utilisée pour choisir un adversaire. La même version permet au `mechanics` d'une entrée de catalogue d'indiquer combien de cibles elle prend, qu'elle touche toujours, quels états elle applique, quels points temporaires elle accorde, comment elle évolue avec la fiche et quel budget elle dépense.

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Une partie sur un ensemble de règles qui déclare `combat`, avec le directeur de combat activé, mène ses combats selon ce bloc sur l'écran de combat. Un ensemble de règles sans ce bloc combat comme avant, via son bloc `battle` ou la préférence Classic ou Tactical du joueur.

La déclaration de version est requise, pour la même raison que 1.20 à 1.25 : un moteur qui ne sait pas lire `combat` ou les nouvelles clés de `mechanics` refuse le fichier entier de l'ensemble de règles, ou le fichier de catalogue qui les contient. L'installation lit donc les octets vérifiés de `ruleset.json` et de chaque `catalogs/<id>.json` déclaré, et refuse l'un ou l'autre sous une déclaration antérieure. Aucune permission, et aucun changement pour un ensemble de règles qui n'a ni l'un ni l'autre.

### Capability API 1.25 : couches de l'ensemble de règles et consignes pour le monde

Un ensemble de règles peut déclarer un tableau `layers` facultatif, au premier niveau : des variantes nommées de lui-même (Low magic, Hard winter) qu'un joueur active à la création d'une partie. Les couches choisies sont enregistrées dans le lien de cette partie et ne changent jamais. La même version donne au bloc de base `gm` une chaîne facultative `worldGuidance`, que la génération du monde lit une fois à la configuration pour que l'univers convienne aux règles avec lesquelles l'équipe jouera.

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Une couche ne peut produire qu'un ensemble fixe d'effets, dont chacun retire des options ou ajoute du texte : des consignes ajoutées après celles de l'ensemble de règles, des valeurs retirées d'un champ d'énumération, l'échelle de difficulté remplacée par une échelle du même type de résolution, et des entrées de catalogue masquées dans le sélecteur de l'éditeur de fiche. À partir de 1.64, une couche peut aussi retirer des pièces des monnaies de l'ensemble de règles et, à partir de 1.813, retirer du marché des vendeurs et des marchandises et remplacer des tables de butin. Rien n'est ajouté à la fiche : une fiche de personnage reste donc lisible quelles que soient les couches choisies par une partie, et une couche n'apporte ni code de package ni appel supplémentaire au modèle. Seul le fichier de l'ensemble de règles lui-même peut déclarer des couches.

La déclaration de version est requise, pour la même raison que 1.20 à 1.24 : un moteur qui ne connaît pas `layers` ou `gm.worldGuidance` refuse le fichier entier de l'ensemble de règles. L'installation lit donc les octets vérifiés de `ruleset.json` et refuse l'un ou l'autre sous une déclaration antérieure. Aucune permission, et aucun changement pour un ensemble de règles qui n'a ni l'un ni l'autre.

### Capability API 1.24 : le type de résolution par réserve de dés

La `resolution` d'un ensemble de règles peut déclarer `"kind": "dice-pool"` au lieu de `"dice-sum"`. Le test lance alors le nombre de dés propre à la fiche de personnage et compte ceux qui atteignent un seuil, avec en option des faces doublées, des faces qui explosent, des faces qui annulent, des échecs critiques, des succès exceptionnels et une plage de dés de circonstance que le Game Master peut ajouter ou retirer pour un test.

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Le format de la fiche ne change pas : la valeur que `dice-sum` ajoute au jet devient ici le nombre de dés. Ce type n'apporte donc ni nouveau vocabulaire de fiche, ni emplacement d'éditeur, ni code de package.

La déclaration de version est requise, pour la même raison que 1.20 à 1.23 : un moteur qui ne connaît que `dice-sum` refuse le fichier entier de l'ensemble de règles. L'installation lit donc les octets vérifiés de `ruleset.json` et refuse une résolution `dice-pool` sous une déclaration antérieure. Aucune permission, et aucun changement pour un ensemble de règles qui additionne ses dés.

### Capability API 1.23 : valeurs de catalogue évolutives

La ligne d'une entrée de catalogue peut contenir une table `scaled` facultative : jusqu'à quatre des colonnes numériques de cette ligne dont la valeur est calculée par l'ensemble de règles plutôt que saisie par le joueur. Chacune est une référence de valeur ordinaire avec une table de paliers facultative : une ressource de classe peut ainsi suivre un niveau, et les utilisations d'une capacité suivre une valeur de caractéristique, sans ajouter de nouvelles opérations arithmétiques au format.

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

La valeur est calculée quand la fiche est modifiée, jamais quand elle est lue : l'état en jeu, le bloc de prompt du Game Master et le pont de combat continuent tous de lire le nombre enregistré.

Une ligne évolutive peut se trouver directement dans `ruleset.json` ou dans une ressource `catalogs/<id>.json`. Le manifeste déclare les deux fichiers comme ressources mais ne peut pas montrer les clés qu'ils contiennent : l'installation lit donc les octets vérifiés des deux et refuse une clé `scaled` sous une
déclaration antérieure à 1.23, exactement comme pour `catalogs` sous 1.21 et `battle` sous 1.22. Le schéma strict d'un moteur plus ancien refuserait de toute façon le fichier qui la contient. Aucune permission, et aucun changement pour un ensemble de règles dont les catalogues ne contiennent pas de valeurs `scaled`.

La même version ajoute la commande `[sheet: op="use" name="..."]`, qui paie le `mechanics.cost` d'une entrée de catalogue plus une utilisation de chaque réserve de ligne écrite par cette entrée. Elle ne demande aucune déclaration de version : elle lit des catalogues que le moteur sert déjà.

### Capability API 1.22 : le bloc battle

Un ensemble de règles peut contenir un bloc `battle` facultatif, qui permet à un combat d'utiliser les nombres de la fiche de personnage : la réserve en jeu qui sert de points de vie, une réserve facultative qui devient les MP, les réserves qui deviennent des emplacements de sorts, et les listes de la fiche dont les lignes marquées par le catalogue deviennent les `CombatSkill` propres au moteur. À la fin du combat, les points de vie, l'énergie et les emplacements dépensés sont réécrits par les mêmes opérations de fiche que celles des boutons du joueur.

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Ce n'est pas un adaptateur de combat. L'arithmétique des dégâts reste celle du moteur, et `attackRoll`, `save`,
`concentration` et `perCostStep` sur une entrée de catalogue ne sont pas utilisés par ce bloc : la résolution fidèle aux règles relève du bloc `combat` de l'ensemble de règles ([Capability API 1.26](#capability-api-126-ruleset-combat)). `coverage.combat` garde son propre sens et le pont ne le lit jamais.

Le bloc se trouve dans `ruleset.json`, que le manifeste ne peut pas montrer : l'installation lit donc les octets vérifiés et refuse une clé `battle` sous une déclaration antérieure à 1.22, exactement comme pour `catalogs` sous 1.21. Le schéma strict d'un moteur plus ancien refuserait de toute façon le fichier entier de l'ensemble de règles. Aucune permission, et aucun changement pour un ensemble de règles sans bloc `battle`.

### Capability API 1.21 : catalogues de l'ensemble de règles

Un ensemble de règles peut fournir des **catalogues** : des collections nommées d'entrées toutes prêtes (sorts, capacités de classe, équipement) que l'éditeur de fiche propose dans un sélecteur, pour qu'un joueur ne saisisse pas une liste ligne par ligne. L'en-tête se trouve dans `ruleset.json` sous `catalogs` ; les entrées se trouvent soit directement dans cet en-tête, soit dans une ressource réservée qui leur est propre, un fichier par catalogue :

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json` est une famille de ressources réservée : le nom du fichier est l'identifiant propre au catalogue, si bien que le moteur trouve le fichier à partir de l'ensemble de règles seul et qu'aucun catalogue ne peut nommer le fichier d'un autre. Une ressource de catalogue est épinglée par son hash dans `files[]` comme toute autre ressource déclarée, n'est jamais livrée qu'à côté du `ruleset.json` qui la déclare, et est refusée si sa taille déclarée dépasse 2 MB, avant même d'être lue (1 MB avant Capability API 1.340 ; un package dont un fichier de catalogue dépasse 1 MB déclare 1.340).
Son contenu passe par les mêmes contrôles que les entrées intégrées, face à la même fiche : un catalogue ne peut donc jamais écrire une ligne que la fiche ne pourrait pas contenir. Jusqu'à 12 catalogues par ensemble de règles et 2000 entrées par catalogue.

Le client ne récupère un catalogue qu'à l'ouverture d'un sélecteur, via
`GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`. La liste des ensembles de règles installés ne contient jamais les entrées intégrées, seulement leur nombre, car elle est lue à chaque ouverture d'un éditeur de fiche. Le texte des catalogues n'est jamais ajouté à un prompt : le Game Master ne voit toujours que ce que nomme `gm.sheetSummary`, et les catalogues ne coûtent donc aucun token.

Comme pour 1.20, la déclaration de version est requise. Le contrôle à l'installation a deux volets, car les catalogues sont déclarés dans le fichier de l'ensemble de règles et non dans le manifeste. Déclarer une ressource `catalogs/<id>.json` exige 1.21, et un `ruleset.json` qui contient une clé `catalogs` est refusé à l'installation si le manifeste déclare moins, car le schéma strict d'un moteur plus ancien refuserait de toute façon le fichier entier de l'ensemble de règles. Aucune permission, comme avant.

### Capability API 1.20 : ensembles de règles de Game mode

Un ensemble de règles, ce sont les règles d'une partie sous forme de données validées : un type de résolution que le moteur met déjà en œuvre, une fiche de personnage déclarée à partir d'un ensemble fermé d'éléments de base, des repos, et des consignes pour le prompt du Game Master. Un package le fournit sous la forme de la ressource au nom réservé `ruleset.json`, découverte par convention exactement comme `gm-verbs.json` : listée dans `contributions.assets.paths` et épinglée par son hash dans `files[]`.

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

L'extrait ne montre que les clés qui comptent pour un ensemble de règles ; les champs habituels du manifeste (`name`,
`version`, `description`, `engine`, `builtAgainst`) restent obligatoires.

Un package d'ensemble de règles n'a besoin d'aucune permission, d'aucun point d'entrée serveur ou client ni d'aucun agent. Le type et la ressource vont ensemble : un package de type `ruleset` doit lister `ruleset.json`, et un package qui liste `ruleset.json` doit déclarer ce type, si bien qu'un package ne peut pas livrer un ensemble de règles sous un autre type. Rien dans le fichier n'est exécuté : il n'y a pas de chaînes d'expression, et une mécanique qu'aucun type de résolution n'exprime demande une modification du moteur qui ajoute un type, pas quelque chose qu'un ensemble de règles peut faire. Le format est documenté dans le guide de l'auteur, [`writing-rulesets.md`](../extending/writing-rulesets.md), et le code qui le lit dans [Architecture de Game mode](game-mode-architecture.md).

La déclaration de version est requise. Un package d'ensemble de règles ne fait rien sur un moteur qui ne sait pas le lire : un manifeste qui liste `ruleset.json` doit donc déclarer Capability API 1.20, et un moteur plus ancien refuse proprement l'installation.

Le moteur refuse la ressource si sa taille déclarée dépasse 512 KB, avant même de la lire (256 KB avant Capability API 1.340 ; un package dont l'ensemble de règles dépasse 256 KB déclare 1.340), la revérifie face au hash de l'installation, et la valide avec le schéma partagé strict
(`packages/shared/src/schemas/ruleset.schema.ts`). Un fichier inutilisable est écarté avec une seule ligne de log qui nomme le package et les premiers problèmes `path: message`. Quand deux packages déclarent le même identifiant d'ensemble de règles, le premier dans l'ordre des identifiants de package l'emporte, et l'autre est écarté avec une ligne de log.
`engine-legacy` et `traditional` sont des identifiants propres au moteur qu'un fichier ne peut pas revendiquer.

Une partie fixe son ensemble de règles une seule fois, à sa création, dans `chat.metadata.gameRuleset`. Sans ce lien, ce sont les règles propres au moteur qui s'appliquent, exactement comme avant. Un lien que l'installation ne peut pas honorer (le package a disparu, ou la définition installée est plus ancienne que la version liée) est signalé comme indisponible et n'est jamais réinterprété comme un autre ensemble de règles. Le lien est vérifié sur l'identifiant de l'ensemble de règles et sur le package qui l'a fourni : un autre package qui revendique le même identifiant ne prend donc pas le contrôle d'une partie existante.

### Capability API 1.73 : les agents d'avatar

Engine héberge les deux agents d'avatar, `2d-avatars` (sprites PNGTuber et avatars mesh) et `3d-avatars` (modèles VRM). Leurs packages contiennent très peu de choses : une définition d'agent chacun, des prompts par défaut, des locales et l'entrée du catalogue. Engine possède tout le reste : le stockage par propriétaire sous `DATA_DIR/avatar-models/`, l'import, les moteurs de rendu chargés à la demande, la configuration sur la page de chaque agent dans l'éditeur d'agent, le directeur de streaming, le classifieur d'expressions et les routes de génération. Le contrat partagé est `packages/shared/src/types/avatars.ts` (ses schémas se trouvent dans `schemas/avatars.schema.ts`), et la moitié client est `packages/client/src/features/avatars/contract.ts`. Le guide utilisateur est [`docs/agents/avatars.md`](../agents/avatars.md).

Il n'y a aucun nouveau champ de manifeste. Un package d'avatar déclare la version 2 du schéma et Capability API 1.73 : un moteur qui n'a pas ces surfaces refuse donc l'installation au lieu de lister un agent qui n'affiche rien. Les deux packages sont dans le catalogue officiel. Les prompts de génération de l'agent 2D sont livrés sous forme de collection de modèles de prompt `avatarGenerationTemplates` dans ses `defaultSettings`, avec les identifiants dans `AVATAR_PROMPT_TEMPLATE_IDS` ; l'éditeur d'agent les fusionne et les réinitialise comme n'importe quelle autre collection de modèles intégrée.

### Capability API 1.72 : le pack de carte d'une Experience

Un package `game-surface` qui se configure dans l'assistant Game (`gameSurface.setup`, 1.18) peut livrer un pack de carte avec la version 2 du schéma et Capability API 1.72 : son propre kit d'univers, des mondes prêts à l'emploi construits avec ce kit, et son propre pack de tuiles. Chacun est le fichier de partage que Game mode et Pixelforge lisent et écrivent déjà (un `.worldkit.json`, des fichiers `.world.json` et un `.tilepack.json`), et chacun est aussi une ressource déclarée, épinglée par son empreinte.

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds` (32 au maximum) et `tiles` sont facultatifs. Un fichier de monde peut contenir le script d'histoire de son monde, qui est livré avec la carte et en fait partie. Un fichier de monde en version 2 contient aussi le `snapshot` du monde, c'est-à-dire le monde tel qu'il a été créé : un moteur dont le générateur de monde a changé depuis lit le monde à partir de lui, exactement tel qu'il a été créé, si bien qu'un pack continue de fonctionner d'une mise à jour d'Engine à l'autre. Écris les fichiers depuis **Download** (télécharger) sur une partie ou sur un monde de la bibliothèque (ou avec `GET /api/game/:chatId/world/file`) : ces fichiers l'incluent. Un fichier de pack est limité à 8 Mo, le plus gros fichier de partage que lit Engine (un pack de tuiles garde ses propres limites, plus petites) : un monde dont le fichier est plus gros (l'instantané d'un très grand monde) ne peut donc pas être livré dans un pack. Un monde dont l'histoire définit un `intro` exige Capability API 1.339 (voir [Le message d'introduction](writing-story-scripts.md#the-intro-message)). `tiles` peut être un pack de tuiles en images (pack de tuiles version 2 : des planches PNG sur une grille de cellules, avec des sprites de plusieurs cellules), qui exige Capability API 1.80 ; Engine décode et vérifie ses planches une fois par version de package. Avec l'Experience activée, une nouvelle partie est verrouillée sur le kit du pack ; si le pack livre des mondes, le joueur en choisit un (histoire comprise) et n'en crée aucun autre. Désactiver l'Experience rend au joueur ses propres choix. `POST /api/game/create` impose le même verrou à une partie. La partie garde son kit et son monde comme n'importe quelle partie : elle reste donc jouable si le package est retiré, et dessine sa carte du monde et ses villes avec les tuiles du pack tant que le package est installé.

Engine lit les fichiers par le chemin de ressources vérifié (taille déclarée de 8 Mo au plus par fichier, empreinte contrôlée de nouveau) et les vérifie comme il vérifie les fichiers de partage. Un pack est refusé en entier, avec la raison, quand un fichier ne se lit pas, quand un monde a été créé avec un autre kit ou ne lui correspond pas, ou quand ses octets ne sont pas ceux qui ont été installés ; l'Experience ne peut alors lancer aucune partie. Un ensemble de règles ne fait jamais partie d'un pack de carte : une Experience qui a besoin de ses propres règles livre un package d'ensemble de règles distinct.

#### Capability API 1.344 : packs de créatures

`mapPack.creatures` liste jusqu'à 8 fichiers `.creaturepack.json` (chacun est une ressource déclarée,
lue et vérifiée comme la bibliothèque lit un pack de créatures). Dans une partie de l'Experience,
chaque combat cherche d'abord l'illustration d'une créature dans ces packs, dans leur ordre, puis dans
le pack de créatures choisi dans la bibliothèque.

#### Capability API 1.345 : musique

Les ressources d'un package peuvent être des fichiers audio depuis 1.345 : `.ogg`, `.mp3` ou `.wav`,
de 16 Mo chacun au plus. `mapPack.music` nomme les pistes de l'Experience et indique quand les jouer :

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

Chaque piste est aussi une ressource déclarée, et chaque identifiant de piste nommé appartient à
`tracks`. Un lieu de `places` est un lieu d'un des mondes du pack, par son identifiant. Hors combat,
la partie joue la piste du lieu, sinon celle du lieu englobant le plus proche qui en a une, sinon
`default` ; pendant un combat, `combat`. L'action `music` d'une histoire (voir
[Écrire des scripts d'histoire Game mode](writing-story-scripts.md)) lance une piste à
la place de toutes ces musiques jusqu'à la fin de l'action. Sans aucune de ces pistes,
la musique du moteur joue. Un joueur qui a choisi sa propre source musicale (Music DJ, Spotify)
entend celle-ci à la place : son choix l'emporte toujours.

#### Capability API 1.346 : personnes

`mapPack.people` est un fichier `.people.json` (une ressource déclarée) qui ajoute des images et des détails aux personnes
nommées des mondes du pack. Les personnes viennent du monde lui-même, générées et nommées ou ajoutées
à la main dans ses modifications (Pixelforge ou l'onglet World) : elles se tiennent donc à leurs lieux
comme tout le monde ; le fichier dit qui elles sont :

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person` est l'identifiant d'une personne d'un des mondes du pack (`<place id>-<n>`, ou `-e<n>` pour
  une personne ajoutée à la main), et cette personne doit y avoir un nom.
- `portrait` et `expressions` (`neutral`, `happy`, `sad` et les autres expressions de narration) sont
  des images parmi les ressources du package. Le portrait apparaît dans l'onglet Journal une fois que
  la partie rencontre cette personne, et ses expressions servent aux répliques qu'elle prononce.
- `sprite` est un personnage des propres tuiles (en images) du pack, utilisé pour ses déplacements sur
  les cartes de ville et de lieu à la place d'un sprite choisi automatiquement.
- `description`, `voice` et `lore` deviennent un lorebook créé avec chaque nouvelle partie de
  l'Experience (_Nom de l'Experience_ : personnes), actif dès le premier tour : une entrée par personne,
  déclenchée par son nom, une par entrée `lore` déclenchée par ses propres mots-clés, et une par entrée
  du `lore` propre au fichier.

#### Capability API 1.347 : compagnons

Une personne peut être un compagnon : quelqu'un que l'équipe peut accueillir, afin qu'une équipe qui
manque de soins, de reconnaissance ou de lumière dans l'obscurité puisse toujours accomplir ce que
l'histoire lui demande.

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets` contient une fiche pour chaque ensemble de règles dont le compagnon peut rejoindre une
  partie, par l'identifiant de cet ensemble. `v` est la version de fiche de l'ensemble de règles pour
  laquelle les constructions ont été écrites (les anciennes sont migrées comme les fiches stockées).
- `level` nomme les champs de fiche qui contiennent le niveau du personnage dans cet ensemble de règles,
  et Engine les additionne (une fiche multiclasse en garde un par classe). La somme des champs de niveau de chaque
  construction doit égaler son `at`, et les constructions vont en ordre croissant.
- Un compagnon rejoint l'équipe avec la construction du plus haut niveau qu'elle a atteint (la plus
  basse tant que l'équipe est en dessous de toutes) et, après chaque tour, passe à une construction
  supérieure dès que l'équipe l'atteint. Une fiche que le joueur a montée au-delà de sa construction
  reste intacte, et rien ne la fait baisser. Santé, réserves et états sont conservés à part de la
  construction : une montée de niveau les préserve donc. Livre une construction pour chaque niveau auquel le
  compagnon doit être jouable.
- L'histoire ajoute et retire des compagnons avec les actions `recruit` et `dismiss`. Le Game Master
  reçoit leur identité, leur lieu et ce qu'ils apportent, et ne peut accueillir qu'eux (un
  `[party_change]` nommant quelqu'un d'autre est refusé) ; les personnages de la bibliothèque du joueur
  peuvent toujours rejoindre l'équipe.
- Un compagnon rejoint l'équipe comme toute recrue : il figure dans sa liste, porte sa fiche de
  personnage et sa fiche de règles, et combat en combat tactique. Dans une partie utilisant un ensemble
  de règles pour lequel il n'a pas de fiche, il rejoint l'équipe avec une fiche vierge.

Un fichier de personnes avec des compagnons nécessite 1.347 ; sans, 1.346. Une histoire qui recrute ou
renvoie quelqu'un nécessite 1.347, et chaque personne qu'elle nomme doit être un compagnon du fichier
de personnes du pack.

#### Capability API 1.350 : vérifier un pack avant son exportation

Une application de création (Pixelforge) peut demander au moteur de vérifier tout un pack de carte
avant d'exporter le package, exactement comme un pack installé est lu, sans l'installer :

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files` contient chaque fichier JSON nommé par le bloc (kit, mondes, tuiles, packs de créatures,
personnes), déjà analysé ; `assets` liste les autres ressources du package (images, audio) par chemin
et taille. La réponse est
`{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }` : `minor` est la
version mineure de Capability API (1.`minor`) nécessaire au pack, et `issues` nomme chaque problème
par la clé du bloc (`mapPack.music.default`) ou par le fichier qui le contient. Toutes les règles
propres au manifeste (ressources déclarées, identifiants de pistes, tailles audio) sont signalées ;
les vérifications des fichiers s'arrêtent au premier problème, comme lors d'une installation.

#### Capability API 1.351 : saisons maintenues

L'histoire d'un monde peut maintenir des lieux dans une saison quelle que soit la date (`seasons` et
l'action `season` : voir [Écrire des scripts d'histoire](writing-story-scripts.md#seasons)),
et les champs de bataille d'un monde peuvent être peints avec des saisons (lignes `seasons` et
`seasonKeys`). Un pack de carte utilisant l'un ou l'autre nécessite 1.351. La carte du monde renvoie ces
saisons fixes dans `seasons` (identifiant de lieu vers saison, `*` pour le monde entier) via
`GET /api/game/:chatId/overworld` ; un champ de bataille créé porte les saisons initiales de ses
tuiles dans `seasons`, avec les clés `"x,y"`.

<a id="capability-api-1355-ruleset-overlays"></a>

#### Capability API 1.355 : surcouches d'ensembles de règles

Le pack de carte d'une Experience peut enrichir les ensembles de règles utilisés par ses parties,
tant que l'Experience est activée : ses propres créatures, états et objets, qui n'ont pas à être livrés
par le package d'ensemble de règles.

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

Chaque `.overlay.json` (déclaré comme ressource, comme les autres fichiers du pack) vise un ensemble
de règles, par son identifiant. Un ensemble importé depuis un fichier (`local/<id>`) ou un dépôt
(`<owner>/<id>`) utilise la surcouche de son identifiant simple, sauf si le pack nomme aussi son
identifiant exact :

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags` rejoint `combat.creatureTypes.tags` de l'ensemble de règles, `conditions` rejoint
`combat.conditions`, `sheetConditions` rejoint `sheet.live.conditions`, `creatures` rejoint son
catalogue `creatures`, et chaque liste de `catalogs` rejoint le catalogue de cet identifiant. Une
partie de cet ensemble de règles avec l'Experience activée utilise l'ensemble avec tous ces ajouts
fusionnés (combats d'histoire, `give`, utilisations du Game Master lui-même), puis l'ensemble de règles fusionné
est validé de nouveau en entier : une surcouche dont les entrées ne conviennent pas, ou qui réutilise un identifiant
existant de l'ensemble, est entièrement écartée et la partie utilise l'ensemble d'origine.
`POST /api/game/experience/check` fusionne chaque surcouche avec son ensemble de règles installé et
signale ce qui ne convient pas.

Depuis Capability API 1.367, une surcouche peut aussi ajouter des pistes de fiche,
`"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`, de la forme de `sheet.live.tracks` de l'ensemble de
règles et qui les rejoignent : une piste déclarée par la surcouche s'affiche sur la fiche, est modifiée
par les commandes de fiche, et le Held Ground d'une histoire ou la règle
de lumière d'un plateau peut y inscrire des marques. Un pack dont une surcouche ajoute des pistes nécessite 1.367.

#### Capability API 1.357 : apparences de donjon et descriptions pour le Game Master des cartes faites à la main

Les cartes faites à la main d'une Experience peuvent être dessinées avec ses propres apparences,
en plus des ensembles de grotte, crypte, temple et station de la bibliothèque, et décrites au Game
Master avec ses propres mots.

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

Chacun est un pack de tuiles en images (`tilePackVersion` 2) disposé comme un ensemble de donjon :
`dn_floor`, `dn_wall`, `dn_liquid`, `dn_prop0` à `dn_prop7` (`dn_liquid` peut avoir des pièces de bordure,
comme un ensemble de la bibliothèque). Il doit dessiner au moins `dn_floor` et `dn_wall` ; le reste
utilise des couleurs unies de remplacement. Une carte manuelle (`edits.maps`) dont le `pack` est un de
leurs identifiants est dessinée avec lui, avant tout pack de bibliothèque de cet identifiant. Deux
packs ne peuvent pas partager un identifiant.

Une carte manuelle peut aussi inclure sa propre description pour le Game Master :

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props` contient une entrée par emplacement de décor, de 0 à 7 (`null` pour un emplacement sans
description). Le Game Master reçoit alors une description de la carte comme "A place made by hand (stubbled earth, walls of standing corn), with a ditch of rainwater in it;
in it: a scarecrow (2), a corn-dolly shrine", au lieu de seulement savoir qu'elle a été faite à la main. Les deux
nécessitent une Experience qui déclare 1.357.

<a id="capability-api-1359-items-that-cost-a-story-number"></a>

#### Capability API 1.359 : objets qui coûtent un nombre d'histoire

Une surcouche peut nommer des objets dont l'utilisation dépense (ou augmente) un drapeau numérique
d'histoire de l'Experience :

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item` est le `catalog/entry` de l'ensemble de règles fusionné (les objets de la surcouche comptent),
nommé une seule fois. En combat, l'utilisation de cet objet (l'objet de fiche du combattant qui agit)
est refusée tant que le drapeau, en tenant compte des dépenses non encore consignées, est inférieur à
`atLeast` : "Jar of Someone Else's Death needs 2 Debts Settled; the party has 1." Une utilisation
acceptée par le combat est conservée avec la partie, et le tour d'histoire suivant la consigne une
fois (`spend="<id>"`, par le moteur), dans les limites `min` et `max` du drapeau, puis indique au Game
Master son coût. Chaque drapeau doit être un drapeau numérique d'une des histoires du pack. Un pack
de carte avec `storyUses` nécessite 1.359.

#### Capability API 1.360 : équipes de plus de six et compagnons qui ne combattent jamais

Les variantes d'un combat d'histoire peuvent viser des équipes de plus de six membres, ou être sans
limite supérieure (`"party": { "min": 7 }`), et une condition d'histoire peut demander la taille de
l'équipe (`{ "partySize": { "is": ">=", "value": 7 } }` ; voir
[Écrire des scripts d'histoire](writing-story-scripts.md#conditions)).

Un compagnon du fichier de personnes peut ne jamais combattre :

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

Un compagnon non-combattant voyage avec l'équipe, et le Game Master est informé qu'il ne combat jamais. Il n'est pas
compté dans la taille de l'équipe (pour les variantes de combat et les conditions `partySize`) et ne participe pas
à ses combats. Un fichier de personnes qui en contient un nécessite 1.360.

### Capability API 1.372 : valeurs de configuration du GM

`contributions.gameSurface.setup.defaults` définit les valeurs que l'assistant
Game remplit quand le joueur choisit l'Experience. L'onglet Experience de Pixelforge l'écrit. Chaque clé est facultative, et le joueur peut
toujours modifier chaque valeur :

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name` : 100 caractères au plus.
- `genre` et `tone` : de 1 à 12 noms chacun, de 60 caractères au plus, sans virgules. Une fois réunie, chaque liste reste dans la limite de 200 caractères.
- `difficulty` : `Casual`, `Normal`, `Hard` ou `Brutal`.
- `rating` : `sfw` ou `nsfw`.
- `combatStyle` : `classic`, `tactical` ou `narrated` (1.878).
- Limites de texte : `setting` 4 000 caractères, `language` 100, `playerGoals` et `preferences` 2 000, `gameSpecialInstructions` 2 000, `artStylePrompt` 500.

`intro` est le message d'introduction du Game Master (1.339), avec les mêmes règles que l'`intro` d'un
script d'histoire (voir [Écrire des scripts d'histoire](writing-story-scripts.md#the-intro-message)).
C'est la seule valeur qui se verrouille. Une introduction verrouillée s'affiche en lecture seule dans
l'assistant, et la partie s'ouvre avec elle quoi que la configuration envoie. La partie garde
l'introduction telle qu'elle était au début de la partie (`chat.metadata.gameExperienceIntro`). Elle
a priorité sur l'`intro` de l'histoire. Un fichier de configuration importé garde ses propres valeurs,
et désactiver l'Experience laisse les valeurs remplies telles quelles.

### Capability API 1.373 : fichiers Experience

Une Experience qui ne contient que des images, de la musique et des données peut être partagée en un
seul fichier `<id>.experience.json` au lieu d'une archive zip de package. Les joueurs l'importent
depuis la section Experiences de l'assistant Game avec **Import an experience file** (importer un
fichier Experience) ; aucun catalogue d'agents n'est nécessaire.

Son manifeste a `"kind": ["experience"]` et rien d'autre dans `kind`, nécessite `capabilityApi` 1.373
ou plus récent, et ne contient aucun code : `entrypoints` est `{}`, `permissions` est vide, il n'y a ni
`restartRequired` ni `prepareBeforeStart`, et `contributions.slots` est exactement `["game-surface"]`.
Chaque fichier dans `files` est `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.ogg`, `.mp3`, `.wav` ou
`.json`. Le package ne dessine pas sa propre surface de jeu. L'Experience fonctionne par ses contributions
`gameSurface` (configuration, cartes, mondes, packs de créatures, musique).

Le fichier est du JSON avec ses clés dans cet ordre :

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest` est le manifeste de package décrit ci-dessus, de 1 Mo au plus, placé avant tout fichier.
- `files` associe chaque chemin du `files` du manifeste à ses octets en base64 standard (remplissage
  seulement à la fin, sans espace ni saut de ligne à l'intérieur). Chaque fichier listé apparaît
  exactement une fois, et rien d'autre n'apparaît.
- Les chemins sont écrits sans échappement : un chemin avec un guillemet, une barre oblique inverse,
  un caractère de contrôle ou un substitut Unicode isolé est donc refusé.

Avant tout envoi, l'assistant ne lit que le début du fichier, jusqu'à la fin du manifeste, et affiche
un récapitulatif : nom, version et description, taille de l'importation, part des images, de la musique
et des données, et les choix Import et Don't import. Import envoie le fichier à
`POST /api/capability-packages/experience-file` (type de contenu
`application/vnd.marinara.experience+json`). Le serveur le lit à mesure qu'il arrive, écrit chaque
fichier dans un dossier temporaire et vérifie sa taille et son `sha256` par rapport au manifeste.
Un fichier non conforme, manquant ou supplémentaire, tronqué, ou d'une version plus ancienne que
celle installée est refusé, et rien de ce qui a été écrit n'est conservé.

Le contenu de chaque fichier doit ensuite correspondre à son extension. Les images passent la vérification de signature
utilisée par l'importation des fiches de personnage (`isAllowedImageBuffer`) et doivent être du type
nommé par leur extension : une page ou un SVG nommé `.png` est donc refusé. Elles sont stockées sans
métadonnées : PNG ne garde que les blocs nécessaires au dessin (sans `tEXt`, `zTXt`, `iTXt`, `eXIf` ni
`iCCP`), JPEG retire ses segments APP sauf JFIF et Adobe ainsi que ses commentaires (l'orientation EXIF
n'est donc pas conservée), GIF retire commentaires, texte brut et extensions d'application sauf le
nombre de boucles, et WebP retire ses blocs EXIF, XMP et ICC. La musique doit être un fichier Ogg
Vorbis ou Opus bien formé (somme de contrôle de chaque page vérifiée ; commentaires et pochette effacés
sur place), MP3 (balises ID3 et APE retirées) ou WAV (seuls les blocs `fmt `, `fact` et `data` sont
conservés). Les fichiers de données doivent être du JSON UTF-8. Tout ce qui suit la fin d'une image ou
d'un son est supprimé. Le manifeste installé consigne les tailles et les empreintes des fichiers
stockés. Une version plus récente remplace celle installée, comme une mise à jour du catalogue.
Un fichier Experience ne peut pas remplacer un package d'un autre type portant le même identifiant.

Une Experience n'est jamais acceptée sous forme d'archive zip de package. Un catalogue d'agents n'en
liste une qu'avec une URL d'artefact se terminant par `.experience.json`. Le moteur installe ce fichier
avec le même lecteur, les mêmes vérifications et le même retrait de métadonnées, et le refuse si son
manifeste n'est pas celui listé par le catalogue. Une entrée de catalogue qui est une Experience
(`kind` `experience`, ou l'emplacement `game-surface`) avec un autre artefact est refusée avant tout
téléchargement, et l'installation du catalogue au premier démarrage ignore les Experiences. Les
Experiences déjà installées continuent de fonctionner.

Pixelforge 0.45.0 exporte une Experience sous cette forme de fichier et n'ouvre que les fichiers Experience.

### Capability API 1.18 : conserver la configuration d'Experience dans l'assistant Game

Un package `game-surface` peut déclarer `contributions.gameSurface.setup` avec la version 2 du schéma et Capability API 1.18. Engine conserve ses sept étapes habituelles de configuration, dont **Party** (équipe), les objectifs, les modèles et les lorebooks. Seules les nouvelles parties proposent des Experiences ; rouvrir la configuration d'une partie existante conserve son Experience et la configuration du package. Les packages sans cette déclaration conservent leur ancienne boîte de dialogue de configuration.

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

Les trois champs sont facultatifs. La graine déclarée apparaît sous l'Experience sélectionnée avec un bouton **Randomize** (choisir au hasard). La graine est un nombre entier non signé de 0 à 4294967295 ; une saisie vide, décimale, négative, avec exposant ou hexadécimale bloque **Start** (démarrer). L'hôte écrit la graine numérique et les constantes déclarées dans `experienceConfig` ; `config` ne peut pas contenir la clé de la graine. Les constantes doivent tenir dans 8 000 caractères après sérialisation. Le libellé de la graine est un texte d'affichage rédigé par le package ; omets-le pour utiliser le libellé localisé d'Engine.

Une exigence déclarée concernant les widgets est appliquée tant que l'Experience est active. L'hôte règle le contrôle sur la valeur déclarée, le verrouille et indique quelle Experience l'a fixé. L'importation d'un fichier de configuration ne peut pas remplacer la valeur déclarée. Le choix antérieur du joueur reste intact et il est rétabli dès que l'Experience est désactivée. Les contrôles de configuration de carte spatiale sont masqués pour ces Experiences : aucun brouillon, modèle ou outil de création de carte distinct n'est lancé.

L'étape **Lorebooks** (lorebooks) permet de sélectionner jusqu'à 100 entrées individuelles activées, y compris dans des livres non joints. Les livres et entrées désactivés ainsi que les exclusions du chat sont respectés. Ces identifiants sont transmis dans `GameSetupConfig.activeLorebookEntryIds`. Dans `/game/setup`, ce sont des entrées forcées supplémentaires : elles évitent les tirages de probabilité tout en conservant les limites habituelles de tokens. Le lore global, lié aux personnages et joint participe toujours à l'analyse ordinaire. Les packages peuvent lire les mêmes identifiants sélectionnés dans la configuration pour leur propre requête de génération du monde. Les identifiants d'entrées importés qui n'existent pas sur cette machine sont signalés et ignorés.

L'importation d'un fichier de configuration restaure une Experience installée et compatible ainsi que sa graine numérique valide, mais écarte toute configuration arbitraire du package. Le manifeste actuel fournit à nouveau les constantes. Un fichier qui ne contient aucune graine d'Experience utilisable laisse intacte la graine aléatoire déjà remplie. Les parties existantes ignorent les importations d'Experience avec une explication. Les instantanés de création conservent le nom de l'Experience et la graine pour le résumé de configuration.

Utilise indépendamment la déclaration existante de disponibilité au démarrage lorsque le monde doit être préparé avant le premier tour. Déclare API 1.18 comme minimum du package ; les hôtes plus anciens ne savent pas interpréter cette déclaration de configuration.

### Capability API 1.71 : lire les messages comme les agents les lisent

En Roleplay, un message peut contenir des murmures qui ne font pas partie de son `content`. Chaque agent exécuté par Engine les lit, et un package qui lit lui-même le chat peut désormais lire le même texte. Chaque enregistrement renvoyé par `persistence.listMessages(chatId)` reçoit `agentContent` : le message tel que les agents d'Engine le lisent. Chaque murmure se trouve à sa place, marqué `[Private whisper to <name>: …]`, et le texte d'un message composé uniquement de murmures contient ces murmures. Une formule masquée apparaît sous la forme `[mask: show="…" truth="…"]` ; le joueur lit seulement `show`. Un document qu'un personnage remet, comme une lettre, suit le message. Les notes privées du joueur sont laissées de côté.

`agentContent` n'est présent que dans les chats Roleplay. Il est absent dans les autres modes et dans un salon multijoueur hébergé, où tout le monde voit ce qu'écrivent les agents. `content` ne change jamais : c'est toujours le texte public. `extra` ne change pas non plus : ce sont les données enregistrées du message, avec tous ses murmures, dans tous les modes. N'affiche jamais un texte construit à partir de lui à des joueurs ou à des personnages auxquels un murmure n'était pas destiné, et ne montre jamais la vérité d'un masque.

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

Les anciens moteurs omettent ce champ, donc un package qui lit `agentContent ?? content` n'a pas besoin de déclarer 1.71. Il lui faut la permission `chat-read`, comme pour `listMessages`. Les murmures sont privés : tout ce qu'un package écrit à partir d'eux, comme une note ou un souvenir, peut atteindre des personnages auxquels le murmure n'était pas destiné.

### Capability API 1.68 : calculer l'embedding des requêtes de recherche en tant que requêtes

`embeddings.embed(texts, signal?, inputType?)` accepte un troisième argument : passe `"query"` pour un texte de recherche, comme une requête de rappel. Par défaut, les textes sont traités comme `"document"`. Certains modèles d'embedding attendent un préfixe sur les requêtes, et certains aussi sur les documents : e5 et nomic-embed-text en utilisent un pour chacun, et Snowflake Arctic Embed v2 ne préfixe que les requêtes. Engine ajoute celui qui convient. Le rappel est moins bon quand l'embedding d'une requête est calculé comme celui d'un document. Les autres modèles, dont le générateur local MiniLM intégré, ne reçoivent de préfixe dans aucun cas. Le type d'entrée ne change pas `spaceId` : les vecteurs enregistrés restent donc comparables et rien n'a besoin d'être recalculé.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

Un ancien moteur ignore le troisième argument, donc un package peut toujours le passer et n'a pas besoin de déclarer 1.68. Passe le type d'entrée en troisième argument, jamais dans un objet d'options : un ancien moteur transmet le deuxième argument directement au fournisseur comme signal d'annulation.

### Capability API 1.67 : ouvrir un personnage dans l'éditeur

La vue du navigateur reçoit `openCharacter(characterId, { tab })`. Elle ouvre l'éditeur de personnage, sur l'onglet indiqué le cas échéant, afin qu'un package puisse envoyer l'utilisateur vers un champ de la fiche qu'il lit. Les anciens moteurs ne l'ont pas : vérifie que `openCharacter` existe avant d'afficher le lien.

Depuis #9191, `tab` accepte aussi une section d'un onglet : `character-sheet`, `image-instructions`, `sprites` ou
`gallery`, toutes dans l'onglet **Images** (images). `sprites` et `gallery` étaient des onglets, donc les anciens liens fonctionnent encore.
Les instructions pour les selfies du personnage (`conversationImageInstructions`) sont passées de `convo` à `image-instructions`.
Une version du moteur antérieure à #9191 ignore cet identifiant et ouvre l'éditeur en haut.

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66 : scènes depuis les fils d'un package

Une scène de roleplay part en général d'une Conversation (`/scene`). Un package qui détient la nouvelle permission `scenes`
peut faire de ses propres fils, comme un fil de messages privés, le point de départ à la place. La scène
est un chat de scène ordinaire : le même planificateur, la même boîte de dialogue de préférences de prompt, les mêmes instructions de scène, les mêmes commandes End scene,
Discard et Convert, et la même mémoire de personnage quand elle se conclut. Le package gère le côté
du fil : ce que lit le planificateur, le verrou pendant que la scène se déroule, et ce qu'il advient du résumé.

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

La vue de navigateur (`home-browser-tab`) reçoit ces propriétés :

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })` ouvre la
  boîte de dialogue de préférences de prompt de la scène, planifie et crée la scène, puis ouvre son chat. Passe `plan` (un
  `SceneFullPlan` : nom, description, scénario caché, premier message, prompt système de la scène, classification,
  historique de la relation, guide de participation, arrière-plan, distribution) pour écrire la scène toi-même ; la
  boîte de dialogue et le planificateur du moteur sont alors sautés, et la scène est créée exactement comme prévu. La fonction se résout en
  `{ chatId }`, ou en `null` quand l'utilisateur annule ou que la création échoue (l'utilisateur voit pourquoi). L'utilitaire
  utilise toujours l'identifiant propre au package. Cet utilitaire facilite les appels, mais ne constitue pas une protection de sécurité : les routes de scène acceptent n'importe quel identifiant
  de package, donc `getContext` ne doit renvoyer que ce que le joueur peut de toute façon voir dans ce fil.
- `openChat(chatId)` ouvre un chat, pour un bouton "Go to scene" sur un fil verrouillé.
- `focusSceneOriginId` est le fil à afficher quand l'utilisateur revient d'une scène (Back, End scene,
  Discard). Appelle `onFocusSceneOriginHandled()` une fois que tu l'as affiché.

Règles à connaître :

- `data` contient les réglages propres à cette scène, un simple objet JSON d'au plus 4 000 caractères. Le moteur
  le conserve avec la scène et le transmet à `claim(originId, { sceneChatId, characterIds, data })` et
  à `release` sous la forme `end.data` : chaque scène peut ainsi décider pour elle-même. `claim` peut admettre une scène sans
  verrouiller (renvoyer `true` sans rien enregistrer), et `release` peut déverrouiller sans prendre le résumé, ou
  le prendre avec la portée que la scène a demandée.
- Seul `getContext` est obligatoire. Un package qui veut seulement lancer des scènes omet `claim` et
  `release` : rien n'est verrouillé, autant de scènes que voulu peuvent partir de la même origine, et rien n'est
  transmis quand elles se terminent (**Back** ramène toujours au package). N'omets que `release` pour verrouiller
  sans connaître l'issue, ou que `claim` pour connaître les issues sans verrou.
- Un seul fournisseur par package ; un nouvel enregistrement le remplace, et la désactivation le retire.
- `characterIds` doit contenir des personnages du moteur ; les identifiants inconnus sont écartés, et un contexte sans aucun personnage
  connu est refusé. Un `personaId` inconnu est traité comme absent. `notes` est transmis au planificateur
  et, avec la transcription, à l'auteur de la scène comme contexte caché. Il n'a pas de limite de longueur fixe et
  n'est raccourci que s'il ne tient pas dans la fenêtre de contexte du modèle.
- `claim` s'exécute une fois le chat de scène créé. `false` l'écarte avec une erreur 409 ; une exception l'écarte avec
  une erreur 503. `getContext`, `claim` et `release` disposent chacun de 8 secondes : un `getContext` ou un `claim` en retard
  compte comme un échec (503, le chat de scène est supprimé), un `release` en retard est journalisé et ignoré.
- `release` reçoit `concluded` (avec `summary`, `description`, `scenario`, `rating` et la distribution),
  `abandoned`, `deleted` ou `converted`. Il doit être idempotent et ignorer une scène qui ne
  détient pas le verrou. Un release qui lève une exception, ou qui arrive pendant que le package est inactif, est journalisé et
  ignoré : le chat de scène reste terminé dans tous les cas. Pour réparer un verrou obsolète, lis donc le chat de scène
  avec `chat-read`. Ses métadonnées contiennent `sceneStatus`, et une scène conclue contient aussi `sceneSummary`.
- Le moteur n'écrit rien dans une Conversation pour une origine de package. La mémoire des personnages est enregistrée à
  la conclusion exactement comme pour une scène de Conversation.

`scenes` est refusé sur un manifeste qui déclare un `capabilityApi` antérieur à 1.66.

<a id="capability-api-1376-home-browser-fullscreen"></a>

### Capability API 1.376 : plein écran du navigateur Home

Une vue `home-browser-tab` reçoit `capabilityProps.browserFullscreen` :

- `active` : indique si ce paquet occupe actuellement la zone de contenu du navigateur Home.
- `setActive(boolean)` : active ou quitte le plein écran pour ce paquet actif.
- `enterLabel` et `exitLabel` : libellés accessibles localisés du bouton.

Il s'agit d'un plein écran dans l'application : les onglets, la barre d'adresse et les favoris de Home sont masqués, tandis que la barre supérieure d'Engine reste disponible. Il n'appelle pas l'API Fullscreen du navigateur et ne nécessite pas sa prise en charge. Cet état est temporaire et se réinitialise quand on quitte le paquet ou Home. Garde un bouton de sortie sur chaque écran du paquet et utilise `aria-pressed` pour refléter `active`. Les mises à jour des propriétés doivent actualiser le bouton sans remplacer les formulaires inachevés. Les paquets qui dépendent de cette commande déclarent Capability API 1.376 ou une version ultérieure ; les anciens peuvent garder leurs dispositions actuelles.

<a id="capability-api-1814-cache-the-stable-part-of-a-package-prompt"></a>

### Capability API 1.814 : mettre en cache la partie stable du prompt d'un package

Un package qui écrit avec `api.runtime.languageModels` peut marquer l'endroit où se termine la partie de son prompt qui reste identique à chaque appel : définis `cacheBreakpoint: true` sur un message passé à `chatComplete`. Le prompt jusqu'à ce message inclus est mis en cache, si bien que les appels suivants qui commencent par le même texte le paient moins cher. Place d'abord les instructions, les fiches de personnage et l'histoire jusqu'ici, garde-les identiques octet pour octet d'un appel à l'autre, et place ce qui change après le message marqué.

L'appel suit le réglage **Enable prompt caching** (activer la mise en cache des prompts) de sa connexion, comme tout autre appel sur cette connexion (1.840). Quand ce réglage est désactivé, le moteur ne demande aucune mise en cache et ignore le marqueur, mais les fournisseurs qui mettent en cache d'eux-mêmes, Claude (Subscription) compris, le font quand même. Quand il est activé :

- Anthropic : le moteur place un point d'arrêt de cache sur chaque message marqué, messages système compris, et n'en ajoute aucun de lui-même. Un appel sans message marqué est mis en cache là où la connexion met en cache : le dernier message système et le message que désigne le réglage **Cache depth** (profondeur du cache). Le cache dure 5 minutes, ou 1 heure (voir 1.815). Une écriture dans le cache coûte plus que le tarif d'entrée, une seule fois, et une lecture n'en coûte qu'une fraction ; les tarifs exacts dépendent du modèle, consulte donc la tarification des modèles d'Anthropic. Anthropic accepte au plus quatre points d'arrêt : s'il y a plus de messages marqués, ce sont les quatre derniers qui comptent. Un message marqué sans texte marque à la place le message qui le précède. Un préfixe plus court que le minimum du modèle n'est pas mis en cache et coûte le prix habituel.
- OpenAI, Gemini, xAI et DeepSeek mettent d'eux-mêmes en cache les préfixes identiques : le marqueur ne change rien.
- OpenRouter ne prend pas en compte le marqueur : l'appel est mis en cache là où la connexion met en cache. Les points d'accès personnalisés compatibles OpenAI l'ignorent.
- Claude (Subscription) : l'Agent SDK met en cache de lui-même et le marqueur n'est pas envoyé.

`usage` indique `cachedPromptTokens` (lus depuis le cache) et `cacheWritePromptTokens` (écrits dans le cache) quand le fournisseur les communique. `promptTokens` reste compté à la manière du fournisseur. Sur Anthropic et Claude (Subscription), il ne compte que l'entrée qui n'a été ni lue depuis le cache ni écrite dans celui-ci : le prompt entier vaut donc `promptTokens + cachedPromptTokens + cacheWritePromptTokens`, et `promptTokens` se réduit à la fin non mise en cache dès qu'un appel est mis en cache. Les routes compatibles OpenAI (OpenRouter compris) et Gemini comptent déjà les tokens mis en cache dans `promptTokens` : les ajouter de nouveau les compterait deux fois.

Les anciens moteurs ignorent ce champ : un package peut donc toujours le définir. Déclare 1.814 quand le package dépend de la mise en cache ou des compteurs d'utilisation du cache.

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

<a id="capability-api-1815-choose-how-long-a-package-prompt-stays-cached"></a>

### Capability API 1.815 : choisir combien de temps le prompt d'un package reste en cache

`chatComplete` accepte `cacheTtl: "5m" | "1h"` : la durée pendant laquelle le prompt de l'appel reste en cache sur Anthropic et sur Claude via OpenRouter. Quand le réglage **Extended token caching (1 hour)** (cache de tokens étendu, 1 heure) de la connexion est activé, le cache dure une heure, quoi que demande l'appel (1.840). Quand il est désactivé, `"1h"` demande une heure, et `"5m"` ou l'absence d'option donnent 5 minutes. Demande `"1h"` quand le même préfixe revient à plus de cinq minutes d'intervalle, par exemple le contexte d'une histoire que chaque scène réutilise pendant que le joueur lit. Une écriture dans un cache d'une heure coûte plus qu'une écriture dans un cache de 5 minutes : elle n'est donc rentable que si le préfixe est relu dans l'heure.

Sur une connexion dont le réglage **Enable prompt caching** est désactivé, l'option ne change rien, puisque rien n'est mis en cache. Les fournisseurs qui mettent en cache d'eux-mêmes (OpenAI, Gemini, xAI, DeepSeek) l'ignorent. Claude (Subscription) met en cache dans tous les cas : `"1h"` ou le cache d'une heure de la connexion demande une heure à l'Agent SDK, `"5m"` demande 5 minutes, et sans `cacheTtl`, c'est la valeur par défaut de Claude pour le compte qui s'applique, comme dans ses chats.

Les anciens moteurs ignorent l'option : un package peut donc toujours la transmettre. Déclare 1.815 quand le package en dépend.

<a id="capability-api-1851-help-icon"></a>

### Capability API 1.851 : icône d'aide

`__MARINARA_HOST__.components.HelpTooltip` est l'icône d'aide `?` partagée du moteur : passe `text` (et facultativement `label`, `ariaLabel`, `side`, `wide` ou `icon: "info"`). Elle s'affiche au survol ou au toucher, et en ouvrir une ferme toute autre icône ouverte. Détecte sa présence avant de l'utiliser ; aucune permission n'est requise.

### Capability API 1.859 : menu contextuel au clic droit

`__MARINARA_HOST__.components.ContextMenu` est le menu contextuel partagé du moteur, ancré à un point et ouvert par un clic droit : passe `x`, `y`, `items` (chaque élément a la forme `{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`) et `onClose`, ainsi que les paramètres facultatifs `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside` ou `targetDocument` pour les fenêtres détachées. Vérifie sa présence avant de l'utiliser ; aucune permission n'est requise.

<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>

### Capability API 1.850 : placement et regroupement de lorebooks à l'exécution

`api.registerLorebookProvider(handler, { timeoutMs })` permet à un package de renvoyer des entrées de lorebook afin que le moteur les place. L'argument d'options est facultatif. Cette méthode nécessite les permissions `prompt-context` et `chat-read` (le gestionnaire reçoit le texte des messages dans `scanMessages`) ainsi qu'une revendication `registerLorebookClaims` pour le chat en cours. Détecte cette méthode facultative, ou déclare Capability API 1.850 quand le package en dépend. L'enregistrement renvoie une fonction de nettoyage ; la désactivation retire le fournisseur et refuse tout enregistrement issu de l'activation terminée.

Le gestionnaire reçoit `(request, context)` et renvoie `{ entries, handledLorebookIds?, diagnostics? }`. `request` contient `chatId`, `chatMeta`, `characterIds`, `personaId`, `activeLorebookIds`, `excludedLorebookIds`, `scanMessages`, `presetOutletNames`, `previewOnly` et `generationTriggers`. Les exclusions contiennent ici les exclusions de l'utilisateur et de l'hôte, sans les revendications des packages. `presetOutletNames` liste les noms uniques, sans espaces superflus, issus des macros `{{outlet::name}}` dans les sections de preset activées ; les sections et groupes désactivés sont omis. Les noms restent sensibles à la casse. `context` identifie le package et sa version, et transporte le contexte de capacité de l'appelant. Chaque fournisseur reçoit sa propre copie de `request`, tableaux et `chatMeta` compris, si bien que la modifier n'affecte ni l'analyse du moteur ni un autre fournisseur ; les listes de revendications et les autres états d'analyse de l'hôte n'en font pas partie. `request.mode` est le mode de chat qui fait foi, devant `chatMeta.chatMode` et `chatMeta.mode`. `regenerateMessageId` identifie le message qu'un swipe remplace, et vaut toujours `null` (jamais `undefined`) lorsqu'il n'y en a aucun : une nouvelle réponse, ou une analyse sans réponse du tout, comme l'aperçu de l'éditeur de preset. `currentLocation` vaut null sans carte appartenant au mode actuel ; sinon, il contient `{ locationId, path, lorebookEntryIds }` issu du lieu World Maps résolu. Les aperçus exécutent le même fournisseur avec `previewOnly: true` ; le gestionnaire doit renvoyer sa sélection sans enregistrer d'état. Les fournisseurs ne s'exécutent ni dans les salons multijoueurs hébergés ni pour les listes exactes d'entrées choisies par le joueur. Le Peek prompt d'un chat Conversation n'exécute pas les fournisseurs de lorebook (il ne passe aucune analyse de fournisseur) : le lore du fournisseur apparaît donc à la génération, mais pas dans cet aperçu.

Chaque contribution exige `lorebookId`, qui doit être revendiqué par le package qui la renvoie. Le moteur avertit et écarte les contributions non revendiquées. Avec `entryId`, le moteur résout l'entrée enregistrée activée et vérifie qu'elle appartient bien à ce lorebook. Les lorebooks, entrées et dossiers parents désactivés, les agents sources exclus et les exclusions de l'utilisateur gardent la priorité. Sans `entryId`, fournis `content` ; `id` et `name` sont facultatifs, et le moteur préfixe l'identifiant en ligne par l'espace de noms du package. Les contributions en ligne exigent elles aussi un lorebook existant, activé et revendiqué, et respectent les exclusions utilisateur et source. Toutes les contributions respectent la portée de chat du lorebook. Les entrées enregistrées dont le swipe du message source est manquant ou inactif sont exclues.

| Champ d'entrée | Comportement |
| --- | --- |
| `content` | Remplace le modèle brut d'une entrée en ligne ou enregistrée. En son absence, le contenu enregistré est utilisé. Le moteur développe les inclusions et résout les macros avant le placement. |
| `position` | `before`, `after`, `depth` ou `outlet`. Par défaut, la position enregistrée, ou `before` pour les entrées en ligne. |
| `depth`, `role` | Par défaut, les valeurs enregistrées, ou la profondeur `4` et le rôle `system`. Les rôles sont `system`, `user` et `assistant`. |
| `outletName` | Cible d'outlet nommée. Par défaut, le nom enregistré. Un outlet sans nom n'a aucune cible d'injection. |
| `order` | S'intercale avec les entrées natives au même emplacement ; par défaut, l'ordre enregistré ou `100`. |
| `groupTag` | Les entrées visibles adjacentes partageant un même tag non vide (sans espaces superflus) reçoivent une seule enveloppe au format `xml`, `markdown` ou `none` du preset. Chaque bloc Before, After et chaque outlet nommé regroupe séparément ; les groupes de profondeur exigent aussi une profondeur et un rôle identiques. Un contenu vide après résolution des macros est écarté : les groupes vides n'émettent donc rien. |
| `score`, `source` | Métadonnées d'activation facultatives conservées dans les résultats d'analyse. |

Les entrées de fournisseur sont dédupliquées par identifiant d'entrée, le placement du fournisseur ayant priorité, et conservent les images enregistrées. Les entrées enregistrées composées uniquement d'images restent actives lorsque le texte résolu est vide. Les entrées enregistrées de fournisseur utilisent les surcharges Ephemeral par chat et consomment un décompte lors de leur inclusion dans un tour réel ; les aperçus laissent les compteurs inchangés. Les entrées en ligne n'ont aucun compteur persistant. Les fournisseurs ne font pas avancer l'état natif sticky, cooldown ou delay, et conservent l'état existant des entrées des lorebooks qu'ils couvrent. Les entrées de fournisseur ne comptent pas dans le budget de tokens de lorebook du moteur : c'est le package qui les a choisies et qui gère son propre budget de récupération.

Les fournisseurs partagent le délai par défaut de 2 s du contexte de prompt. Le paramètre `timeoutMs` de l'enregistrement peut le porter jusqu'à 5 s ; un délai explicite de l'appelant a priorité, dans les mêmes limites. Une exception, un délai dépassé, un champ `entries` mal formé qui n'est pas un tableau, ou un fournisseur libéré ou remplacé avant son tour ou pendant l'exécution de son gestionnaire (un résultat périmé est écarté) restitue uniquement les lorebooks revendiqués de ce package à l'analyse native. Les fournisseurs traitent les revendications que l'analyse elle-même a exclues ; le résolveur de revendications n'est pas rappelé. Seule exception au retour des lorebooks à l'analyse native : un lorebook également revendiqué par un package sans fournisseur reste confié au contributeur de contexte de prompt de ce package (et à son repli sur les lorebooks revendiqués en cas d'échec), afin qu'un fournisseur défaillant ne l'insère pas une seconde fois dans le prompt. L'aperçu du preset n'exécute ni contributeurs ni repli : il sélectionne donc une seule fois les revendications des packages disposant d'un fournisseur, à la fois pour l'exclusion et pour la distribution. Les lorebooks revendiqués par un package sans fournisseur restent ainsi dans son analyse native, un fournisseur enregistré après la sélection n'est pas exécuté pour cette analyse, et un fournisseur libéré après celle-ci restitue ses lorebooks. Les exclusions de l'utilisateur et de l'hôte restent en vigueur. Un retour réussi `{ entries: [] }` traite les lorebooks revendiqués sans analyse de repli. `handledLorebookIds` couvre par défaut toutes les revendications du package ; un sous-ensemble explicite laisse les autres lorebooks revendiqués à l'analyse native. Les contributeurs de contexte de prompt de l'API 1.849 conservent leur nouvelle analyse existante des lorebooks revendiqués.

<a id="capability-api-1849-lorebook-management-for-packages"></a>

### Capability API 1.849 : gestion des lorebooks pour les packages

Pour les packages qui gèrent eux-mêmes des lorebooks, comme Lorebook Manager : son graphe, sa récupération et sa mise à jour après chaque tour.

**Lectures et écritures d'entrées** sur `api.runtime.resources` (toutes facultatives, détecte donc leur présence) :

- `listLorebookSummaries(lorebookIds?)` renvoie les lorebooks avec leurs entrées sous forme de résumés : `name`, `description`, `tag`, `keys`, `secondaryKeys`, `enabled`, `constant`, `locked`, `relationships` et `updatedAt`, sans contenu. Utilise-la pour le routage, les graphes et un passage peu coûteux du modèle sur de nombreuses entrées.
- `createLorebookEntry(lorebookId, entry)` crée une entrée et la renvoie, identifiant inclus.
- `updateLorebookEntry(entryId, patch)` ne modifie que les champs nommés dans le correctif et renvoie l'entrée, ou `null` pour un identifiant inconnu. Une entrée verrouillée est refusée, sauf si le correctif se contente de la déverrouiller.
- Les deux écritures sont validées par le schéma de l'éditeur de lorebook (un champ mal formé lève une exception, un champ inconnu est écarté) et maintiennent synchronisé le lorebook intégré d'un personnage, comme les enregistrements propres à l'éditeur.

**Revendications de lorebooks.** `api.registerLorebookClaims(resolver)` nécessite la permission `prompt-context`. À chaque analyse, le moteur appelle `resolver({ chatId, chatMode, chatMeta })`, et les identifiants de lorebook renvoyés sont ignorés par l'analyse propre du moteur dans ce chat. Un lorebook revendiqué est écarté quelle que soit la manière dont il est attaché (chat, personnage, persona ou global), tout comme ses entrées `current_location` de World Maps. Utilise-la lorsque le package injecte lui-même ces lorebooks via son contributeur de contexte de prompt, afin qu'ils ne soient pas injectés deux fois.

- Le résolveur doit être synchrone et peu coûteux : réponds donc à partir d'un état que le package garde en mémoire (par exemple ses liaisons de chat). Un résolveur qui lève une exception ou renvoie une promesse ne revendique rien.
- Rien n'est écrit dans le chat. Les revendications prennent fin lorsque le package est désactivé ou désinstallé, et ne s'appliquent pas dans les salons multijoueurs hébergés, où le contexte des packages ne s'exécute pas.
- Les revendications s'appliquent aux analyses qui construisent le prompt (génération, Peek prompt d'un chat, nouvelles tentatives, analyse de test de lorebook) et au contexte de lorebook qu'y lisent les agents. L'aperçu propre à l'éditeur de preset construit le prompt directement et n'exécute aucun contexte de package : il garde donc les lorebooks revendiqués dans son analyse native. Un chat Roleplay avec Advanced memory activé fait exception : son aperçu passe par l'exécution à blanc, qui exécute le contexte des packages et applique les revendications. Elles ne masquent pas un lorebook aux vérifications d'appartenance, à `{{include::}}`, aux déclencheurs de lorebook des agents ni aux entrées que l'utilisateur choisit explicitement (configuration Game, choix de lore Game).
- L'analyse s'exécute avant les contributeurs : un lorebook revendiqué n'est donc injecté que par le package. Si son contributeur lève une exception, dépasse son délai ou n'est pas enregistré au moment du tour, le moteur réanalyse les lorebooks revendiqués de ce package comme il l'aurait fait sans la revendication (mots-clés, constantes, entrées du lieu actuel ; ni embeddings ni énoncés de décision), dans la limite de ce que l'analyse du tour a laissé du budget de tokens des lorebooks, et place le résultat là où le texte du package serait allé, afin qu'aucun lore ne soit perdu. Un lorebook livré pendant ce tour par un autre détenteur de revendication n'est pas réanalysé, pas plus qu'un lorebook couvert pendant l'analyse par un fournisseur de lorebook 1.850 (qu'il l'ait placé ou restitué à l'analyse native). Les entrées rétablies comptent comme celles du tour : un tour de groupe Individual écarte toujours celles limitées à un autre personnage, et leurs images sont incluses. Une exception : une Conversation de groupe Individual qui analyse les lorebooks par intervenant ne bénéficie pas de nouvelle analyse ce tour-là. Renvoie tout de même ton résultat local lorsqu'un appel facultatif au modèle échoue : le repli est un filet de sécurité, pas le fonctionnement normal.
- La section Lorebooks du chat affiche "Handled by <package name>" sur un lorebook revendiqué. `GET /api/chats/:id/lorebook-claims` renvoie `{ claims: [{ packageId, packageName, lorebookIds }] }`.

**Délai prolongé pour les contributeurs.** `api.registerPromptContext(contributor, { timeoutMs })` peut demander un délai compris entre les 2 s par défaut et 5 s, pour un contributeur qui effectue un appel au modèle sur ses candidats. Chaque seconde retarde la réponse : renvoie donc un repli local quand l'appel traîne, et ne demande que ce dont il a besoin.

**EntityRef.** Les clés de `LorebookEntry.relationships` sont des identifiants d'entrée nus, ou des références typées `<kind>:<id>` vers d'autres objets : `char:`, `persona:`, `book:`, `loc:`, `npc:`, `item:`, `itemdef:`, `lore:`. `@marinara-engine/shared` exporte `parseEntityRef`, `formatEntityRef`, `toRelationshipKey` (stocke les entrées à nu, tout le reste typé ; un identifiant d'entrée qui se lirait comme autre chose, tel que `loc:5` ou `lore:abc`, garde le préfixe explicite `lore:`) et `remapEntryRelationships`. Dupliquer un lorebook réassocie les liens entre ses propres entrées tout en conservant tous les autres liens. Avant 1.849, les liens vers une fiche, un persona ou un autre lorebook étaient perdus.

<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>

### Capability API 1.848 : sélecteurs de l'hôte, fenêtre flottante et liens profonds vers les éditeurs

`__MARINARA_HOST__.components` ajoute les sélecteurs partagés avec recherche (`CharacterSelect`, `LorebookPickerField`, `LorebookListField`, `LorebookPickerWindow`, `PickerField`, `PickerListField`, `PickerListWindow`) et `FloatingWindow`. Les packages rendus dans une vue détaillée d'agent reçoivent aussi `onOpenCharacter(characterId)` et `onOpenPersona(personaId)` aux côtés de `onOpenLorebook(lorebookId, entryId?)`, où le passage de `entryId` amène directement sur cette entrée de lorebook et la déplie. Aucune permission requise.

<a id="capability-api-1847-switched-off-lorebook-folders"></a>

### Capability API 1.847 : dossiers de lorebook désactivés

Chaque enregistrement renvoyé par `runtime.resources.listLorebooks()` comporte `disabledFolderIds` : les identifiants des dossiers désactivés et de tous les dossiers contenus dans l'un d'eux. En cours de jeu, toute entrée dont le `folderId` figure dans cette liste est ignorée, quelle que soit la valeur de son propre champ `enabled` ; un package qui construit des prompts à partir d'entrées de lorebook doit donc l'ignorer aussi. Les anciens moteurs omettent ce champ : considère une liste absente comme l'absence de dossier désactivé, ou déclare 1.847.

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

<a id="capability-api-1853-add-and-change-wardrobe-items"></a>
### Capability API 1.853 : ajouter et modifier des éléments de garde-robe

Les paquets peuvent ajouter une tenue ou une forme à une fiche de personnage ou de persona, et modifier un élément existant. Les deux opérations nécessitent `character-write`. Elles s'exécutent à tour de rôle avec les enregistrements de la même fiche par l'éditeur. Aucune des deux méthodes ne prend la version de la fiche en paramètre. Les anciennes versions du moteur ne proposent pas ces méthodes : vérifie qu'elles existent. La suppression est impossible, car les chats enregistrent les identifiants des éléments.

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })` ajoute l'élément en fin de liste et le renvoie sous la même forme que `list`, avec son nouvel identifiant. `kind` vaut `"outfit"` ou `"form"`.
- `wardrobe.updateItem(ownerId, itemId, changes)` modifie les champs indiqués et renvoie l'élément. `null` vide `summary`, `description`, `tags` ou `triggerTags`. L'identifiant reste le même. `itemId` doit être un identifiant, pas un nom.
- `list` expose aussi le nouveau champ `summary`. C'est la description d'une ligne que Character Tracker et Persona Stats lisent quand ils choisissent des tenues. Si elle est vide, ils lisent le début de `description`. Elle est limitée à 120 caractères.
- `default: true` fait de l'élément la tenue par défaut à la place de l'ancienne, pour les tenues seulement. `false` lui retire ce rôle. Comme avec `setTags`, les valeurs de `triggerTags` absentes de `tags` sont écartées.
- Les paquets ne peuvent pas écrire d'images ni de dossiers de sprites. Les champs auxquels les paquets n'ont pas accès restent tels qu'ils ont été enregistrés, tout comme les éléments que l'appel ne touche pas.
- Les deux méthodes lèvent une erreur si le propriétaire ou l'élément est inconnu, si un champ est inconnu ou mal formé, si un nom ou un type manque (`addItem`), si une forme est marquée comme tenue par défaut ou si la garde-robe est pleine. Rien n'est alors enregistré.

### Capability API 1.846 : ouvrir les guides d'un package depuis la page d'un agent

Chaque vue détaillée d'un package installé (`view="detail"`) reçoit `onOpenDocs?: (guideId?: string) => void` dans `capabilityProps`. Appelle `onOpenDocs()` pour ouvrir la fenêtre de documentation du package sur sa présentation, ou passe l'identifiant d'une rubrique enregistrée (comme `onOpenDocs("setup")`) pour l'ouvrir directement. Les slugs absents ou invalides renvoient à `"overview"`. Les anciens moteurs laissent `onOpenDocs` indéfini : vérifie donc `props.onOpenDocs?.(...)` avant l'appel, ou déclare `1.846`.

Les packages qui utilisent `"header": "engine"` affichent aussi automatiquement le bouton en forme de livre **Lire le fonctionnement de cet agent** du moteur dans l'en-tête, à côté de **Gérer le package**.

### Capability API 1.845 : Forms et tenue par défaut, mots-clés de Form

- Quand un personnage porte une Form dont la description remplace Appearance, la tenue par défaut de la fiche est retirée. `wardrobe.active(ownerId, { chatId })` renvoie alors `outfit: null` sans `outfitIsDefault`, sauf si le chat a choisi une tenue à porter par-dessus la Form. Une Form sans texte garde la tenue par défaut. Choisir la tenue par défaut là où elle serait portée de toute façon renvoie `outfitIsDefault: true`.
- Les Forms acceptent aussi les tags mots-clés : `wardrobe.list` donne aux Forms leurs `triggerTags`, et `wardrobe.setTags` les conserve. Les anciens Engine ignorent les mots-clés des Forms.

### Capability API 1.844 : le joueur du chat

Le joueur d'un chat peut être une fiche de Personas ou une fiche incarnée depuis Characters, et une fiche peut passer d'une bibliothèque à l'autre sans quitter ses chats. `getChat` et `listChats` donnent maintenant à chaque chat `player` : l'`id` de la fiche et la `library` où elle se trouve actuellement, ou `null` quand le chat n'a pas de joueur ou que sa fiche n'existe plus.

`personaId` reste le champ Personas enregistré. Il est vide quand l'utilisateur incarne une fiche depuis Characters, et il contient encore l'identifiant d'un persona après son déplacement vers Characters : lis donc `player` pour savoir qui l'utilisateur incarne. Les anciens Engine omettent `player` ; utilise alors `personaId` comme solution de repli.

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843 : tags mots-clés

Les tags d'une tenue peuvent servir de mots-clés (ceux d'une Form aussi, depuis 1.845). Quand l'un des deux derniers messages nomme un mot-clé (un mot entier, sans distinction de casse), `<current_wardrobe>` rappelle au narrateur que le propriétaire possède cette tenue ou cette Form, au plus trois par personne et par tour. Les tags eux-mêmes ne sont jamais envoyés au modèle.

- `wardrobe.list(ownerId)` donne à chaque élément `triggerTags` : les tags qui servent de mots-clés, un sous-ensemble de `tags`, vide s'il n'y en a aucun (et pour les formes avant 1.845). Les anciens Engine omettent le champ.
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })` définit les tags qui servent de mots-clés. Les valeurs absentes de `tags` sont retirées. Les Forms les acceptent depuis 1.845. Sans `triggerTags`, les mots-clés enregistrés restent tant que leur tag reste présent : retirer un tag retire donc son mot-clé. L'appel renvoie toujours les tags tels qu'ils sont enregistrés ; lis `list` pour les mots-clés. Les anciens Engine ignorent les options.

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842 : la tenue par défaut

Une fiche peut marquer une tenue comme tenue par défaut : celle qu'un chat porte tant qu'il ne choisit aucune tenue. Elle fonctionne comme une tenue choisie dans le prompt et pour les images et les sprites, mais n'ajoute aucun rappel après l'historique.

- `wardrobe.list(ownerId)` marque cet élément avec `default: true`. Les autres éléments, et les anciens Engine, omettent le champ.
- `wardrobe.active(ownerId, { chatId })` renvoie la tenue par défaut comme `outfit` quand le chat n'en a choisi aucune, avec `outfitIsDefault: true`. Quand le chat a retiré la tenue, y compris celle par défaut, `outfit` vaut `null` et `outfitOff: true`.
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })` efface le choix, ce qui remet la tenue par défaut. `setActive(ownerId, { chatId, outfitOff: true })` retire la tenue, y compris celle par défaut. Passer à la fois `outfitOff` et un `outfitId` lève une erreur. Les anciens Engine ignorent `outfitOff` : vérifie donc `capabilityApi` d'abord si cela compte.

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841 : tags de garde-robe

Les éléments de garde-robe peuvent porter des tags, comme `date`, `formal` ou `sportswear`. Les utilisateurs les ajoutent dans l'éditeur de fiche pour étiqueter les tenues, et ils ne sont jamais envoyés à un modèle : un package peut donc choisir ou trier les tenues par tag sans appel au modèle.

- Les éléments de `wardrobe.list(ownerId)` ont `tags` : un tableau de chaînes, vide si l'élément n'en a aucun. Les anciens Engine omettent le champ.
- `wardrobe.setTags(ownerId, itemId, tags)` remplace les tags d'un élément et laisse le reste de la fiche intact. Il renvoie les tags tels qu'ils sont enregistrés : espaces de début et de fin retirés, 40 caractères au plus par tag et 20 tags par élément, doublons retirés sans distinction de casse (la première écriture reste). `[]` les efface. L'appel attend son tour avec les enregistrements de cette fiche par l'éditeur et n'exige aucune version de fiche. Il exige `character-write` et lève une erreur pour un propriétaire ou un élément inconnu. Les anciens Engine ne proposent pas cette méthode : vérifie donc sa présence.

Comme toute écriture de package sur une fiche, un changement de tags peut être écrasé quand l'utilisateur enregistre un brouillon d'éditeur de cette fiche ouvert avant le changement ; l'éditeur envoie sa garde-robe entière. Utilise `setTags` plutôt que `resources.updateCharacterExtensions` pour les tags : ce dernier appel remplace la valeur `wardrobe` entière, donc tout élément que le package n'a pas renvoyé est perdu.

Par exemple, un agent d'application habille deux villageois pour un rendez-vous avec l'une de leurs tenues `date`, et un package de gestion étiquette une garde-robe encore sans tags en une seule fois :

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

<a id="capability-api-1840-package-calls-follow-the-connections-prompt-caching"></a>

### Capability API 1.840 : les appels de package suivent la mise en cache des prompts de la connexion

Un appel `chatComplete` passé par `api.runtime.languageModels` suit les réglages **Enable prompt caching**, **Cache depth** et **Extended token caching (1 hour)** de sa connexion, comme tout autre appel sur cette connexion. Les sections 1.814 et 1.815 décrivent l'effet de chaque réglage sur un appel de package.

Avant 1.840, Anthropic mettait en cache un appel marqué même quand la mise en cache de la connexion était désactivée, mais jamais un appel non marqué ; OpenRouter ne recevait aucun `cache_control` sur un appel de package ; Claude (Subscription) ne prenait le cache d'une heure de la connexion que sur les appels marqués, et jamais `"5m"` ; enfin, `cacheTtl` l'emportait sur le cache d'une heure de la connexion. Un package n'a rien à changer. Déclare 1.840 uniquement si le package dépend de ce comportement.

### Capability API 1.839 : garde-robe

`api.runtime.wardrobe` lit la garde-robe définie dans la fiche d'un personnage ou d'un persona. Une propriété `wardrobe` absente signale un ancien Engine. Un agent d'application peut garder les choix de vêtements dans sa propre sauvegarde sans modifier ceux d'un chat.

- `list(ownerId)` renvoie des éléments `{ id, name, kind, description, spriteFolder, pictures }`. `kind` vaut `"outfit"` ou `"form"`, `description` est le texte de l'élément, et `spriteFolder` est le nom du dossier lié, ou null s'il n'est pas lié ou s'il a été supprimé. Les images portent un `index` et un `label` facultatif tiré de la légende enregistrée, jamais un chemin de stockage. Un propriétaire inconnu renvoie une liste vide.
- `readPicture(ownerId, itemId, index)` renvoie `{ base64, mimeType }`, ou null si l'image n'existe plus. Ces lectures ne demandent aucune permission.
- `active(ownerId, { chatId })` lit les valeurs `{ outfit, form }` du chat avec `chat-read`. Les chats absents et les identifiants d'éléments périmés donnent des emplacements null.
- `setActive(ownerId, { chatId, outfitId?, formId? })` change les choix du chat avec `chat-write`. Les emplacements omis restent tels quels ; null efface un emplacement. Chaque identifiant doit désigner un élément existant du type correspondant. Le narrateur, Illustrator et les sprites suivent le nouveau choix à partir de la prochaine réponse. Un chat ouvert l'affiche une fois le chat rechargé, ce qu'il fait après chaque réponse : un changement fait pendant un tour (par un agent tracker) apparaît donc avec cette réponse ; un changement fait pendant que le chat est inactif apparaît à la suivante.

`sprites.resolve` accepte aussi `wardrobeItem`, l'identifiant de l'élément. Son dossier existant passe avant `outfit` ; un élément inconnu ou un dossier supprimé laisse la correspondance de tenue habituelle en place. Il suit la même règle de dossier que le chat : les Outfits autorisent des remplacements pour les expressions manquantes, tandis qu'une Form reste dans son dossier pour une famille de sprites que ce dossier contient. La route client `/api/sprites/:ownerId/match` accepte le même paramètre.

Par exemple, un agent d'application habille un villageois en "Rain gear" dans sa propre sauvegarde et affiche le sprite heureux de cette tenue. Si aucun sprite enregistré ne correspond, il lit les images de garde-robe comme références pour générer une image :

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

<a id="capability-api-1838-persona-records-carry-the-card"></a>

### Capability API 1.838 : les enregistrements de persona contiennent la fiche

`runtime.resources.listPersonas()` et `createPersona()` renvoient un persona comme `listCharacters()` renvoie un personnage :

- `data` est la fiche rédigée du persona (un objet CharacterData). Le nom, la description, la personnalité, le scénario, l'exemple de dialogue et les tags sont à son niveau supérieur ; le passé, l'apparence, About me, les couleurs, l'apparence pour les images et les barres d'état (`personaStats`) sont dans `data.extensions`.
- `comment`, `avatarPath`, `isActive` (le texte enregistré `"true"` / `"false"`), `createdAt` et `updatedAt` sont sur l'enregistrement.
- `data.avatarPath` reprend l'`avatarPath` de l'enregistrement, si bien qu'un package qui lit encore la ligne à plat conserve le vrai chemin du portrait. C'est une copie de compatibilité, qui ne fait pas partie de la fiche : lis `avatarPath` sur l'enregistrement.

Avant 1.838, `data` était la ligne à plat du persona (`data.appearance`, `data.tags` en texte JSON). Lis les deux formes, en préférant les champs de l'enregistrement et `data.extensions.<key>`, pour qu'une seule version de package fonctionne sur les Engines anciens et récents. Les écritures (`createPersona`, `updatePersona`) prennent les mêmes champs qu'avant.

<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>

### Capability API 1.858 : nettoyer le texte à lire comme le fait Speak

`services.tts.ttsService.cleanSpeechText(text)` renvoie le texte à prononcer pour une réplique, une fois nettoyé selon les réglages TTS que l'utilisateur a enregistrés. Speak et la lecture automatique font passer chaque réplique par ce même nettoyage : un package qui fait lire ses propres répliques avec `speak` ou `speakSequence` saute donc ce que l'utilisateur a choisi d'y ignorer, comme le texte entre crochets, le contenu des balises et les blocs de code, et retire le Markdown et les balises de scène. La méthode renvoie `""` quand il ne reste rien à dire : ignore alors cette réplique.

- Elle est synchrone. Elle lit les réglages que Speak a déjà chargés et n'appelle jamais le serveur. Tant qu'ils ne sont pas chargés, les réglages par défaut s'appliquent.
- Le résultat est du texte simple sur une seule ligne, destiné à la synthèse. Continue d'afficher le texte d'origine.
- Elle ne fait que nettoyer le texte. Elle ne repère pas les dialogues pour **Only read dialogues** (lire uniquement les dialogues), ne répartit pas une réponse entre locuteurs et ne choisit pas de voix ; Speak s'en charge séparément. Quand **Only read dialogues** est activé, `cleanSpeechText('She walks. "Hello."')` renvoie toujours la narration : un package qui fait lire la narration décide donc lui-même s'il la saute.
- Passe le texte nettoyé à la fois à `prepareAudio` et au `speak` ou `speakSequence` qui suit. Le cache retrouve un clip par son seul `cacheKey` : un clip préparé à partir du texte brut serait donc lu à la place de la réplique nettoyée.

Aucune permission n'est nécessaire. Les anciens moteurs n'ont pas cette méthode : vérifie donc `typeof ttsService.cleanSpeechText === "function"` et garde ton propre nettoyage comme solution de repli. Déclare 1.858 uniquement si le package ne peut pas fonctionner sans elle.

<a id="capability-api-1835-prepare-voice-clips-ahead"></a>

### Capability API 1.835 : préparer des clips de voix à l'avance

`services.tts.ttsService.prepareAudio(text, options?)` crée le clip d'une réplique dans le cache audio partagé sans le lire. Appelle-la avec le même texte et les mêmes options qu'un futur `speak` ou `speakSequence` : `cacheKey`, `cacheAliases`, `voice`, `speaker`, `tone` et `audioConnectionId`. Cet appel commence alors la lecture tout de suite, sans seconde synthèse.

- Un clip déjà en cache, ou en cours de création par un autre appel, n'est pas recréé.
- La lecture n'est jamais arrêtée ni modifiée : un package peut donc préparer les répliques suivantes pendant qu'une autre est lue.
- Une réplique sans texte ou sans `cacheKey` est ignorée, car rien ne pourrait retrouver son clip.
- `options.signal` arrête seulement l'attente. La synthèse déjà envoyée continue et est mise en cache, sauf si `abortCacheGenerationOnAbort` est défini.

Aucune permission n'est nécessaire. Les anciens moteurs n'ont pas cette méthode : vérifie donc `typeof ttsService.prepareAudio === "function"` et continue à faire lire les répliques à mesure qu'elles apparaissent. Déclare 1.835 uniquement si le package ne peut pas fonctionner sans elle.

<a id="capability-api-1834-saved-sprites-and-the-artwork-rule"></a>

### Capability API 1.834 : sprites enregistrés et règle de choix des images

`api.runtime.sprites` lit les sprites enregistrés d'un personnage ou d'un persona, pour qu'un package utilise les images que l'utilisateur possède déjà avant d'en dessiner de nouvelles. Aucune permission n'est nécessaire. Les anciens moteurs ne proposent pas cette API : vérifie donc sa présence.

- `list(ownerId)` : tous les sprites enregistrés sous la forme `{ handle, kind, name, label, folder, url, mimeType }`. `kind` vaut `"expression"` (un visage) ou `"full-body"`. `folder` est le dossier de sprites dans lequel il est rangé, que les utilisateurs nomment souvent d'après une tenue. Les sprites SVG sont exclus, car aucun modèle d'image ne les lit.
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })` : applique la règle de choix des images en vérifiant les éléments suivants dans l'ordre.
  1. `selected` : l'identifiant d'un sprite enregistré choisi par l'utilisateur, par exemple l'image d'une tenue équipée. Il est prioritaire tant qu'il existe : `{ source: "selected", sprite }`.
  2. Un sprite enregistré qui représente déjà la demande : `{ source: "library", sprite, match }`. L'expression (ou la pose, pour le corps entier) doit correspondre par son nom, et la tenue par le nom du dossier ou une partie du nom (`happy_winter_coat`, voir [variantes de nom](../characters/sprites.md#name-variants)). Sans expression, l'image au repos de la tenue (neutre, au repos, par défaut) convient. La bonne expression dans une autre tenue ne convient pas.
  3. Des sprites enregistrés à partir desquels dessiner : `{ source: "reference", references }`, jusqu'à `maxReferences` (1 à 4, 4 par défaut), les meilleurs d'abord : les images de la tenue elle-même, l'expression dans une autre tenue, puis le visage au repos et le corps entier au repos. Lis-les avec `read` et transmets-les comme `referenceImages` à `integrations.images.generate`.
  4. `{ source: "none" }` : dessiner à partir de la description du personnage.
- `read(ownerId, handle)` : `{ base64, mimeType, transparent }`, ou null quand le sprite n'existe plus. `transparent` indique que l'image a déjà un arrière-plan transparent : garde-la telle quelle, sans la soumettre à la suppression d'arrière-plan.

Les images que le package conserve lui-même pour un choix explicite, comme les tenues d'Otome Hearth ou les vêtements saisonniers de Life Sim, passent avant tout cela et ne nécessitent aucun appel. Une vue cliente obtient la même réponse via `GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat`.

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

<a id="capability-api-1816-animated-gif-images"></a>

### Capability API 1.816 : images GIF animées

`images.generate` accepte `animation: { frameCount?, frameDurationMs? }` dans la requête et renvoie alors un seul GIF en boucle : `mimeType: "image/gif"`, `ext: "gif"`, que `images.save` enregistre sous forme de fichier `.gif`. `{}` utilise les valeurs par défaut du moteur, 9 images de 200 ms. Le moteur ramène `frameCount` entre 2 et 12 et `frameDurationMs` entre 20 et 2 000 par pas de 10, et choisit lui-même la taille des images : la plus petite image valide aux proportions de `width` et `height`, par exemple 816x816 pour un carré ou 608x1088 pour le format 9:16. Douze images de cette taille restent sous les 8 294 400 pixels documentés par OpenAI.

Seuls GPT Image 2.6 Flare et Sunburst (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`), sur une connexion OpenAI, génèrent des GIF. Un GIF est dessiné à partir du seul prompt : OpenAI ne génère des GIF que sur `/v1/images/generations`, qui n'accepte aucune image. Le moteur refuse les requêtes suivantes avant toute place en file d'attente et tout appel payant, avec une erreur dont le `code` vaut `"animation-unsupported"` :

- Une connexion qui ne peut pas générer de GIF (ChatGPT (Codex login), OpenRouter, NanoGPT, ToAPIs, ou tout autre service ou modèle) : "This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection."
- Une image, c'est-à-dire une entrée `referenceImage` ou `referenceImages` non vide, ou `referenceIsCanvas: true` : "A GIF is drawn from the prompt alone, so it can't start from a picture."

Un tableau `referenceImages` vide ou une chaîne vide ne compte pas comme une image. `POST /api/characters/avatar-generation` accepte le même champ `animation` dans son corps et répond à ces refus par une erreur 400 `{ error, code: "animation-unsupported" }`. Sinon, son `image` est une URL `data:image/gif;base64,…`.

Une requête de GIF à laquelle le service répond par une image fixe échoue avec "The image service sent back a still picture instead of a GIF." Cette réponse a déjà été payée : le moteur la compte donc comme une tentative échouée, et la connexion de secours de la requête est essayée une fois si elle peut générer des GIF. Une connexion de secours qui ne peut pas générer de GIF est ignorée. Les paramètres personnalisés de la connexion peuvent ajouter des options comme `complexity` et définir `quality`, comme pour les images fixes, mais ils ne peuvent pas changer le modèle, la taille ou les images du GIF, ni ajouter `background`, `output_compression`, `stream`, `partial_images`, `response_format` ou `prompt_rewriter`. Une requête de GIF n'envoie `quality` que si sa valeur est `low`, `medium`, `high`, `xhigh` ou `max` ; avec la valeur par défaut (Auto), elle omet le champ, si bien que la valeur par défaut d'OpenAI s'applique.

Un ancien moteur ignore `animation` et génère une image fixe, que tu paies quand même. Vérifie le moteur avant de faire la demande, pour ne pas payer une image fixe dont tu ne voulais pas :

- Un bundle client lit `__MARINARA_HOST__.capabilityApi`.
- Un package serveur lit `api.runtime.capabilityApi`, apparu en 1.816. Les anciens moteurs l'omettent : une valeur absente signifie donc un ancien moteur.

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

Sur un moteur 1.816, intercepte `code === "animation-unsupported"` pour générer une image fixe à la place. Ne déclare 1.816 que si le package ne peut pas fonctionner sans GIF. Aucune permission n'est nécessaire.

<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>

### Capability API 1.817 : signaler à un package qu'une branche de chat a été créée

Le service `long-term-memory:runtime` peut ajouter une méthode facultative `chatBranched({ chatId, parentChatId })`.
Le moteur l'appelle une fois et attend son résultat quand une branche de chat est créée, après que la route des branches a fini
de copier (messages, métadonnées et instantanés) et avant de renvoyer le nouveau chat : les messages de la branche et les
métadonnées `branchParentChatId` sont donc déjà lisibles pendant l'appel. Un package peut s'en servir pour corriger la copie
avant que quiconque la lise.

Les erreurs et les appels qui durent plus de quelques secondes sont journalisés et ignorés ; la branche est renvoyée dans
tous les cas. Sans cette méthode, rien ne change. Les anciens moteurs ne l'appellent
jamais, le package doit donc aussi fonctionner sans cet appel. Aucune permission n'est nécessaire.

<a id="capability-api-1818-embeddings-from-a-connection-the-package-chooses"></a>

### Capability API 1.818 : embeddings depuis une connexion choisie par le package

`api.runtime.embeddingsFor(connectionId)` résout les embeddings depuis une source nommée par un réglage du package, au lieu de la connexion de l'agent que suit `resolveEmbeddings()`. Contrairement à `resolveEmbeddings()`, il ne se rabat jamais sur la valeur par défaut **Embeddings** de l'application.

| `connectionId` | Résolution |
| --- | --- |
| `null` | Le modèle d'embedding local MiniLM intégré. |
| Un identifiant de connexion | La source d'embedding propre à cette connexion : ses **Fournisseur d'embedding**, **URL du point de terminaison d'embedding** et modèle d'embedding, tels que les résout **Tester l'embedding**. |
| Un identifiant ne correspondant à aucune connexion, ou une connexion sans source d'embedding utilisable | `null`. L'appel journalise et se termine ; il ne lève pas d'exception. |

L'hôte renvoyé a la même forme que `resolveEmbeddings()` : `spaceId`, `label` et `embed(texts, signal?, inputType?)`, avec les mêmes limites (128 textes, 200 000 caractères au total) et le type d'entrée de 1.68. `embed` renvoie `null` quand l'appel échoue. Chaque source a son propre `spaceId` : recalcule donc les embeddings des vecteurs stockés quand le réglage change.

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

Les anciens moteurs n'ont pas cette méthode, donc vérifie qu'elle existe avant de l'appeler et prévois une solution de repli comme dans l'exemple. Ne déclare 1.818 que si le package ne peut pas fonctionner sans elle. Aucune permission n'est nécessaire.

<a id="capability-api-1820-showing-a-package-in-agent-activity"></a>

### Capability API 1.820 : afficher un package dans l'activité des agents

L'emplacement `chat-activity` place ta propre carte dans le panneau d'activité des agents du chat, celui que l'icône d'activité des agents
ouvre, dans le tiroir du chat et dans le Tracker panel. Déclare-le dans `contributions.slots` et enregistre une vue `activity` ;
le moteur monte un élément pour chaque package actif qui a un point d'entrée client et que le chat exécute
(l'identifiant du package figure parmi les agents activés du chat). Il vient après l'état et les sorties des agents, avant les
sorties enregistrées des agents personnalisés.

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

L'élément reçoit `chatId` et `onOpenAgentSettings()`, qui ouvre la page d'agent propre au package, ainsi que les props habituelles
d'identité de capacité et de localisation. Le moteur n'ajoute aucun cadre autour de l'élément : dessine ta propre carte et ne rends rien
quand tu n'as rien à afficher. Une fois ton code client chargé, un élément vide ne prend aucune place. Tant qu'une carte de package
est montée, le panneau n'affiche pas "Aucune activité d'agent pour le moment" : affiche donc ton propre message d'inactivité si tu en veux un.

La déclaration de version est requise : un moteur antérieur à 1.820 refuse le manifeste, donc un package qui déclare `chat-activity` déclare
1.820.

<a id="showing-that-a-package-is-busy-or-needs-attention"></a>

#### Signaler qu'un package travaille ou demande de l'attention

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })` active l'icône d'activité
des agents pour ce chat (`packageId` est l'`id` de ton manifeste), où qu'elle soit (le tiroir du chat, sa fenêtre détachée et le Tracker panel). Tant qu'un
package signale `busy: true`, l'icône tourne comme pour les agents du chat ; `alert: true` affiche son point. Un
champ omis garde sa valeur, et une entrée dont les deux valeurs sont false est supprimée. Les signaux sont conservés par chat : changer
de chat n'affiche donc que ceux du chat choisi.

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

Le moteur n'efface jamais un signal de lui-même, même quand ton élément `activity` est démonté (l'icône compte surtout
quand le panneau est fermé) : c'est à ton package de l'effacer, et un rechargement ou `reset()` efface tout. Changer de chat le conserve. Un package occupé ou
signalant une alerte compte aussi comme une activité : le panneau n'affiche donc pas "Aucune activité d'agent pour le moment" ; associe le signal à une carte `activity`
pour que le panneau ait quelque chose à afficher. Les anciens moteurs
n'ont pas cette méthode, donc vérifie qu'elle existe, comme ci-dessus. Ne déclare 1.820 que si le package ne peut pas fonctionner sans elle.
Aucune permission n'est nécessaire.

<a id="capability-api-1833-list-a-chats-world-state-snapshots"></a>

### Capability API 1.833 : lister les instantanés de World State d'un chat

`persistence.getGameState(chatId)` renvoie seulement le dernier World State validé. `persistence.listGameStates(chatId)`
renvoie l'instantané validé du swipe actif de chaque message, dans l'ordre des messages, chacun sous la même forme d'enregistrement que
`getGameState`. Un package peut lire la date dans l'histoire que le tracker a enregistrée pour n'importe quel message au lieu de demander à un modèle de
la retrouver dans le texte.

Un message sans instantané validé, un instantané enregistré pour un swipe que l'utilisateur n'a pas conservé, un instantané dont le message a été
supprimé et un instantané sans lien avec un message sont exclus : la dernière entrée peut donc différer de `getGameState`. Cette méthode nécessite
la permission `chat-read`, comme `getGameState`, et fonctionne en lecture seule. Les anciens moteurs n'ont pas cette méthode,
donc vérifie qu'elle existe, comme ci-dessus. Ne déclare 1.833 que si le package ne peut pas fonctionner sans elle.

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

<a id="capability-api-1391-advanced-memory-scene-summaries-and-the-memory-block"></a>

### Capability API 1.391 : résumés de scène d'Advanced memory et bloc de mémoire

`persistence.listChatSummaries(chatId)` renvoie aussi `advancedMemory` : les résumés de scène d'Advanced memory du chat qui sont activés et terminés,
dans l'ordre où ils ont été écrits ; une scène résumée à nouveau passe à la fin,
utilise donc `startMessageId` pour suivre l'ordre de l'histoire. Chacun a ses propriétés `id`, `sceneId`, `kind` (`"scene"`), `title`,
`content`, `timeline`, `startMessageId`, `endMessageId`, `audienceCharacterIds`, `sourceFingerprint`,
`updatedAt` et `memory`. Les anciens chats peuvent contenir plusieurs copies d'une même scène avec le même `sceneId`.
Les enregistrements de résumés constants ou temporaires, d'extraits et de souvenirs personnels ne sont pas listés.

Le service `long-term-memory:runtime` peut ajouter une méthode facultative `summaryMemoryInstruction()` qui
renvoie un paragraphe, ou `null`. Quand le chat liste Long-Term Memory comme agent actif, le moteur
ajoute ce paragraphe à chaque requête de premier passage pour un résumé de scène (chaque partie d'une scène découpée
en plusieurs parties) et demande une chaîne `"memory"` dans la même réponse JSON. Il stocke cette chaîne telle quelle et la renvoie dans `memory` ; le moteur ne l'analyse
jamais, son format relève donc du package. Une scène résumée en plusieurs parties reçoit le bloc de chaque partie, les blocs étant séparés
par une ligne vide ; les requêtes de combinaison ne voient jamais ces blocs. Le paragraphe est limité à 4 000
caractères.

`memory` vaut `null` quand la réponse n'avait pas de bloc, après que l'utilisateur a modifié le résumé à la main, et dans les enregistrements
écrits avant 1.391. Sans cette méthode, ou dans un chat qui ne liste pas Long-Term Memory, la requête de résumé
reste inchangée.

Le bloc est une chaîne de texte d'un seul tenant écrite à partir de la scène entière, y compris les messages que certains participants n'ont jamais
vus ; contrairement au récapitulatif, il n'a pas de sections par lecteur. Un package qui montre des souvenirs à un personnage doit
lui-même filtrer les enregistrements à l'aide de `audienceCharacterIds`.

Les anciens moteurs ne renvoient pas `advancedMemory` : vérifie sa présence, ou déclare 1.391.

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390 : le moteur dessine l'en-tête d'une page d'agent

Un package avec `contributions.agentDetail` peut définir `"header": "engine"`. Le moteur dessine alors le même en-tête que sur toutes les autres pages d'agent : Retour, la bannière et le logo de la boutique, le nom, le bouton Active pour le chat ouvert, le bouton en forme de livre **Lire le fonctionnement de cet agent** (depuis 1.846) et Gérer le package. La vue `detail` reçoit deux props supplémentaires : `engineHeader: true` et `headerSlot`, un élément dans les actions de l'en-tête. Masque ton propre en-tête lorsque `engineHeader` est défini et affiche les boutons supplémentaires de l'en-tête (par exemple « Ajouter des souvenirs » ou l'aide) dans `headerSlot`, avec un portail React ou `appendChild`. `headerSlot` vaut `null` au premier rendu ; attends donc la prochaine mise à jour des props. Sans le flag, le package conserve la page complète comme avant. Déclare Capability API 1.390 lorsque tu le définis.

<a id="capability-api-1389-hide-or-show-messages-from-the-ai"></a>

### Capability API 1.389 : masquer ou montrer des messages à l'IA

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)` masque les messages d'un chat à l'IA,
ou les lui montre à nouveau, comme le fait le résumé du moteur avec **Hide summarised messages** (masquer les messages résumés). Cette méthode nécessite la
permission `chat-write` et modifie le message et chacun de ses swipes. Si le chat est introuvable, l'appel est rejeté.

- Les identifiants qui ne correspondent pas à des messages de ce chat sont ignorés.
- Un message dont l'utilisateur a défini la visibilité à la main n'est jamais modifié.
- La méthode renvoie les identifiants dont cet appel a changé l'indicateur. Un message déjà masqué (par le résumé,
  par exemple) n'est pas renvoyé : conserve donc les identifiants renvoyés et ne montre à nouveau que ces messages par la suite.

Les anciennes versions du moteur n'ont pas cette méthode : vérifie qu'elle existe ou déclare la version 1.389.

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

<a id="capability-api-1388-a-service-only-the-engine-can-read"></a>

### Capability API 1.388 : un service que seul le moteur peut lire

Chaque service enregistré par un package peut être lu par tous les autres packages via `runtime.services.get(key)`. Un
service destiné au seul moteur, comme un runtime que le moteur appelle pendant la génération, prend un troisième argument :

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

La recherche interne du moteur continue de le renvoyer. `runtime.services.get` renvoie `null` pour ce service à tous les packages,
y compris son propriétaire. Libérer le service efface l'indicateur : la clé peut donc être enregistrée à nouveau sans lui. Un moteur antérieur à
1.388 ignore cet argument ; le service y reste donc lisible. Ne compte pas sur `hostOnly` pour garder un service secret sur les anciennes
versions du moteur.

<a id="capability-api-1387-read-a-chats-summaries"></a>

### Capability API 1.387 : lire les résumés d'un chat

`persistence.listChatSummaries(chatId)` renvoie les résumés que le moteur conserve pour un chat, afin qu'un package n'ait pas à les extraire des métadonnées du chat. Cette méthode nécessite la permission `chat-read`, comme `listMessages`, et renvoie des copies :

- `day` et `week` : les résumés de Conversation par date (`"DD.MM.YYYY"`, une semaine étant repérée par son lundi), chacun sous la forme `{ summary, keyDetails }`.
- `rolling` : les entrées du résumé continu dans l'ordre du chat, y compris celles qui sont désactivées (vérifie `enabled`). Un chat qui n'a que l'ancien résumé unique le renvoie comme une entrée avec `origin: "legacy"`, datée de la dernière mise à jour du chat.
- `gameSessions` : le résumé de chaque session précédente d'une partie de Game. Chaque entrée est complète : un champ de texte absent est lu comme `""`, une liste absente comme `[]`, une ancienne liste `revelations` est fusionnée avec `keyDiscoveries`, et un `sessionNumber` absent correspond à la position de l'entrée (à partir de 1). Une entrée sans date prend celle de la dernière mise à jour du chat.

Un chat sans résumés, ou introuvable, reçoit des valeurs vides. Les anciennes versions du moteur n'ont pas cette méthode : vérifie qu'elle existe ou déclare la version 1.387.

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

<a id="capability-api-1386-open-a-connection-and-raw-generation-for-packages"></a>

### Capability API 1.386 : ouvrir une connexion et générer du texte brut depuis un paquet

La vue du navigateur reçoit `openConnection(connectionId)`. Cette fonction ouvre l'éditeur sur la connexion enregistrée. Un paquet qui permet de choisir une connexion peut ainsi proposer **Edit connection** (modifier la connexion) au lieu de ses propres réglages de fournisseur. Quand l'éditeur se ferme, Home revient à l'onglet du paquet ; si tu le quittes autrement, par exemple en ouvrant un chat, ce retour n'a pas lieu. Sur ordinateur, Home et la vue du paquet sont démontés pendant l'ouverture de l'éditeur : enregistre d'abord les saisies. Les anciennes versions du moteur n'ont pas cette fonction : vérifie que `openConnection` existe avant d'afficher le bouton.

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

Un paquet de navigateur peut aussi générer du texte avec une connexion enregistrée sans avoir sa propre partie serveur : appelle `POST /api/generate/raw` par le client d'API de l'hôte, qui ajoute les en-têtes CSRF et d'administration.

- `connectionId` : la connexion enregistrée. Ses paramètres s'appliquent ; `parameters` (`temperature`, `maxTokens`, `maxContext`, `topP`, `topK`, `minP`, `frequencyPenalty`, `presencePenalty`, `reasoningEffort`, `verbosity`, `serviceTier`, `customParameters`, `enabledParameters`) les remplace champ par champ.
- `messages` : de 1 à 200 messages `{ role: "system" | "user" | "assistant", content }`. Les messages consécutifs d'un même rôle sont réunis et le prompt est ajusté au contexte du modèle, comme pour les générations du moteur.
- `streaming` : `true` renvoie des événements envoyés par le serveur ; sinon, la réponse est `{ content, runId }` ou `{ aborted: true, runId }`.
- `runId` : ton identifiant d'exécution. `POST /api/generate/raw/abort` avec `{ runId }` l'arrête, tout comme la fermeture de la requête.
- `debugMode` (1.386) : transmets le `debugMode` de la vue du navigateur. S'il vaut true, ou si le serveur fonctionne avec `DEBUG_AGENTS`, le serveur consigne les messages finaux envoyés au fournisseur et sa réponse. Le corps est strict et une ancienne version du moteur refuse ce champ : envoie-le seulement quand il vaut true, depuis un paquet qui déclare 1.386.

Les événements sont `raw_started` (`{ runId }`), `token` (le fragment de texte suivant), `result` (`{ content }`, le texte entier), `aborted`, `error` (le message), `fallback_used` quand la connexion de secours d'Engine a répondu, et `done`, toujours en dernier.

<a id="capability-api-150-professor-mari-actions"></a>

### Capability API 1.50 : actions de Professor Mari

Un package doté de la nouvelle permission `mari-actions` peut proposer des actions nommées à Professor Mari. Il enregistre un service sous son propre identifiant ; l'outil `package_service` de Mari liste les actions et en exécute une à la demande de l'utilisateur.

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

Règles importantes :

- La clé doit être `mari-actions:<package-id>` pour le package qui s'enregistre. Sans permission ou sous l'identifiant d'un autre package, l'enregistrement lève une erreur : l'action exécutée par Mari appartient donc toujours au package nommé.
- `list()` renvoie des entrées `{ name, summary?, inputs? }`. Les noms comptent de 1 à 80 lettres, chiffres, `.`, `_` ou `-` ; les autres entrées sont masquées. Mari lit `summary` et `inputs` : écris-les clairement. Seules les 50 premières actions sont visibles ou exécutables. Mari voit au plus 40 entrées par action ; les noms sont tronqués à 80 caractères et chaque texte à 300. `list()` doit répondre sous 5 secondes, sinon les actions du package sont omises.
- `run(name, input, { signal })` n'est appelé qu'avec un nom listé et un objet JSON simple de 64 000 caractères maximum. L'entrée vient d'un modèle : valide-la avec ton schéma avant toute action. Réponds `{ ok: true, value }` ou `{ ok: false, status?, error }` ; Mari voit les 2 000 premiers caractères de l'erreur. `signal` s'annule quand l'utilisateur arrête Mari ou après 5 minutes ; l'Engine cesse alors d'attendre, donc arrête aussi ton travail.
- L'Engine masque les URL de données dans `value` avant lecture par Mari et tronque les réponses longues. Retourne des identifiants et du texte court, pas des fichiers.
- La liste est en lecture seule. Toute exécution compte comme modification dans Permissions mode de Mari : Plan la refuse, Manual attend que l'utilisateur l'accepte. L'Engine ne peut ni prévisualiser ni annuler une action de package ; aucune carte de modification avec un bouton **Undo** (Annuler) n'apparaît. Propose ta propre action d'annulation pour les changements difficiles à inverser. Pour cette raison, Plan refuse aussi les actions uniquement en lecture.
- Désactiver ou supprimer le package retire ses actions.

`mari-actions` est refusé si le manifeste déclare une `capabilityApi` antérieure à 1.50.

### Capability API 1.36 : les succès des packages

Un package disposant du nouveau droit `achievements` peut ajouter des badges au panneau **Achievements** (succès) de l'écran d'accueil, consulter leur état de déblocage et les débloquer. Le panneau les affiche dans une section portant le nom du package, après les badges propres à Engine.

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

Quelques règles à connaître :

- Les identifiants utilisent l'espace de noms `<packageId>.<id>`. Un identifiant intégré ne contient aucun point : les deux ne peuvent donc pas entrer en conflit. L'hôte accepte l'identifiant local ou celui qui inclut l'espace de noms et refuse tout identifiant que le package n'a pas enregistré lui-même.
- `unlock(id)` se résout avec `true` uniquement pour l'appel qui a débloqué le badge. `isUnlocked(id)` et `list()` lisent l'état ; `list()` renvoie les badges propres au package avec leur progression.
- Le comptage reste à la charge du package. Un badge à paliers définit `target` et un callback `readProgress` : les deux ou aucun. Engine le débloque lors du même passage que ses propres badges à paliers une fois le compteur arrivé à l'objectif. Conserve le compteur dans l'hôte de persistance. Si un callback lève une exception ou ne se termine pas dans les **2 secondes**, la valeur signalée est zéro et le problème est journalisé. Comme pour les outils, cette limite ne concerne que les attentes asynchrones : un traitement synchrone qui bloque la boucle d'événements ne peut pas être interrompu.
- `iconPath` est un chemin à l'intérieur du répertoire racine des ressources du package, servi par la route des ressources du package. Une carte verrouillée affiche toujours le cadenas. Si l'illustration ne se charge pas, la carte utilise `icon` en remplacement (`trophy` par défaut).
- `title` et `description` sont les textes affichés. Un pack de langue peut les remplacer au moyen de `capabilityAchievements.<packageId>.<id>.title` et `.description`.
- Au maximum **32 badges par package**. Un lot contenant une seule entrée invalide n'enregistre rien.
- Désactiver ou supprimer le package masque ses badges. Les déblocages sont conservés, comme ceux des badges propres à Engine, et réapparaissent au retour du package.

`api.registerAchievements` et `api.runtime.achievements` n'existent que dans un Engine de cette version ou d'une version ultérieure : un package qui les utilise déclare donc `capabilityApi` 1.36.

<a id="capability-api-135-agent-home-widgets"></a>

### Capability API 1.35 : widgets Home des agents

Un package d'agent peut proposer jusqu'à trois cartes dans la grille de widgets Home. L'Engine ne les place jamais automatiquement : l'utilisateur les ajoute, les masque et les restaure dans la fenêtre **Home widgets** (Widgets de l'accueil), où elles sont regroupées sous l'agent, et les réorganise en les faisant glisser sur Home. L'Engine contrôle la grille, le cadre et la disposition ; le package contrôle le contenu de la carte.

Déclare ensemble le slot `home-widget` et les définitions :

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id` utilise le kebab-case minuscule, jusqu'à 64 caractères, et reste unique dans le package.
- `label` (1–80 caractères) est le texte affiché dans la fenêtre **Home widgets**, et `description` (jusqu'à 200) est transmise à la carte. Un pack de langue peut les remplacer via `localizations.<locale>.homeWidgets.<id>.label` et `.description`.
- `size` vaut `compact` ou `large`. Un grand widget occupe plus de place.
- `icon` est un nom d'icône Engine (`activity`, `bell`, `calendar`, `chart`, `circle`, `clock`, `file`, `flame`, `heart`, `image`, `list`, `message`, `sparkles`, `star`, `zap`). `iconPath` est une illustration du package (`gif`, `jpg`, `jpeg`, `png`, `webp`) et doit figurer dans `files[]`.
- `accent`, `surface` et `header` sélectionnent les presets de présentation de l'Engine.

L'installation est refusée si le package n'est pas un `agent` avec permission `ui` et point d'entrée client, si slot et `homeWidgets` ne sont pas déclarés ensemble, si deux widgets partagent un identifiant ou si `capabilityApi` est antérieure à 1.35.

L'Engine monte l'élément client du package avec `view="widget"`. En plus des habituels `packageId`, `packageVersion` et `localization`, `capabilityProps` contient :

- `widgetId`, `widgetLabel`, `widgetDescription`, `widgetIcon`, `widgetIconPath`, `widgetAccent`, `widgetSurface` et `widgetHeader` : définition de la carte affichée, pour qu'un bundle dessine tous ses widgets.
- `active` : `true` uniquement si Home est affiché et la carte visible. Suspends interrogations et animations lorsque la valeur est `false`.
- `onOpenNoodle()` : ouvre l'onglet navigateur Home du package. Malgré son nom, fonctionne pour tout package déclarant aussi `home-browser-tab`. Sans cet onglet, cette fonction et `onOpenPost` ne font rien.
- `onOpenPost(id)` : ouvre l'onglet Home du package sur un élément. `id` est une chaîne de 128 caractères maximum ; le reste est ignoré. L'élément `view="browser"` reçoit alors `focusPostId: id`. Il doit appeler `onFocusPostHandled()` après affichage pour que l'onglet ne replace pas le focus sur l'élément. Passer à un autre onglet abandonne le focus en attente.

Un widget est une petite vue de l'agent, pas une seconde copie. Garde-le petit et renvoie l'utilisateur vers l'onglet navigateur pour ce qui demande plus de place.

### Capability API 1.34 : créatures avec leur propre fiche de personnage

Une créature de bestiaire peut inclure une `sheet` : une fiche de personnage qui utilise les champs de l'ensemble de règles et peut être partielle. Le combat construit la créature exactement comme un membre de l'équipe : sa santé, sa défense, ses sauvegardes, son initiative, sa vitesse et les capacités de ses listes proviennent des déclarations de l'ensemble de règles, et la créature paie ses capacités avec ses propres réserves. Une créature avec une fiche ne définit ni `health`, ni `defense`, ni `initiativeModifier`, ni `speed`, ni `abilities`, ni `saves` à côté de la fiche, et ne peut pas avoir ses propres actions de bloc :

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

Le contrôle à l'installation lit les octets de l'ensemble de règles et chaque fichier de catalogue installé, exactement comme pour 1.27. Une ligne de la fiche de créature peut porter `_catalog: "<catalog>/<entry>"` pour une entrée d'un catalogue qui alimente cette liste ; le moteur charge ces catalogues avec le bestiaire pour le combat. La déclaration de version est requise, pour la même raison que 1.20–1.33 : un moteur qui ne comprend pas la clé refuse le catalogue strict entier. Le paquet qui l'inclut déclare 1.34. Aucun droit supplémentaire.

### Capability API 1.33 : déclencheurs de réaction

`mechanics.reaction` d'une entrée peut être un objet plutôt que `true`. `on` nomme l'événement qui déclenche la réaction, `at` indique qui la réaction cible et `cancels` empêche complètement l'action en attente de se produire :

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on` vaut `aimed` (avant qu'une chose touche le porteur de l'entrée) ou `harmed` (après qu'il a subi des dégâts). Définir `on` ajoute l'entrée au menu des réactions pour cet événement. `at` vaut `source`, qui cible celui qui a provoqué l'événement, ou `chosen`, qui garde les cibles propres à l'entrée. Seule une entrée `aimed` peut `cancel`, car un événement déjà produit ne peut pas être annulé. Le coût d'une action annulée reste dépensé, car il a été payé avant que quiconque soit invité à réagir.

Une entrée qui utilise encore `"reaction": true` indique seulement qu'elle n'est pas utilisée pendant le propre tour de son porteur. Cette information ne suffit pas pour la proposer : elle ne figure donc sur aucun menu et ne nécessite aucune version plus récente. La forme objet exige la déclaration de version, pour la même raison que 1.20–1.32 : un moteur qui ne comprend pas l'objet refuse tout le catalogue strict. Le paquet qui l'inclut déclare 1.33. Aucun droit supplémentaire.

### Capability API 1.32 : armes qui limitent leurs propres attaques

Une source d'attaques peut déclarer `strikesCappedBy`, une colonne booléenne de sa liste. Si elle est active sur une ligne, celle-ci obtient une seule attaque, quel que soit le nombre accordé par `strikes` pour la liste. Une arme qui tire une fois par tour garde donc cette limite tandis que le reste attaque autant que le prévoit la fiche. Cela correspond à la propriété Loading du SRD 5.1 : "you can fire only one piece of ammunition when you use an action, bonus action, or reaction to fire it, regardless of the number of attacks you can normally make."

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

`strikes` est requis ; sans lui, la clé est refusée, car une liste accordant une attaque par dépense limite déjà chaque ligne à une. La déclaration de version est requise, pour la même raison que 1.20–1.31 : un moteur qui ne comprend pas la clé refuse le fichier de règles entier. Le paquet qui l'inclut déclare 1.32. Aucun droit supplémentaire.

### Capability API 1.31 : intégrations de génération de l'hôte

Les paquets serveur peuvent utiliser `api.runtime.integrations` pour accéder aux services actuels du moteur pour les LLM, images et vidéos. Déclare API de capacités 1.31 dans le manifeste et vérifie la disponibilité de l'hôte d'intégration pendant l'activation. Les anciens moteurs refusent l'exigence API avant l'activation. Les opérations de fournisseur nécessitent `network` ; enregistrer, préparer et retirer des médias nécessite `storage`.

- `llm.createProvider(...)` accepte les réglages de connexion de la fabrique du moteur, dont les paramètres de requête et en-têtes personnalisés. Le fournisseur accepte `chat`, `chatComplete`, `embed`, `maxContextValue` et `maxTokensOverrideValue`. Il n'expose aucune propriété d'identifiants secrets.
- `llm.localSidecar()` renvoie le fournisseur sidecar local de l'hôte par la même façade.
- `llm.withFallback(...)` enveloppe un fournisseur créé par le même hôte de paquet. Il conserve l'admission, les notifications de repli et le choix du fournisseur du moteur.
- `images.generate(...)` et `videos.generate(...)` utilisent les implémentations actives du moteur, avec annulation, journalisation des requêtes, contrôles réseau et files de médias. Transmets le `signal` et le `debugMode` de l'interface de l'appelant lorsqu'ils existent. À partir de 1.816, le champ `animation` d'une requête d'image demande un GIF en boucle (voir [Capability API 1.816](#capability-api-1816-animated-gif-images)).
- `images.save`, `images.remove`, `images.stage` et `images.sweepStaged` réutilisent les écritures sûres et le cycle des fichiers préparés de la galerie. `videos.save` et `videos.remove` réutilisent le chemin de stockage vidéo. `images.resolveNovelAiRequestSize` réutilise la normalisation des tailles NovelAI de l'hôte. La durée vidéo et la normalisation d'envoi public de références sont disponibles via `videos.resolveDuration` et `videos.resolveReferenceUpload`.
- `speech.transcribe(audio, { filename, mimeType, signal })` envoie l'audio enregistré au serveur de reconnaissance vocale que l'utilisateur a défini dans les réglages de la tâche **Dictation** (dictée) de **Connections** et se résout avec la transcription, ou avec `null` tant que ce serveur est désactivé, pour que le package continue d'utiliser sa propre transcription. Il applique la politique d'URL de l'hôte (`STT_LOCAL_URLS_ENABLED`) ainsi que les limites de taille et de durée, et n'expose jamais la clé enregistrée. `speech` est facultatif et ne demande aucune API de capacités plus récente : vérifie `typeof api.runtime.integrations?.speech?.transcribe === "function"` et prévois un repli pour les anciens moteurs.

`@marinara-engine/shared` exporte les types partagés de requête et de résultat. Garde la construction des prompts et l'orchestration propres au paquet dans celui-ci ; utilise ces points d'entrée de l'hôte pour les E/S de fournisseur plutôt que copier les services du moteur. Les types et auxiliaires purs peuvent toujours être inclus dans le paquet.

<a id="capability-api-1881-what-a-video-connection-makes"></a>

### Capability API 1.881 : ce que produit une connexion vidéo

Un package qui anime une image enregistrée dans la Global gallery avec `api.runtime.integrations.videos.animateGalleryImage` écrit lui-même le prompt. `api.runtime.integrations.videos.describe(connectionId)` lui indique à quoi ce prompt doit s'adapter. La méthode prend l'identifiant d'une connexion vidéo enregistrée et se résout avec :

- `minSeconds` et `maxSeconds` : la durée du clip le plus court et celle du plus long, en secondes entières. Ce sont les durées qu'obtient `animateGalleryImage` quand il demande 1 seconde et quand il en demande 60. Une durée intermédiaire peut encore être remplacée par la plus proche que propose le modèle. Les deux valeurs sont identiques quand le service ne produit qu'une seule durée à partir d'une image.
- `promptMaxLength` : le nombre maximal de caractères d'un prompt qui arrivent au service. Engine raccourcit un prompt plus long, et `animateGalleryImage` refuse un prompt de plus de 20 000 caractères.
- `startsFromPicture` : `false` quand le clip ne s'ouvre pas sur l'image. Il se peut que le modèle n'accepte aucune image ou ne l'utilise que comme référence, ou que le workflow ComfyUI ou SwarmUI n'ait pas d'emplacement pour elle. Décris alors toute la scène dans le prompt.
- `instructions` : les **Video prompting instructions** (instructions pour les prompts vidéo) de l'utilisateur sur cette connexion, ou `""`. Elles s'adressent au modèle qui écrit le prompt : donne-les donc à ce modèle et ne les copie pas dans le prompt.

La méthode n'a besoin que de la permission `network` : elle n'ouvre aucune image, et elle peut demander à OpenRouter ou à Atlas Cloud ce que le modèle accepte. L'appel est rejeté si la connexion est introuvable ou n'est pas destinée à la vidéo, comme avec `animateGalleryImage`. La clé, l'adresse et le modèle restent dans Engine.

Certains services, comme NanoGPT, n'indiquent pas à Engine la durée maximale de leurs clips. `maxSeconds` vaut alors 60, la plus longue durée qu'Engine demande, et le clip peut être plus court.

Appelle-la avant d'écrire chaque prompt, car l'utilisateur peut modifier la connexion à tout moment. Les versions plus anciennes d'Engine n'ont pas cette méthode : vérifie donc `typeof api.runtime.integrations?.videos.describe === "function"` et, si elle manque, choisis toi-même une durée. Un package n'a pas besoin de déclarer 1.881.

<a id="package-audio"></a>

### Audio des paquets

À partir de Capability API **1.381**, `__MARINARA_HOST__.services.audio` fournit la lecture et
la sélection des ressources gérées par le moteur. Déclare cette version mineure dans le manifeste du paquet et mets à jour le moteur avec le paquet.
La parole reste dans `services.tts` ; la musique et les effets sonores utilisent `services.audio`.
`services.tts.ttsService.speakSequence(requests, id?, options?)` accepte `options.audioConnectionId`
depuis la version 1.381 : la connexion de voix choisie s'applique à chaque segment tout en conservant la voix de chaque
requête. Laisse ce paramètre indéfini pour le choix habituel par défaut, ou passe `""` pour utiliser explicitement les anciens réglages TTS.
Une `audioConnectionId` inconnue, supprimée, en quarantaine ou ne correspondant pas à une connexion de voix est ignorée, puis la résolution habituelle reprend :
la sélection de source vocale enregistrée, puis la connexion par défaut/de secours, puis les anciens réglages.
Si la sélection vocale enregistrée est elle-même indisponible, la lecture est refusée au lieu d'utiliser une autre connexion.
Les paquets qui exigent une connexion précise devraient vérifier l'identifiant enregistré avant la lecture.

Pour créer des clips de voix avant la lecture de leurs répliques, consulte [Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead).

Pour nettoyer le texte d'une réplique comme le fait Speak avant de la faire lire, consulte [Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does).

- `createPlayer()` renvoie un lecteur indépendant avec `unlock()`, `playMusic(tag, assets?)`,
  `stopMusic(immediate?)`, `playSfx(tag, assets?, loopCount?)`, `setVolumes({ music, sfx })`,
  `setMuted(boolean)` et `dispose()`. Les volumes vont de 0 à 1. `assets` est une table indexée par tag,
  dont les entrées contiennent `{ path: string, url?: string }` ; les chemins utilisent le serveur de ressources Game existant, tandis que
  `url` peut désigner une ressource appartenant au paquet. La lecture reprend les fondus enchaînés, les nouvelles tentatives de lecture automatique et
  le groupe de lecteurs d'effets sonores du moteur. Appelle `unlock()` directement pendant une action de l'utilisateur au démarrage de l'audio ; les règles de lecture automatique du navigateur s'appliquent toujours.
- Garde un lecteur pour la vue montée du paquet et appelle `dispose()` lorsqu'elle est démontée. Cette opération
  arrête définitivement l'audio de ce lecteur, libère son contexte et ses écouteurs d'actions utilisateur, et rend les appels suivants sans effet.
  Elle n'arrête pas le lecteur de Game ni celui d'un autre paquet. Crée un nouveau lecteur lorsque la vue est de nouveau montée.
- `getAssetManifest()` récupère `/api/game-assets/manifest` via le client API du moteur et renvoie
  `{ scannedAt, count, assets, byCategory }`. Chaque ressource possède `tag`, `category`, `subcategory`, `name`,
  `path` et `ext`. Passe `manifest.assets` à la lecture ; récupère de nouveau le manifeste après l'ajout de ressources générées si nécessaire.
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)` renvoie un tag musical existant ou `null`.
  Les ambiances sont `home`, `combat`, `boss`, `happy`, `tense`, `sad` et `bond`. Cette fonction réutilise l'évaluation musicale de Game
  et uniquement la bibliothèque basée sur l'état ; elle exclut les pistes de zone/niveau d'un autre Game ainsi que les pistes générées
  pour le contexte d'un paquet. Passe le tag actuel pour conserver une musique qui convient. Choisis de nouveau lorsque l'ambiance
  change, plutôt que lors des changements de volume. Les ambiances intégrées peuvent partager une piste : cette fonction ne génère
  pas de musique et ne garantit pas une composition distincte pour chaque humeur.

À partir de Capability API **1.857**, `registerMusicSource(packageId, source)` permet à un package d'être lui-même le lecteur
de musique, au lieu de seulement lire des clips. Le moteur affiche la source dans le sélecteur de source musicale sous la forme
`package:<id>`, où `<id>` désigne aussi le modèle de prompt Music DJ du package dans les réglages de l'agent Music DJ.
Music DJ fonctionne alors sans outils Spotify ni YouTube et transmet chaque intention `local_music_control`
à `source.play(intent)` ; en Game mode, le moteur appelle `source.setScene({ state, tier })`
à chaque changement de scène. La source est `{ id, label, play(intent), stop() }`, avec en plus les méthodes facultatives
`setVolume(v)`, `setMuted(m)`, `setActive(active, chatId?)` et `setScene(scene)`. Le package gère
l'audio et l'état du lecteur ; le moteur se contente d'afficher le mini-lecteur partagé et de transmettre ce que l'utilisateur
a choisi. `registerMusicSource` renvoie une fonction qui annule l'enregistrement ; réenregistrer le même identifiant depuis le même
package remplace la source, et l'enregistrement de cet identifiant par un autre package est refusé. Quand l'utilisateur désactive
le lecteur ou choisit une autre source, le moteur appelle `setActive(false)` puis `stop()`. Une erreur levée par une méthode de la source
est journalisée au lieu d'être transmise. Les anciens moteurs n'ont pas cette fonction : détecte sa présence.

Pour lire un résultat généré `{ tag, path }` renvoyé par le moteur, utilise
`player.playMusic(tag, { [tag]: { path } })`. La génération et le choix du fournisseur restent côté serveur ; les paquets
ne doivent pas dupliquer les requêtes aux fournisseurs ni accéder aux identifiants enregistrés. Utilise l'endpoint de génération du moteur
pour la musique et les effets générés sur activation explicite, et sépare les clés de contexte généré pour chaque monde
et chaque ambiance du paquet. Une piste générée indisponible ou dont la génération échoue peut se rabattre sur `selectDefaultMusic`.

### Capability API 1.341 : services d'exécution de l'hôte et bibliothèques serveur partagées

Le serveur d'un package qui embarque sa propre copie d'un service du moteur en exécute une seconde instance, avec son propre état :
sa propre connexion Intiface, sa propre admission des connexions, sa propre file de métadonnées de chat et son propre registre de services.
Capability API 1.341 ajoute des membres à `api.runtime` qui accèdent plutôt aux instances actives du moteur, et permet aux serveurs de
packages d'utiliser certaines bibliothèques du moteur au lieu de les embarquer. Chaque nouveau membre est facultatif dans
`CapabilityRuntimeHost` : vérifie donc sa présence avant de l'utiliser.

- `runtime.services.get(key)` renvoie un service qu'un package a enregistré avec `api.registerService`, ou `null` tant qu'il est
  absent ou pendant une génération dans un salon partagé. Il lit le registre propre au moteur, que tous les packages peuvent donc consulter.
  Les clés `agent-runtime:` et `mari-actions:` renvoient toujours `null` ; seul le moteur les lit. La méthode renvoie aussi `null` pour un service
  enregistré avec `hostOnly` (Capability API 1.388), pour tous les packages, y compris son propriétaire.
- `runtime.commands.parse(content)`, `strip(content)` et `instructions()` lisent les commandes de Conversation avec la
  grammaire du moteur et les balises enregistrées de chaque package.
- `runtime.logger.isLevelEnabled(level)` indique si le système de logs du moteur écrit actuellement ce niveau.
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })` est la modification de métadonnées mise en file par le moteur,
  avec une file par chat partagée avec les écritures propres au moteur, la protection des salons partagés et les numéros d'ordre d'écriture. Les clés de la
  modification remplacent ces clés, et toutes les autres restent en place. `patch` peut être une fonction des métadonnées actuelles. Dans
  `withChatLock` pour le même chat, la modification s'exécute sous ce verrou : les modifications y sont effectuées une par une, chacune lisant le résultat de la précédente, et le verrou prend fin quand elles sont toutes terminées. Une modification attendue par la fonction d'une modification en cours (par exemple `await wardrobe.setActive(...)`) est écrite avant la propre écriture de cette fonction : ne renvoie donc que les clés que tu as changées. Une modification lancée à cet endroit sans `await` n'a aucun ordre garanti par rapport à cette écriture : attends-la donc. Comme `updateChatMetadata`, elle refuse une nouvelle référence à
  une image de Global gallery qui n'existe plus.
- `runtime.persistence.appendMessages(chatId, messages)` ajoute des messages, chacun avec son premier swipe, en un seul lot et
  les renvoie. `createChatNote` et `createChatInfluence` ajoutent une note ou une influence ponctuelle depuis une Conversation
  vers le Roleplay qui lui est connecté. Ces quatre membres de persistance nécessitent `chat-write`.
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })` applique une
  `[schedule_update]` comme le fait le moteur après une réponse de Conversation : un statut temporaire sur la fiche de personnage,
  que le personnage affiche dans tous les chats jusqu'à son expiration. `status` vaut `online`, `idle`, `dnd` ou `offline`, `activity`
  contient au plus 500 caractères, et au moins l'un des deux est requis. `duration` s'écrit comme dans la commande (`2h`,
  `30m`) ; sans durée, ou si elle ne peut pas être lue, le statut dure 60 minutes, et jamais plus d'une semaine. Le résultat est
  `{ status, activity, expiresAt }`, ou `null` si rien n'a changé : un statut défini à la main par l'utilisateur est conservé,
  et un salon partagé conserve ses propres routines. La méthode refuse une modification non valide, un chat qui n'est pas de Conversation
  et un personnage qui n'est pas dans le chat, et nécessite `chat-write`. Elle a été ajoutée à l'API de capacités 1.341 après la sortie des
  premiers moteurs qui annoncent 1.341 : vérifie donc `typeof api.runtime.persistence.updateCharacterStatus === "function"` et
  ignore le changement de statut si elle manque.
- `runtime.integrations.admission` est l'admission des connexions du moteur : le travail d'arrière-plan d'un package attend donc les
  requêtes de l'utilisateur sur la même connexion. `withProvider(provider, connectionId, mode)` enveloppe un fournisseur créé par
  les intégrations du même package, `run(connectionId, mode, operation)` exécute une tentative, `tryBackground(connectionId)`
  prend le créneau d'arrière-plan lorsque la connexion est libre, et `isFailure(error)` reconnaît les erreurs du moteur signalant une connexion occupée ou
  un refus. Aucune permission n'est nécessaire, car il réserve seulement des créneaux.
- `runtime.integrations.haptics` (`status`, `connect`, `executeCommand`) utilise l'unique connexion Intiface Central
  du moteur. Il nécessite `network`.
- `runtime.integrations.spotify` (`commandsAvailable`, `playSong`) utilise le compte Spotify de l'agent Music DJ.
  `playSong` échoue avec `ConversationSpotifyCommandError` ; les codes `spotify_unavailable` et
  `missing_playback_scope` signifient que Spotify n'est pas configuré : abandonne alors la commande sans afficher de message. Il nécessite `network`.
- `runtime.integrations.speech.transcribeLocal(wav)` transcrit un enregistrement PCM WAV avec le modèle Local Whisper
  téléchargé dans **Connections**, et échoue avec le message du moteur si ce modèle n'est pas téléchargé. Il nécessite `network`.
- `runtime.integrations.images.addToChatGallery(input)` fait figurer une image enregistrée avec `images.save` dans la galerie
  du chat, et `images.persistToEntityGalleries(input)` la fait figurer dans les galeries des personnages et des personas qu'elle
  représente, comme pour les images générées par le moteur. Les deux nécessitent `storage`.

**Jamais de copie embarquée.** Lorsqu'un de ces membres manque, le package indique que la fonction nécessite une version plus récente de
Marinara Engine. Il ne se rabat jamais sur une copie embarquée d'un service du moteur qui conserve un état, comme le registre des fournisseurs,
le sidecar local, l'admission des connexions, le service haptique, Spotify, le système de logs, un registre ou une file de stockage, car une seconde
copie séparerait un état que le moteur conserve en un seul endroit. Les types et auxiliaires purs peuvent toujours être embarqués.

**Bibliothèques serveur partagées.** Le serveur d'un package peut laisser `zod`, `adm-zip`, `dotenv`, `nanoid` et `jsonrepair` hors de
son bundle et les importer par leur nom, comme il peut déjà le faire pour `@huggingface/transformers`, `onnxruntime-node`,
`onnxruntime-web`, `sharp`, `pino`, `pino-pretty` et `undici`. Le moteur crée des liens gérés dans la
copie d'exécution de chaque package qu'il gère, en résolvant les dépendances déclarées du serveur du moteur avec le résolveur de paquets de Node. Cela fonctionne
avec les dépendances directes, remontées ou partiellement remontées, y compris lorsque `DATA_DIR` se trouve hors de la copie installée du moteur.
Zod constitue l'exception de compatibilité : l'import `zod` d'un package résout la dépendance `zod-v3` complète, y compris ses exports
par défaut, nommés, CommonJS et par sous-chemin. Les autres bibliothèques sont résolues vers la même instance de module que celle qu'utilise le moteur.
Les imports `zod` du moteur continuent de résoudre Zod 4 natif. Les noms ci-dessus restent des dépendances directes de production
de `packages/server`. Les instantanés gérés lient les dépendances déclarées ; les dépendances transitives non déclarées, comme `ws`, ne font pas partie
du contrat des bibliothèques partagées. Les bibliothèques facultatives absentes sont ignorées, et les outils de développement installés restent
disponibles. Un alias Zod 3 absent ou incompatible fait explicitement échouer l'activation au lieu de laisser un package
charger silencieusement Zod 4 natif. Les échecs de configuration des dépendances de l'hôte conservent la version demandée du package et les métadonnées de rollback ;
une fois la dépendance du moteur réparée, l'activation peut être retentée sans réinstaller le package.
Windows utilise des jonctions pour ces liens ; les installations depuis les sources et par le lanceur, Android et Termux, ainsi que les deux images Docker suivent
le même contrat de résolution des dépendances. Les anciens liens de données partagés sont actualisés lorsque le répertoire physique des dépendances
du serveur est disponible. Les répertoires réels existants restent intacts, et les nouvelles copies d'exécution résolvent leurs dépendances
indépendamment de cet ancien lien de données. L'arbre de dépendances embarquées déclaré par un package reste intact.

Au démarrage, les anciens packages API-1 désactivés à cause des erreurs connues de migration Zod sont retentés avec les vérifications habituelles
de compatibilité et d'intégrité des fichiers. Un moteur réparé peut ainsi rétablir une installation déjà en échec sans
supprimer ses cartes ni les autres données du package. Les packages associés à d'autres messages d'erreur restent désactivés. Les anciennes entrées du registre
ne conservent que les messages d'erreur : la récupération reconnaît donc les erreurs précises liées à `innerType` et à `curve` imbriqué.

**Déclaration.** Un package qui utilise l'un de ces éléments déclare `schemaVersion: 2`, `capabilityApi: { major: 1, minor: 341 }`
et `builtAgainst`, et conserve sa plage `engine`. Un manifeste `schemaVersion: 1` n'est jamais vérifié par rapport à
l'API de capacités : il passe donc à la version 2. Le moteur vérifie l'API de capacités, et non sa propre version : un moteur sans
ces membres refuse l'installation ou la mise à jour ("Package requires capability API 1.341; this Engine supports ..."),
laisse le package hors de sa liste de mises à jour et garde la version installée en cours d'exécution.
