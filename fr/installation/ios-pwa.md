# Guide PWA pour iOS / iPadOS

Utilise Marinara Engine sur un iPhone ou un iPad sans l'application. Tu ouvres dans Safari un Marinara qui tourne sur un autre appareil. Tu peux ensuite l'enregistrer sur ton écran d'accueil sous forme de PWA. Une PWA (Progressive Web App) est un site web qui s'ouvre dans sa propre fenêtre, comme une application.

Pour faire tourner Marinara sur l'iPhone ou l'iPad lui-même, voir l'[application pour iPhone et iPad](iphone-app.md). L'application est en phase de test et arrivera sur l'App Store une fois qu'Apple l'aura approuvée.

## Où tourne le serveur

Lance Marinara sur l'un de ces appareils et laisse-le tourner :

- Un ordinateur Windows, macOS ou Linux avec l'[application de bureau](desktop-app.md). Suis ensuite [Laisser d'autres appareils se connecter](desktop-app.md#let-other-devices-connect).
- Un serveur domestique ou un ordinateur avec [Docker ou Podman](containers.md).
- Une ancienne installation : [Windows](windows.md), [macOS ou Linux](macos-linux.md) ou [Termux sur Android](android-termux.md).

L'[application Android](android-app.md) et l'[application pour iPhone et iPad](iphone-app.md) ne peuvent pas servir d'autres appareils.

<a id="quick-path"></a>
<a id="connect-from-safari"></a>
<a id="find-the-address-yourself"></a>

## Ouvrir Marinara dans Safari

1. Suis [Accès depuis un téléphone ou une tablette](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet) sur l'appareil serveur : définis une connexion et trouve l'adresse sous **Paramètres → Avancé → Accès**. Si aucune adresse ne s'affiche, voir [Trouver l'adresse toi-même](../REMOTE_ACCESS.md#find-the-address-yourself).
2. Sur ton iPhone ou ton iPad, scanne le QR code avec l'appareil photo, ou ouvre **Safari** et va à l'adresse, par exemple `http://192.168.1.42:7860`.
3. Connecte-toi avec le nom d'utilisateur et le mot de passe du serveur. Si tu vois plutôt une page de configuration, saisis le code de configuration à usage unique affiché dans le log du serveur (le journal du serveur) et choisis un nom d'utilisateur et un mot de passe.

L'écran d'accueil de Marinara se charge. N'utilise pas `127.0.0.1` sur ton iPhone ou ton iPad. Cette adresse désigne l'iPhone lui-même. Pour te connecter depuis un autre réseau, utilise [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

Si ça n'a pas marché : vérifie que le serveur tourne toujours et que les deux appareils sont sur le même réseau ou sur Tailscale. Vérifie l'adresse IP et le port. Voir [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

<a id="add-to-home-screen"></a>

## Ajouter à l'écran d'accueil

1. Ouvre ton serveur Marinara dans **Safari**.
2. Touche le bouton de partage, l'icône carrée avec une flèche vers le haut.
3. Fais défiler la feuille de partage et touche **Add to Home Screen** (ajouter à l'écran d'accueil).
4. Change le nom si tu le souhaites, puis touche **Add** (ajouter).

Une icône Marinara apparaît sur ton écran d'accueil. Touche-la pour ouvrir Marinara dans sa propre fenêtre, sans la barre d'adresse de Safari.

## Utiliser le HTTPS si l'application se comporte mal

Une PWA fonctionne mieux en HTTPS, une connexion sécurisée dont l'adresse commence par `https://`. Une simple adresse `http://` fonctionne dans Safari. Certaines versions d'iOS et d'iPadOS limitent une application de l'écran d'accueil sur une simple adresse `http://`. Si cela arrive, sers Marinara en HTTPS, ou garde-le en signet Safari.

Tailscale seul ne fait pas passer une adresse en HTTPS. Utilise une configuration Tailscale qui sert le HTTPS, ou demande au propriétaire du serveur de placer Marinara derrière du HTTPS. Voir [Accès à distance](../REMOTE_ACCESS.md#serving-over-https).

<a id="clearing-and-reinstalling-the-pwa"></a>

## Effacer et réinstaller la PWA

Il arrive que Safari garde une ancienne version de l'application, ou que l'application enregistrée se bloque. La réinstaller règle en général le problème. Tes chats, tes personnages et tes réglages sont sur le serveur : la réinstallation ne les supprime donc pas.

1. Appuie longuement sur l'icône Marinara de ton écran d'accueil.
2. Touche l'option qui supprime l'application, puis confirme.
3. Ouvre l'application **Settings** (Réglages) sur ton iPhone ou ton iPad.
4. Touche **Safari**. Sur les versions récentes d'iOS et d'iPadOS, l'entrée se trouve parfois sous **Apps**, puis **Safari**.
5. Touche **Advanced** (avancé), puis **Website Data** (données de sites web).
6. Cherche l'entrée de ton adresse Marinara. Si tu ne la vois pas, touche **Show All Sites** (afficher tous les sites).
7. Balaie l'entrée vers la gauche et touche **Delete** (supprimer).
8. Rouvre Marinara dans **Safari** et ajoute-le de nouveau à l'écran d'accueil, en suivant les étapes ci-dessus.

## Dépannage

**La page refuse de se charger dans Safari.** Vérifie que le serveur tourne, que les deux appareils sont sur le même réseau ou sur Tailscale, et que l'adresse IP et le port `7860` sont corrects. Voir [Accès à distance](../REMOTE_ACCESS.md) et [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md).

**Safari affiche une page de connexion ou de configuration après une mise à jour.**

- Connecte-toi sur `/login` avec le nom d'utilisateur et le mot de passe du serveur.
- Si aucune connexion n'existe, saisis sur la page de configuration le code de configuration à usage unique du log du serveur.
- Si le serveur n'affiche aucun code, définis la connexion sur l'appareil serveur, sous **Settings → Advanced → Access**.
- Une erreur **403** peut signifier que ton iPhone n'est pas dans `IP_ALLOWLIST`. C'est le propriétaire du serveur qui modifie cette liste.
- La PWA ne peut pas réinitialiser la connexion du serveur. Le propriétaire du serveur peut la réinitialiser : voir [Option 1 : connexion](../REMOTE_ACCESS.md#option-1-login-recommended).

Voir [Verrouillé après une mise à jour](../REMOTE_ACCESS.md#locked-out-after-updating).

**Safari affiche toujours une ancienne build.** Recharge la page. Si elle a encore l'air ancienne, réinstalle la PWA en suivant les étapes ci-dessus.

**L'application de l'écran d'accueil se ferme ou devient blanche pendant la génération.** Rouvre-la et retourne au chat. Un serveur sain continue de travailler : les réponses du chat et les demandes d'image d'Illustrator continuent sur le serveur, et le chat rouvert s'actualise quand elles se terminent. **Stop** (arrêter) annule toujours la génération dans le chat sélectionné. Si l'écran blanc revient sans cesse, signale-le avec tes Support diagnostics.

**Un bandeau rouge annonce que les enregistrements échoueront silencieusement.** C'est un avertissement de confiance réseau émis par le serveur, pas un problème de ton iPhone ou de ton iPad. Le propriétaire du serveur doit faire confiance à ton adresse. Voir [Accès à distance](../REMOTE_ACCESS.md#why-is-my-save-blocked-csrf).

**Les actions privilégiées sont bloquées.** Certaines actions de maintenance demandent le secret d'administration (un second mot de passe) fourni par le propriétaire du serveur. Enregistre-le sur ton iPhone ou ton iPad dans **Settings → Advanced → Server & updates → Admin access** (Paramètres → Avancé → Serveur et mises à jour → Accès administrateur). Voir [Accès à distance](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).

## Guides associés

- [Guide d'installation de l'application pour iPhone et iPad](iphone-app.md)
- [Accès à distance : connexion et liste d'autorisation d'IP](../REMOTE_ACCESS.md)
- [Foire aux questions](../FAQ.md)
- [Résoudre les problèmes de Marinara Engine](../TROUBLESHOOTING.md)
- [Guide d'installation Android (Termux)](android-termux.md)
