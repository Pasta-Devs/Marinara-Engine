# Prompt Overrides pour l'image et la vidéo

Quand Marinara crée une image ou un clip vidéo, il rédige un prompt pour le modèle d'image ou de vidéo à partir d'un gabarit. Les Prompt Overrides (remplacements de prompt) te permettent de modifier ces gabarits pour changer la façon dont les portraits, les selfies, les sprites, les illustrations de scène, les storyboards ou les clips vidéo sont décrits au modèle.

Ces gabarits ne concernent que les images et les vidéos, sauf les deux gabarits **Noodle Timeline**, qui changent la façon dont les publications de Noodle sont rédigées. Pour modifier ce qui est envoyé à ton modèle de chat, modifie plutôt un preset : voir [Éditeur de presets et gestionnaire de prompts](../prompts/presets.md).

Un sprite est un élément d'illustration d'un personnage, par exemple une expression ou une pose. Un storyboard est une série d'images illustrées tirées d'un tour de Game Mode ou d'un épisode de Roleplay terminé.

Avant de commencer : les Prompt Overrides ne comptent que pour les fonctionnalités qui génèrent des images ou des vidéos, et celles-ci demandent d'abord un compte de génération d'images ou de vidéos. Sans ce compte, le gabarit ne sert jamais. Voir [Fournisseurs de génération d'images et configuration](image-providers.md) et [Génération de vidéos de scène](scene-video.md).

## Trouver les éditeurs

Ouvre **Settings → Images & Video → Prompt Overrides** (Paramètres → Images et vidéo → Remplacements de prompt). Clique sur le titre d'un éditeur pour le déplier.

| Éditeur | Gabarits concernés |
| --- | --- |
| **Video prompt templates** (gabarits de prompt vidéo) | Vidéos de scène de Game Mode et de la galerie, messages vidéo en mode Conversation, clips de personnage des appels en mode Conversation, portraits d'expression animés. |
| **Image prompt templates** (gabarits de prompt d'image) | Selfies en mode Conversation, portraits de PNJ (personnages non-joueurs) de Game Mode, illustrations de scène, prompts de storyboard, le gabarit **Noodle Post Image**, les images des boutons **Generate with AI** (générer avec l'IA) des éditeurs, et d'autres générateurs d'images. |

## Modifier un gabarit

1. Ouvre un éditeur.
2. Choisis un gabarit dans le menu déroulant **Prompt to customize** (prompt à personnaliser). La liste dépend de l'éditeur.
3. Regarde la pastille d'état à côté, et lis la courte description sous le menu déroulant.
4. Sous **Available variables** (variables disponibles), clique sur une pastille de variable pour l'insérer. Les variables ressemblent à `${charName}`.
5. Modifie le texte dans le champ **Template** (gabarit).
6. Vérifie **Preview with example values** (aperçu avec des valeurs d'exemple) pour voir comment Marinara remplit le gabarit.
7. Corrige tout avertissement **Unknown variables**. Un nom absent de la liste **Available variables** n'est pas remplacé.
8. Clique sur **Save** (enregistrer).

Le message "Prompt override saved" s'affiche, et la pastille passe à **Custom active**.

| Pastille d'état | Signification |
| --- | --- |
| **Default** | Aucun gabarit personnalisé n'est enregistré. |
| **Custom active** | Ton gabarit enregistré est utilisé. |
| **Custom paused** | Ton gabarit est enregistré mais désactivé. |

## Conserver un gabarit sans l'utiliser

Désactive **Use custom template** (utiliser un modèle personnalisé), sous l'aperçu, puis clique sur **Save**. Marinara utilise le gabarit intégré, conserve tes modifications et affiche **Custom paused**.

## Revenir au gabarit intégré

Clique sur **Reset to Default** (rétablir la valeur par défaut). Si un remplacement est enregistré, Marinara te demande de confirmer. La pastille revient à **Default**.

## Gabarits des boutons Generate with AI des éditeurs

Les boutons **Generate with AI** des éditeurs de personnage, de persona, de garde-robe, de sprites et de lorebook utilisent chacun un gabarit de l'éditeur **Image prompt templates** :

| Bouton | Gabarit |
| --- | --- |
| Avatar → **Generate with AI** | **Character Avatar Portrait** |
| **Wardrobe** (garde-robe) → **Images** (images) d'un élément → **Generate with AI** | **Wardrobe Outfit Picture** |
| **Character Sheet** (fiche de référence) → **Generate with AI**, ou **Gallery** (galerie) → **Generate with AI** → **Character sheet** | **Character Reference Sheet** |
| **Gallery** → **Generate with AI** → **Background** (arrière-plan) | **Character Gallery Background** |
| **Gallery** → **Generate with AI** → **Sticker sheet** (planche de stickers) | **Character Sticker Sheet** |
| **Gallery** → **Generate with AI** → **Emoji sheet** (planche d'emojis) | **Character Emoji Sheet** |
| Éditeur de lorebook → couverture → **Generate with AI** | **Lorebook Cover** |
| **Sprites** → **Full-body** (corps entier) → **Generate Sprites** | **Full-Body Sprite Framing**, ajouté après le gabarit du sprite de corps entier |

**Character Avatar Portrait** et **Wardrobe Outfit Picture** sont le prompt d'image auquel s'ajoutent les tags de ton profil de style. `${appearance}` est l'apparence saisie dans la fenêtre **Generate with AI**. Pour un élément de garde-robe, c'est le personnage qui porte cet élément. Marinara n'envoie l'apparence que si ton gabarit contient `${appearance}`. Le texte intégré dépend de la **Prompt grammar** (grammaire du prompt) de ton profil de style d'image. Avec **Natural language** ou **Hybrid**, et avec le profil de style **Off** (désactivé), c'est une phrase. Avec **Tags** ou **Danbooru tags**, ce sont des tags. Quand le profil a déjà ses propres tags d'avatar, le modèle de prompt d'avatar intégré pour une grammaire à tags ne contient que `${appearance}`. Un gabarit que tu enregistres est envoyé tel que tu l'as écrit, quelle que soit la grammaire. Les tags que ton profil de style ajoute déjà, comme `upper body`, ne sont pas envoyés deux fois. Voir [Profils de style d'image](style-profiles.md).

**Full-Body Sprite Framing** peut être enregistré vide. Si le cadrage est vide, Marinara n'ajoute aucun texte de cadrage après le prompt du sprite. Les tags négatifs de corps entier, comme `cropped legs`, restent.

## Guides associés

- [Fournisseurs de génération d'images et configuration](image-providers.md)
- [Génération de vidéos de scène](scene-video.md)
- [Profils de style d'image](style-profiles.md)
- [Réglages de Noodle et reprise vers les chats](../agents/noodle-settings.md)
- [Éditeur de presets et gestionnaire de prompts](../prompts/presets.md)
- [Paramètres de génération](../prompts/generation-parameters.md)
