# Personas

Un persona est la fiche de personnage qui te représente dans un chat : ton nom, ta description et d'autres détails facultatifs. Marinara les insère dans chaque prompt – le texte que Marinara envoie à l'IA – pour que l'IA sache à qui elle parle. Tu peux garder plusieurs personas et en choisir un par chat. Pour en utiliser un, voir [Choisir ton persona dans un chat](choosing-your-persona.md).

## Créer un persona

1. Clique sur **Personas** dans la barre de navigation supérieure. Si tu ne le vois pas, ouvre d'abord **More** (plus).
2. Clique sur **Add** (ajouter). La fenêtre **Create persona** (créer un persona) s'ouvre.
3. Saisis un nom dans **Name** (nom). C'est le seul champ obligatoire.
4. Clique sur **Create** (créer).

Le persona est créé avec une description vide et s'ouvre dans le Persona editor (éditeur de persona).

5. Ouvre la section **Personality & story** (personnalité et histoire) et écris ta **Description** : ton nom, ton apparence et ta façon d'agir.
6. Clique sur **Save** (enregistrer) dans l'en-tête.

Sélectionne-le ensuite dans le chat où tu veux l'utiliser. Voir [Choisir ton persona dans un chat](choosing-your-persona.md).

## Ce que fait un persona

Marinara envoie ton persona à l'IA dans chaque prompt. Choisis **None** (aucun) dans un chat pour n'envoyer aucun persona. Sans persona, l'IA t'appelle "User".

La macro `{{user}}` est un espace réservé. Marinara la remplace par le nom du persona avant d'envoyer le prompt. Si ton persona s'appelle Alex, `{{user}}` devient Alex. Voir [Macros](../prompts/macros.md).

## Le panneau Personas

Le panneau **Personas** est ta bibliothèque de personas. En **List view**, clique sur une ligne pour ouvrir ce persona dans le Persona editor. En **Grid view**, clique sur une image pour voir le persona en plus grand, puis sur **Edit persona** (modifier le persona) pour ouvrir l'éditeur.

