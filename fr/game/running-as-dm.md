# Game Mode : diriger une partie en tant que DM

Tu peux diriger toi-même une partie au lieu de laisser l'IA raconter l'histoire. Tu écris les scènes et décides de ce qui se passe. Le Game Master (GM), le maître du jeu piloté par l'IA, met tes scènes à l'écran et gère les règles, les dés, les fiches de personnage et les combats. Dans une partie partagée, l'hôte est le DM.

<a id="choose-who-runs-the-game"></a>
## Choisir qui dirige la partie

Dans l'assistant de configuration, l'étape **Équipe** propose **Who runs the game** (qui dirige la partie) :

| Choix | Ce que tu fais | Ce que fait l'IA |
| ------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **AI Game Master** (Game Master IA) | Tu incarnes ton personnage. | Elle dirige l'histoire, les règles et les combats. C'est le choix par défaut. |
| **Co-DM** | Tu joues et tu orientes aussi l'histoire : tu dis au GM ce qui se passe ensuite et quand les combats commencent. | Elle gère les règles, les dés et les fiches, et suit tes directives. |
| **You are the DM** (tu es le DM) | Tu écris les scènes. Tu n'as pas de personnage dans l'histoire. | Elle met tes scènes à l'écran et gère les règles, les dés, les fiches, les combats et les réactions de l'équipe. |

Avec **Co-DM** ou **You are the DM**, deux réglages supplémentaires apparaissent :

- **The AI can start fights too** (l'IA peut aussi lancer des combats) : quand cette option est désactivée, un combat ne commence que si tu le demandes.
- **The AI plays the party's reactions** (l'IA joue les réactions de l'équipe) (**You are the DM** uniquement) : après ta scène, les membres de l'équipe qu'aucun joueur ne contrôle réagissent dans leur rôle. Quand cette option est désactivée, ils ne disent que ce que tu écris pour eux.

Tu peux aussi écrire une **Opening scene (optional)** (scène d'ouverture, facultative). La partie commence avec ce texte, mot pour mot. Laisse le champ vide pour que l'IA mette seulement en place la première étape de ton histoire, puis te passe la main.

<a id="write-your-story"></a>
## Écrire ton histoire

À l'étape **Objectifs**, le champ **Your story (optional)** (ton histoire, facultatif) contient l'intrigue que tu prévois : ses grands moments, ses antagonistes, ses secrets et ses fins possibles. Le GM la suit sans jamais la réécrire, et les autres joueurs ne la voient jamais. Si tu écris les étapes sous forme de liste, l'écran du DM les affiche comme plan de ton histoire.

Tu peux changer qui dirige la partie et modifier ton histoire à tout moment dans **Session → DM → Réglages**.

<a id="write-a-turn"></a>
## Écrire un tour

Quand tu es le DM, la zone de saisie sert à écrire ton tour sous forme de scène. Le GM la met à l'écran presque mot pour mot et ajoute ce qu'elle implique : jets de dés, modifications d'objets et de fiches, changements de scène et de musique.

Place tout ce que seul le GM doit savoir entre doubles parenthèses, comme `((the innkeeper is lying))`. Le GM le lit sans jamais l'afficher dans l'histoire. Les autres joueurs ne le voient jamais, et les résumés de l'histoire, le gardien du lorebook et les portraits ne le lisent pas non plus.

Les **DM tools** (outils du DM), au-dessus de la zone de saisie, t'aident à écrire :

- **Write draft** (écrire un brouillon) rédige la scène suivante à partir de tes notes, pour que tu puisses la modifier.
- **Polish** (améliorer la formulation) améliore la formulation de ta scène en conservant tout ce qui s'y passe.
- **Ideas** (idées), **Person** (personnage), **Fight** (combat) et **Recap** (récapitulatif) suggèrent ce qui pourrait se passer ensuite, créent un nouveau personnage, conçoivent un combat pour l'équipe ou résument l'histoire jusqu'ici.
- **Make something happen** (faire arriver quelque chose) ajoute une action à ton tour : demander un test, lancer un combat, donner ou retirer un objet, soigner ou blesser quelqu'un, donner une récompense, changer de scène, faire venir quelqu'un ou terminer la session. Un test peut être caché : le GM compare la compétence du personnage à la difficulté sans lancer les dés, et les joueurs ne le voient jamais.

<a id="the-dm-screen"></a>
## L'écran du DM

Appuie sur `Shift+D`, ou clique sur **DM screen** (écran du DM) dans les outils du DM, pour ouvrir l'écran du DM par-dessus le jeu. `Esc` te ramène à l'histoire. Cet écran affiche :

- **Équipe** : la santé de chaque membre et des actions accessibles d'un geste.
- **Story plan** (plan de l'histoire) : les étapes de ton histoire ou les objectifs d'une Experience. Indique l'étape où en est l'histoire, et le GM en est informé.
- **People met** (personnages rencontrés) et **Places** (lieux), regroupés par emplacement, avec celui de l'équipe en premier. **Add person** (ajouter un personnage) ajoute quelqu'un à la partie, avec un secret que seul le GM connaît.
- **Prepared fights** (combats préparés) : les combats d'une Experience et ceux que tu as enregistrés, prêts à être lancés.
- **My notes** (mes notes) : des notes privées que toi seul peux voir. Elles ne sont jamais envoyées au GM.

Des liens sur cet écran ouvrent l'éditeur de données de la partie, où tu peux modifier les quêtes, les combats, les personnages et l'arc narratif de l'IA.

<a id="fights"></a>
## Les combats

Avec le style de combat **Narrated**, un combat se déroule dans tes scènes. Le GM joue selon les règles les tours des adversaires que tu laisses ouverts, mais ne décide jamais de l'issue du combat. C'est toi qui la choisis.

Pendant un combat narré, l'écran du DM affiche un **Fight tracker** (tracker de combat) : le round, la santé et l'état de chaque adversaire, ainsi que sa participation au combat. Lancer un combat préparé remplit ce tracker. Le GM voit tes valeurs à chaque tour et s'appuie sur elles pour raconter. Pour terminer, utilise **End fight** (terminer le combat) : **Party wins** (l'équipe gagne), **Foes give up** (les adversaires se rendent), **Party escapes** (l'équipe s'échappe) ou **Party loses** (l'équipe perd).

Avec les autres styles de combat, les affrontements utilisent leur écran de bataille habituel. Voir [Game Mode : le combat](combat.md).

<a id="related-guides"></a>
## Guides associés

- [Game Mode : premiers pas](getting-started.md)
- [Game Mode : réglages de l'histoire](story-settings.md)
- [Game Mode : le combat](combat.md)
- [Game Mode : sessions et sauvegardes](sessions-and-saves.md)
