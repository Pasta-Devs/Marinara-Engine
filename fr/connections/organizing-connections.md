# Organiser les connexions

Ce guide explique comment garder tes comptes et tes modèles bien rangés dans le panneau **Connections** (Connexions) : repli, étoiles, déplacement, retrait, dossiers, Shuffle (le mélange de modèles) et export. Pour ajouter un compte, consulte [Se connecter à un fournisseur d'IA](connecting-to-a-provider.md).

Sur un ordinateur, le panneau **Connections** peut flotter dans sa propre fenêtre. Il s'ouvre assez large pour afficher les réglages d'un modèle, un appareil ou une autre liste de modèles à côté de la liste des comptes. Voir [Faire flotter un panneau à côté de ton travail](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## La liste des comptes

L'onglet **Comptes** du panneau liste tes comptes. Chaque compte affiche son image, son nom, son nombre de modèles et son adresse. Quand un compte demande ton attention, une étiquette à côté de son nom en indique la raison : **Off** s'il est désactivé, **Needs key** s'il lui manque une clé, **Low balance** quand son solde est inférieur à 1 dans sa devise, ou **No credit left** quand il n'a plus de crédit. Quand Marinara peut lire le solde d'un compte ou la consommation de son forfait, ces informations s'affichent dans **Edit account** (modifier le compte), sous **Usage and balance** (utilisation et solde). Une ligne de modèle affiche l'image du modèle, son nom et des badges, comme la tâche dont il s'occupe (**Main**, **Agents**, **Images**), **Custom settings** (réglages personnalisés), son prix, ou **Plan** (forfait) pour les modèles inclus dans un abonnement. Les modèles que Marinara fait tourner sur cet appareil se trouvent dans l'onglet **Built-in** (intégré). Voir [Configuration du modèle intégré](local-model.md).

Clique sur la ligne d'un compte pour replier ses modèles, et clique de nouveau pour les afficher. Marinara se souvient des comptes que tu as repliés.

En haut de l'onglet **Comptes**, **Ajouter** ouvre **Ajouter un compte** et **Import / Export** (importer / exporter) ouvre **Import / Export Connections** (importer / exporter les connexions), voir [Exporter et importer](#export-and-import). La zone de recherche, **Rechercher dans N modèles**, filtre la liste au fil de la saisie. **Sort accounts** (trier les comptes), à côté, trie les comptes : **Ordre manuel** (fais glisser pour réordonner), **A-Z**, **Z-A**, **Plus récents** ou **Plus anciens**. **Nouveau dossier** ajoute un dossier, voir [Dossiers](#folders).

**Plus d'actions** (trois points), à côté de la zone de recherche, propose ces éléments :

| Élément | Ce qu'il fait |
| --- | --- |
| **Sélectionner des modèles** | Permet de déplacer, d'exporter ou de supprimer plusieurs modèles d'un coup. |
| **Exporter tous les comptes** | Voir [Exporter et importer](#export-and-import). |
| **Fold all accounts** (replier tous les comptes), **Open all accounts** (ouvrir tous les comptes) | Replie ou ouvre tous les comptes. |
| **Group by account** (regrouper par compte), **Group by folder** (regrouper par dossier) | Change la façon dont les modèles sont regroupés. Voir [Dossiers](#folders). |
| **Show only Off or Needs key** (afficher seulement les comptes Off ou Needs key) | Ne liste que les comptes qui demandent ton attention. Cette option apparaît uniquement quand un compte demande ton attention. |
| **Afficher les badges de coût**, **Prices, plan badges and balances** (prix, badges de forfait et soldes) | Affiche le prix de chaque modèle, ainsi que les badges de forfait et les soldes que Marinara lit auprès de tes services. |

Certains comptes donnent accès aux modèles de plusieurs créateurs, comme NanoGPT ou un proxy. Leurs modèles sont regroupés sous des intitulés comme **via NanoGPT**.

### Actions sur un compte

Clique sur **⋯** sur la ligne d'un compte :

| Action | Ce qu'elle fait |
| --- | --- |
| **Edit account** | Ouvre ses réglages, notamment **Name** (nom), **Address** (adresse), **API key** (clé API) et **Use this account** (utiliser ce compte). |
| **Replace key** (remplacer la clé) | Colle une nouvelle clé. Si l'ancienne clé se trouve sur d'autres comptes, Marinara te demande s'il faut aussi les mettre à jour. |
| **Test** (tester) | Vérifie la clé et affiche le résultat. |
| **Add model** (ajouter un modèle) | Ouvre la liste de modèles du compte. |
| **Select models** (sélectionner des modèles) | Permet de déplacer ou de supprimer plusieurs modèles d'un coup. |
| **Duplicate** (dupliquer) | Ajoute une copie du compte, avec des copies de ses modèles. |
| **Turn off** (désactiver) / **Turn on** (activer) | Arrête ou reprend l'utilisation du compte par Marinara. |
| **Delete account** (supprimer le compte) | Voir plus bas. |

Pour supprimer un compte, clique sur **Delete account**. Marinara te demande de confirmer et liste ce qui utilise ses modèles, sous **Used by** (utilisé par) : chats, agents, modèles et tâches. Clique sur **Delete with its N models** (supprimer avec ses N modèles) pour retirer le compte et ses modèles. Ces chats et ces tâches ont ensuite besoin d'un autre modèle. Si un modèle ne peut pas être retiré, l'éditeur le liste sous **This account still has models. Remove these first:**. Ouvre chacun d'eux et retire-le.

Dans **Edit account**, **Test account** (tester le compte) vérifie la clé, **Usage and balance** affiche la consommation du forfait, et **More options** (plus d'options) contient **Requests per minute** (requêtes par minute) et **Parallel requests** (requêtes en parallèle).

### Icônes des fournisseurs

Chaque compte affiche l'icône de son service. Les icônes sont livrées avec Marinara et ne sont jamais chargées depuis internet. Une adresse personnalisée affiche l'icône d'un serveur ou d'une passerelle connus quand son adresse ou son nom en contient un, par exemple Ollama, LM Studio, KoboldCpp, Bifrost ou LiteLLM. Sinon, elle affiche la première lettre de son nom. Pour choisir la tienne, clique sur l'image d'un compte, puis choisis le logo d'un service, téléverse une image ou utilise des lettres.

<a id="starred-models"></a>

## Modèles favoris

Une étoile marque les modèles que tu veux retrouver vite. Les modèles étoilés sont listés sous **Starred** (favoris), près du haut de chaque sélecteur de modèle : les fenêtres **Model for** (modèle pour) de l'onglet **Jobs**, **Model for this chat** (modèle pour ce chat), et les champs de modèle dans **Chat Settings** (réglages du chat) et dans l'éditeur d'agent.

Pour étoiler un modèle, clique sur son étoile dans la liste **Add model** du compte, ou choisis **Star** (étoiler) dans le menu **⋯** du modèle. Confier une tâche à un modèle l'enregistre aussi.

Pour retirer l'étoile d'un modèle, clique de nouveau dessus. Marinara retire le modèle et affiche **Undo** (annuler) pendant quelques secondes. Le modèle reste, sans son étoile, quand un chat l'utilise, qu'il a un rôle dans **Jobs**, qu'il a ses propres réglages ou qu'il est le dernier modèle de son compte. Le message en indique la raison.

Pour changer l'ordre, clique sur **Edit order** (modifier l'ordre) à côté de **Starred** dans un sélecteur de modèle, puis fais glisser un modèle par sa poignée. Tu peux mêler les modèles de différents comptes dans l'ordre que tu veux. Au clavier, place le focus sur une poignée et appuie sur **Alt + Up** ou **Alt + Down**. Clique sur **Done** (terminé) pour finir. Pendant le classement, cliquer sur un modèle ne le sélectionne pas. L'ordre est enregistré avec tes autres réglages et s'affiche sur tous tes appareils. La liste **Starred** propre à un compte le suit aussi. Un modèle ajouté aux favoris plus tard arrive en fin de liste.

## Actions sur un modèle

Clique sur **⋯** sur la ligne d'un modèle :

| Action | Ce qu'elle fait |
| --- | --- |
| **Use for…** (utiliser pour…) | Ouvre la liste des tâches. Clique sur une tâche pour la confier au modèle, comme sur l'onglet **Jobs**. Une coche indique les tâches déjà attribuées. |
| **Edit model** (modifier le modèle) | Ouvre ses réglages. Cliquer sur la ligne du modèle fait la même chose. |
| **Move to account…** (déplacer vers un compte…) | Déplace le modèle vers un autre compte. Il utilise alors la clé de ce compte. |
| **Folder** (dossier) | Range le modèle dans un dossier. |
| **Duplicate** | Fait une copie complète avec les mêmes réglages. |
| **Add to Shuffle** (ajouter à Shuffle) / **Remove from Shuffle** (retirer de Shuffle) | Voir [Shuffle](#shuffle). |
| **Change picture** (changer l'image) | Ouvre les choix d'image. |
| **Remove** (retirer) | Supprime le modèle après confirmation. La confirmation liste ce qui l'utilise. |

Quand tu déplaces un modèle, son nom, son image, ses tâches et ses chats le suivent, et les options propres au service sont réinitialisées.

Sur un ordinateur, tu peux faire glisser une ligne de modèle sur un chat pour utiliser ce modèle dans le chat.

### La fenêtre de réglages d'un modèle (ordinateur)

Sur un ordinateur, les réglages d'un modèle s'ouvrent dans une fenêtre flottante, sans assombrir le reste de l'écran. Tu peux continuer à utiliser le reste de Marinara pendant qu'elle est ouverte.

- Fais glisser la fenêtre par son en-tête et redimensionne-la par ses bords. Dépose-la sur le bord gauche ou droit de l'écran pour l'y ancrer, ou sur le bord supérieur pour remplir l'écran. Elle s'ouvre là où tu l'as laissée, quel que soit le modèle.
- Ouvre un modèle depuis une fenêtre **Connections** flottante : cette fenêtre rejoint la barre latérale pendant que les réglages sont ouverts. La liste des modèles reste visible dans la barre latérale pour que tu puisses changer de modèle.
- Clique sur un autre modèle dans la liste pour afficher ses réglages à la place. Si tu as des modifications non enregistrées, Marinara te demande d'abord quoi faire : **Keep editing** (continuer à modifier), **Discard** (abandonner) ou **Save & close** (enregistrer et fermer).
- Quand la fenêtre est large, les réglages se présentent sur deux colonnes pour limiter le défilement.
- **Escape** ou **×** la ferme. Si la fenêtre **Connections** avait rejoint la barre latérale, elle revient dans sa propre fenêtre, ouverte là où tu l'avais laissée, et la barre latérale affiche ce qu'elle affichait avant. Sur un téléphone, les réglages d'un modèle s'ouvrent toujours dans un panneau.

<a id="folders"></a>

## Dossiers

Les dossiers regroupent tes comptes et tes modèles, par exemple **RP** et **Work**. Choisis **Group by folder** dans **More actions** pour les afficher.

Pour ranger un compte entier, fais glisser sa carte sur un dossier, ou clique sur **⋯** sur le compte et choisis **Folder**. Les modèles du compte sont déplacés avec lui, et ceux que tu ajoutes au compte plus tard vont dans le même dossier. Un compte qui n'a pas encore de modèles peut aussi aller dans un dossier.

Un modèle peut aussi se trouver dans un dossier à lui, à part de son compte. Ce dossier affiche alors une deuxième carte du compte avec seulement ce modèle, et le sélecteur de modèle du chat le liste lui aussi là. Si tu déplaces le compte plus tard, ce modèle reste dans son propre dossier. Pour remettre le modèle sur la carte principale, choisis pour lui le dossier du compte, ou fais glisser sa carte sur ce dossier.

1. Clique sur **⋯** sur un modèle et choisis **Folder**.
2. Choisis un dossier, ou clique sur **New folder…** (nouveau dossier…), tape un nom et clique sur **Create** (créer).

Un dossier peut avoir une icône et une couleur. Pour renommer ou supprimer un dossier, ouvre son menu **⋯**. Le même menu propose **New subfolder** (nouveau sous-dossier) et **Move folder** (déplacer le dossier) : un dossier peut contenir d'autres dossiers, voir [Sous-dossiers](../characters/library-organization.md#folders-inside-folders). Supprimer un dossier garde ses comptes et ses modèles : ils passent dans le dossier parent, ou sous **Not in a folder** (hors dossier).

## Shuffle

Shuffle permet à un chat de choisir un modèle différent chaque fois qu'il écrit une réponse. Sers-t'en pour répartir les requêtes entre plusieurs services ou modèles.

1. Clique sur **⋯** sur chaque modèle que tu veux inclure dans Shuffle et choisis **Add to Shuffle**.
2. Dans un chat, ouvre **Model for this chat** depuis la zone de saisie du chat, ou **Chat Settings → Connection → Model** (réglages du chat → connexion → modèle), et choisis **Shuffle**.

Chaque réponse pioche alors un modèle au hasard parmi ceux que tu as ajoutés à Shuffle.

<a id="pick-some-models-more-often"></a>

### Choisir certains modèles plus souvent

Tous les modèles de Shuffle ont les mêmes chances d'être choisis, sauf si tu leur donnes des poids. Utilise des poids quand un modèle doit écrire la plupart des réponses et que les autres doivent apporter de la variété.

1. Ouvre **Settings → Advanced → Features** (Paramètres → Avancé → Fonctionnalités) et active **Weighted Shuffle** (mélange pondéré).
2. Dans un chat, ouvre **Model for this chat** et choisis **Shuffle**.
3. Saisis un poids dans le champ à côté de chaque modèle de Shuffle, puis appuie sur <kbd>Enter</kbd> ou clique en dehors du champ.

La probabilité qu'un modèle soit choisi est son poids divisé par la somme de tous les poids. Avec les poids 1, 4 et 2, les trois modèles écrivent en moyenne 1, 4 et 2 réponses sur 7. Le pourcentage à côté de chaque champ indique cette part. Un modèle en attente de vérification, ou dont le compte est désactivé ou a besoin d'une clé, affiche **Skipped** au lieu d'un pourcentage, car Shuffle ne le choisit pas. Passe le pointeur sur **Skipped** pour voir pourquoi.

Un nouveau modèle commence à 1. Un poids peut être n'importe quel nombre de 0,001 à 1 000. Un nombre hors de cette plage est ramené à la limite la plus proche : 0 devient donc 0,001. Une part inférieure à 0,1 % s'affiche sous la forme `<0.1%`. Pour retirer un modèle de Shuffle, décoche-le. Quand tu désactives **Weighted Shuffle**, les poids sont conservés mais ne sont pas utilisés, et tous les modèles ont de nouveau les mêmes chances d'être choisis.

Si le modèle choisi pour une réponse échoue et que **Main** a un modèle **If it fails** (en cas d'échec), c'est ce modèle qui écrit la réponse. Un avis nomme le modèle qui a échoué et une courte raison, comme "key rejected", "rate limited" ou "not found", avec le code d'erreur quand le service en a envoyé un. La réponse garde une petite étiquette **Fallback** (secours). Touche-la, ou pointe dessus, pour revoir la même ligne.

Un choix dans **Model for this chat** ne change que ce chat. Pour changer le modèle des nouveaux chats, définis **Main** sur l'onglet **Jobs**.

<a id="export-and-import"></a>

## Exporter et importer

Tu peux exporter des comptes dans un fichier pour les sauvegarder ou les transférer vers une autre installation, puis les importer plus tard.

> **Avertissement :** les exports n'incluent jamais les clés API. Après l'import, ouvre chaque compte et saisis de nouveau sa clé. Ne partage jamais une clé avec qui que ce soit.

- **Exporter un seul modèle :** ouvre-le avec **Edit model** et clique sur **Export model** (exporter le modèle).
- **Exporter une partie ou la totalité :** clique sur **Import / Export**, puis sur **Exporter**. Coche les modèles souhaités et clique sur **Exporter (N)**. Pour exporter tous les comptes d'un coup, ouvre **More actions** et choisis **Export all accounts**. Marinara te rappelle que le fichier ne contient aucune clé. Clique sur **Export** (exporter).
- **Exporter les modèles sélectionnés :** choisis **Sélectionner des modèles** dans **Plus d'actions**, coche les modèles, puis clique sur **Exporter** dans la barre du bas.
- **Importer :** clique sur **Import / Export**, puis sur **Importer**. Dépose un ou plusieurs fichiers (`.json`, `.jsonl` ou `.zip`) sur la fenêtre, ou clique pour aller les chercher. Cela inclut le fichier `marinara-connections.zip` que tu as exporté. Chaque compte importé a une clé vide tant que tu ne l'as pas renseignée.

Un modèle seul est téléchargé sous la forme d'un fichier `.connection.json`. Plusieurs sont téléchargés ensemble dans `marinara-connections.zip`. Les étoiles sont incluses. Le catalogue de modèles du service ne l'est pas : il se recharge donc la première fois que tu ouvres les modèles du compte.

## Guides associés

- [Se connecter à un fournisseur d'IA](connecting-to-a-provider.md)
- [Vue d'ensemble des réglages du chat](../chats/chat-settings.md)