| Contrôle | Ce qu'il fait |
| --- | --- |
| **Download** (télécharger) | Ouvre le [Card browser](bot-browser.md), où tu trouves aussi des personas sur PlotLight. |
| **List view** (vue en liste) / **Grid view** (vue en grille) | Au bout du titre **Personas**. **Grid view** affiche des images. Clique sur une image pour voir le persona en plus grand. Le curseur **Picture size** (taille des images), à côté de ces boutons, réduit ou agrandit les images. Le bouton **Full screen** (plein écran) dans l'en-tête du panneau ouvre la grille sur toute la fenêtre. Ce bouton n'existe pas sur téléphone. |
| **Add** | Crée un persona. |
| **Import / Export** (importer / exporter) | Ouvre la fenêtre **Import / Export personas**. |
| **More actions** (plus d'actions, **⋯**) | **Select personas** (sélectionner des personas) active le mode sélection, pour en déplacer, exporter ou supprimer plusieurs à la fois. |
| Champ de recherche | Texte indicatif **Search personas/tags** (rechercher des personas/tags). Il cherche dans le nom, la description, le commentaire et les tags. Pour les recherches par tag, voir [Recherche](library-organization.md#search). |
| Menu déroulant de tri | **Manual order** (ordre manuel), **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** (le plus de tokens) ou **Fewest tokens** (le moins de tokens) (taille estimée, également affichée sur chaque ligne). |
| **New folder** (nouveau dossier) | Crée un dossier. Un dossier peut contenir d'autres dossiers : voir [Sous-dossiers](library-organization.md#folders-inside-folders). |
| **Tags** | Ouvre la liste des tags pour filtrer. Voir [Tags](library-organization.md#tags). |

En **Manual order**, fais glisser une ligne, ou appuie sur <kbd>Alt</kbd>+<kbd>Up</kbd> ou <kbd>Alt</kbd>+<kbd>Down</kbd> sur une ligne qui a le focus. Sur écran tactile, appuie longuement sur une ligne pour la saisir. Passe le pointeur sur une ligne pour voir **Duplicate** (dupliquer) et **Delete** (supprimer). Un bouton **Load more** (charger plus) apparaît quand tes personas ne tiennent pas sur une seule page. Sans aucun persona, le panneau affiche **No personas yet**.

### Faire flotter le panneau Personas (ordinateur)

Clique sur **Float Personas** (faire flotter Personas) dans l'en-tête du panneau (le bouton image dans l'image), ou fais glisser fermement l'en-tête, pour ouvrir le panneau dans sa propre fenêtre à côté de ton travail. Étiré en largeur, il affiche les lignes de la liste sur deux colonnes, et sur trois dans une fenêtre très large. Le déplacement, l'ancrage et la fermeture fonctionnent comme pour Settings : voir [Faire flotter un panneau à côté de ton travail](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Le Persona editor

Ouvrir un persona remplace la zone de chat par le Persona editor en pleine page. L'en-tête contient :

- Une flèche **Back** (retour).
- La tuile d'avatar. Clique dessus pour téléverser une image. Si une connexion de génération d'images est configurée, un bouton baguette peut aussi en générer une.
- Le champ de nom et un champ de commentaire, pour une courte étiquette comme `Modern AU version`.
- **Save**, désactivé tant que tu n'as rien modifié.
- Le menu **…** (**More actions**, Plus d'actions), avec **Ask Professor Mari** (demander à Professor Mari), **Export persona** (exporter le persona), **Move to Characters** (déplacer vers Characters), **Add persona as character** (ajouter le persona comme personnage), **Duplicate persona** (dupliquer le persona) et **Delete persona** (supprimer le persona).

Quitter l'éditeur enregistre d'abord tes modifications. Si l'enregistrement échoue, l'éditeur reste ouvert avec ton brouillon.

L'éditeur de persona fonctionne comme l'[éditeur de personnage](creating-and-editing-characters.md#the-character-editor-at-a-glance) : un panneau latéral regroupe ses sections, et toutes les sections se trouvent sur une seule page que tu fais défiler. Les notes ci-dessous couvrent ce qui diffère.

| Section | Notes propres aux personas |
| --- | --- |
| **Basics** (informations de base) | L'avatar, **Nom**, **Créateur**, **Titre / commentaire**, **Nom phonétique** (utilisé uniquement quand la synthèse vocale lit ton nom), **Autres noms** et **Tags**. Les chats Roleplay peuvent afficher tes autres noms dans la couleur du nom. Voir [Colorer ton nom dans les messages](choosing-your-persona.md#color-your-name-in-messages). |
| **Personality & story** | Voir [Personnalité et histoire](#personality--story) plus bas. |
| **Apparence** | Ton apparence, avec les **Tags d'image** et la **Garde-robe**, comme pour les personnages. |
| **Colors** | Les couleurs du nom, des dialogues et de la bulle de message. Voir [Couleurs des personnages et Caractéristiques de Roleplay](colors-and-stats.md). |
| **Images** | **Fiche de personnage**, **Sprites** et **Galerie**, comme pour les personnages. Voir [Sprites de personnage](sprites.md) et [Galeries de personnages et de personas](galleries.md). |
| **Dialogue** | **Exemple de dialogue** : des exemples d'échanges. Sépare-les avec `<START>`. Utilise `{{user}}` pour ton persona et `{{char}}` pour l'autre personnage. Un persona n'a pas de salutations. |
| **Conversation** | Des champs utilisés uniquement en mode Conversation. Voir [Profils du mode Conversation](../conversation/profiles.md). |
| **Lorebook** | Rattache des lorebooks qui s'activent quand ce persona est dans le chat. Voir [Lier des lorebooks aux personnages et aux personas](../lorebooks/linking-to-characters.md). |
| **Game stats** (caractéristiques de jeu) | Les barres d'état et les attributs RPG. Voir [Caractéristiques du persona](colors-and-stats.md#persona-stats). |
| **Card details** (détails de la fiche) | **ID du persona** avec **Copier**, **Version** (`1.0` par défaut) avec un interrupteur **Versionnage automatique**, **Résumé** (une ou deux phrases pour l'aperçu de la fiche et la recherche dans **Personas**, non envoyées à l'IA dans les chats), **Notes du créateur** (jamais envoyées à l'IA) et **Historique des versions**. |

Un persona n'a pas de section **Greetings & dialogue** (salutations et dialogue), **Player setup** (configuration du joueur), **Voix** ou **Prompts & scripts** (prompts et scripts).

<a id="card-tab"></a>

<a id="personality--story"></a>

### Personnalité et histoire

La section **Personality & story** contient les champs qui te décrivent à l'IA.

| Champ | Quoi écrire | Envoyé à l'IA |
| --- | --- | --- |
| **Description** | Ton identité générale et ton rôle. | Dans chaque prompt |
| **Personality** (personnalité) | Tempérament, comportement, façons de parler. | Oui |
| **Backstory** (passé) | Histoire, origines, relations. | Oui |
| **Scenario** (scénario) | Ta situation par défaut dans les roleplays. | Oui |
| **Public face** (image publique) | La fiche sans ses éléments privés. | Seulement via `{{personaPublicFace}}`, si la source **Persona** d'un agent est réglée sur **Public face**, ou via **Send public face** (envoyer l'image publique) d'un chat Roleplay |

**Profil public**, ainsi que l'onglet **Tags d'image** de **Apparence** avec ses **Negative tags** (tags négatifs), fonctionnent comme pour les personnages. Voir [Personnalité et histoire](creating-and-editing-characters.md#personality--story) et [Apparence](creating-and-editing-characters.md#appearance). Un chat Roleplay peut aussi envoyer ton **Profil public** à la place du reste de ta fiche. Voir [N'envoyer que ton profil public](choosing-your-persona.md#send-only-your-public-face). Les zones de texte prennent en charge les macros.

Ces fonctions marchent comme sur les personnages, avec le persona pour sujet :

- Le bouton baguette au-dessus de chaque champ l'écrit pour toi. Voir [Écrire un champ de la fiche avec la baguette](creating-and-editing-characters.md#write-a-card-field-with-the-wand).
- La **Garde-robe** sous **Apparence** contient des tenues et des transformations qu'un chat peut choisir dans **Réglages du chat → Garde-robe**. Voir [Garde-robe : tenues et transformations](wardrobe.md).
- **Add alternative field** (ajouter un champ alternatif), sous chaque champ, donne une autre version du champ à certains chats. La liste **Active in** (actif dans) ne montre que les chats qui utilisent ce persona, et les affectations sont suspendues quand un chat choisit un autre persona. Tu peux nommer chaque alternative et passer de l'une à l'autre depuis **Chat settings → Card field alternatives** (réglages du chat → alternatives des champs de la fiche). Voir [Utiliser un champ alternatif dans certains chats](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Historique des versions** se trouve dans la section **Card details**. Avant ta première modification, il affiche `Previous persona states will appear here after the next edit.` **Réinitialiser** supprime tous les instantanés et remet la version à 1.0. Voir [Historique des versions](creating-and-editing-characters.md#version-history).

<a id="stats-tab"></a>

### Caractéristiques de jeu

La section **Game stats** comporte deux blocs distincts : **Activer Persona Stats** (des barres d'état pour les besoins comme la faim et l'humeur, que l'agent **Persona Stats** ajuste au fil de l'histoire) et **Activer les Caractéristiques de Roleplay** (des réserves comme les HP et des attributs comme la force). Elle contient aussi **Champs personnalisés du tracker** (voir [Champs personnalisés du tracker](colors-and-stats.md#tracker-custom-fields)), **Icône de Game mode** et, quand un ensemble de règles de Game mode est installé, **Fiches d'ensemble de règles**. Les valeurs que tu définis servent de valeurs de départ par défaut pour les nouveaux chats. Voir [Caractéristiques du persona](colors-and-stats.md#persona-stats) et [Comment les agents mettent à jour tes caractéristiques](colors-and-stats.md#how-agents-update-your-stats).

## Importer et exporter des personas

Les personas utilisent la même fenêtre d'import et les mêmes formats d'export que les personnages. Pour importer, clique sur **Import / Export** dans le panneau **Personas**, puis sur **Import** (importer). La fenêtre **Import persona** (importer un persona) accepte les mêmes fichiers que **Import character** (importer un personnage), plusieurs à la fois. Pour exporter, clique sur **…**, puis sur **Export persona** dans l'éditeur. Pour en exporter plusieurs, clique sur **Import / Export**, puis sur **Export** (exporter), coche les personas et clique sur **Export (N)**. La fenêtre **Export persona** propose **Marinara native** (natif Marinara), **Compatible JSON** (JSON compatible) et **Compatible PNG card** (fiche PNG compatible). Voir [Importer et exporter des personas](import-export.md#import-and-export-personas).

## Dupliquer ou supprimer un persona

Pour dupliquer, clique sur **Duplicate** dans une ligne ou sur **Duplicate persona** dans le menu **…** de l'éditeur. La copie s'appelle "{original name} (copy)" et garde tous les champs de fiche, les couleurs, les caractéristiques et les champs Convo. Aucun chat ne change de persona.

Pour supprimer, clique sur **Delete** dans une ligne ou sur **Delete persona** dans le menu **…** de l'éditeur, puis confirme. Tu ne peux pas annuler la suppression. Pour en supprimer plusieurs, clique sur **More actions** (**⋯**), puis sur **Select personas**, coche les personas et utilise **Delete** dans la barre de sélection. Si une suppression échoue, ces personas restent sélectionnés pour que tu puisses réessayer.

<a id="move-a-card-between-characters-and-personas"></a>

## Déplacer une fiche entre Characters et Personas

**Déplacer vers Personnages**, dans le menu **…** du Persona editor, et **Déplacer vers Personas**, dans celui du Character editor, déplacent la même fiche vers l'autre bibliothèque. Rien n'est copié. La fiche garde ses chats, sa galerie, ses versions, ses lorebooks et sa voix, et l'éditeur reste ouvert sur elle.

- Les modifications non enregistrées sont d'abord enregistrées. Si l'enregistrement échoue, la fiche reste où elle est.
- Chaque bibliothèque a ses propres dossiers : la fiche est donc retirée de ses dossiers.
- Un message propose **Annuler** pendant quelques secondes. Il remet la fiche dans sa bibliothèque et dans les dossiers qu'elle a quittés.
- Professor Mari reste un personnage.
- Si tu incarnes la fiche dans un chat, tu continues à l'incarner après le déplacement. Ses lorebooks, sa tenue et l'historique de ses messages dans ce chat sont conservés.
- Une partie existante garde son joueur après un déplacement. Pour une nouvelle partie, tu peux seulement choisir un joueur parmi tes personas.

Pour garder la fiche et créer plutôt une copie indépendante dans l'autre bibliothèque, utilise **Add persona as character** ou **Import character as persona** (importer le personnage comme persona).

## Ajouter un persona comme personnage

**Add persona as character**, dans le menu **…** de l'en-tête de l'éditeur, crée une nouvelle fiche parmi tes personnages. Elle reprend les champs de la fiche et l'avatar, mais pas la galerie ni la fiche de référence du personnage (**Character sheet**). Règle de nouveau trois choses sur la nouvelle fiche : le recadrage de l'avatar, une **Icône de Game mode** prise dans la galerie et les chats qui utilisent un champ alternatif. Le persona reste tel quel. Pour modifier la nouvelle fiche, voir [Créer et modifier des personnages](creating-and-editing-characters.md).

## Guides associés

- [Choisir ton persona dans un chat](choosing-your-persona.md)
- [Couleurs des personnages et Caractéristiques de Roleplay](colors-and-stats.md)
- [Garde-robe : tenues et transformations](wardrobe.md)
- [Créer et modifier des personnages](creating-and-editing-characters.md)
- [Profils du mode Conversation](../conversation/profiles.md)
- [Macros](../prompts/macros.md)
