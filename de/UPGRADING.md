# Marinara Engine aktualisieren

Bring Marinara Engine auf eine neuere Version, such in der App nach Updates und geh zurück, wenn etwas kaputtgeht. Chats und Einstellungen bleiben bei einem Update erhalten.

## Welcher Update-Weg passt zu mir?

| So hast du installiert | So aktualisierst du |
| --- | --- |
| Desktop-App | Klick auf **Install and restart** (installieren und neu starten), wenn die App fragt. Siehe [Desktop-App](#desktop-app). |
| Android-App | Aktualisiere sie dort, woher du sie hast. Siehe [Android-App](#android-app). |
| Docker oder Podman | Hol das neue Image und starte neu. Siehe [Docker oder Podman](#docker-or-podman). |
| Windows-Installer oder `start.bat` | Schließ Marinara und öffne es wieder. Siehe [Windows](#windows). |
| `start.sh` unter macOS oder Linux | Führ `./start.sh` erneut aus. Siehe [macOS und Linux](#macos-and-linux). |
| Termux unter Android | Führ den Launcher aus oder nimm die Termux-APK. Siehe [Android (Termux)](#android-termux). |
| App für iPhone oder iPad | Sobald sie im App Store ist, kommen Updates von dort. Siehe [iPhone und iPad](#iphone-and-ipad). |
| iPhone oder iPad in Safari | Aktualisiere das Gerät, auf dem Marinara läuft. Siehe [iPhone und iPad](#iphone-and-ipad). |

Die Zeilen zu Windows, `start.sh` und Termux zeigen frühere Wege, Marinara auszuführen. Version 3.0 ist die letzte Version für sie. Zum Wechsel in eine App siehe [Eine bestehende Installation in eine App umziehen](#move-an-existing-install-into-an-app).

<a id="back-up-first"></a>

## Vorher ein Backup anlegen

Leg vor jedem großen Versionssprung ein Backup an, und immer dann, wenn du vielleicht zu einer älteren Version zurückkehren willst.

1. Öffne **Settings**.
2. Wechsle zum Tab **Data** (Daten).
3. Such den Abschnitt **Backup & restore** (Backup und Wiederherstellung).
4. Klick auf **Download backup** (Backup herunterladen).
5. Speichere die `.zip`-Datei an einem sicheren Ort.

Während der Arbeit zeigt die Schaltfläche **Creating backup…**. Danach speichert dein Browser eine `.zip` mit deinen Daten. Wie du sie wiederherstellst, steht unter [Marinara sichern und wiederherstellen](data/backup-and-restore.md).

## Update nach Plattform

Wähl den Abschnitt, der zu deiner Installation passt. Eine Git-Kopie ist eine Kopie, die mit dem Werkzeug Git installiert wurde. Dazu zählen der Windows-Installer und jeder `git clone`.

### Desktop-App

Die App sucht beim Start nach einer neuen Version.

1. Meldet die App, dass eine neue Version verfügbar ist, klick auf **Install and restart**.
2. Warte, während sie die neue Version herunterlädt, Marinara anhält und wieder startet.

Eine `.deb`-Installation unter Linux kann sich nicht selbst ersetzen. Sie bietet **Open the download page** (Downloadseite öffnen) an. Mehr dazu, zur sofortigen Suche und zum Abschalten der Suche steht unter [App aktualisieren](installation/desktop-app.md#update-the-app).

### Android-App

Die App sucht nicht von selbst nach neuen Versionen. Hol dir neue Versionen dort, woher du die App hast.

- Wenn du die App aus Google Play installiert hast, aktualisiert Google Play sie.
- Wenn du die Datei von GitHub installiert hast, [lade auf deinem Handy die neueste Android-App herunter](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). Öffne die heruntergeladene Datei und lass Android sie über die vorhandene App installieren.

> **Warnung:** Entfern die App nicht vorher. Android löscht deine Chats und Charaktere zusammen mit ihr.

### Windows

Der Launcher aktualisiert Marinara, wenn du es startest.

> **Hinweis:** Version 3.0 ist die letzte Version für den Windows-Installer und `start.bat`. Wie du spätere Versionen bekommst, steht unter [Eine vorhandene Installation in eine App umziehen](#move-an-existing-install-into-an-app).

1. Beende Marinara Engine.
2. Öffne es erneut über die Verknüpfung auf dem Desktop oder im Startmenü, oder führ `start.bat` aus.

Der Launcher holt den neuesten Code, installiert Geändertes neu, baut die App neu und startet die neue Version. Hast du den Code selbst geändert, legt er deine Änderungen beiseite und holt sie nach dem Update zurück. Gelingt das nicht, behält er deine aktuelle Version und gibt einen Hinweis aus. Vor dem Update kopiert er deine Daten, und er überspringt ein Update, das eine Version installieren würde, die zu alt ist, um deine Daten zu lesen (siehe [Downgrade auf eine ältere Version](#downgrading-to-an-older-version)). Die Kopie lässt deine automatischen Backups aus (die ZIP-Dateien `marinara-automatic-backup` im Ordner `backups/` innerhalb des Datenordners). Andere Backups in diesem Ordner werden trotzdem kopiert.

Um das Update einmal zu überspringen, führ `start.bat --skip-update` aus. Soll deine installierte Version über mehrere Starts hinweg bleiben, setz `AUTO_UPDATE_ENABLED=false` in der `.env` des Projekts. Das schaltet nur die automatischen Updates ab. Manuelle Befehle und **Einstellungen → Erweitert → Server & updates → Nach Updates suchen** funktionieren weiterhin.

Meldet der Launcher, dass Node.js zu alt ist, installier Node.js 24 LTS (Long Term Support, die empfohlene stabile Ausgabe) und starte Marinara danach erneut. Du kannst auch den neuesten Installer von der GitHub-Releases-Seite herunterladen und ausführen.

<a id="macos-and-linux"></a>

### macOS und Linux

> **Hinweis:** Version 3.0 ist die letzte Version für `start.sh`. Wie du spätere Versionen bekommst, steht unter [Eine vorhandene Installation in eine App umziehen](#move-an-existing-install-into-an-app).

1. Beende Marinara Engine.
2. Starte den Launcher aus deinem Marinara-Ordner.

```bash
./start.sh
```

Der Launcher holt den neuesten Code, installiert geänderte Abhängigkeiten neu, baut die App neu und startet die neue Version. Mit `./start.sh --skip-update` überspringst du das Update einmal, mit `AUTO_UPDATE_ENABLED=false` in der `.env` schaltest du automatische Updates ab. Ist Node.js zu alt, installier Node.js 24 LTS und starte den Launcher erneut.

<a id="docker-or-podman"></a>

### Docker oder Podman

Container werden über ein neues Image aktualisiert, nicht über den Launcher. Leg ein Backup an und führ dann diesen Befehl in dem Ordner aus, in dem deine Compose-Datei liegt.

```bash
docker compose pull && docker compose up -d
```

Mit Podman nimmst du stattdessen `podman compose`. Release-Images erscheinen als `ghcr.io/pasta-devs/marinara-engine:X.Y.Z` und `:latest`, dazu die passenden `-lite`-Tags. Ein Pull lässt deine Daten im Volume `marinara-data` unberührt. Siehe [Installation im Container](installation/containers.md).

### Android (Termux)

Termux ist die Android-App, die ein kleines Linux-System für Marinara ausführt. Der Launcher darin aktualisiert Marinara bei jedem Start.

> **Hinweis:** Version 3.0 ist die letzte Version für Termux und die Termux-APK. Wie du spätere Versionen bekommst, steht unter [Eine vorhandene Installation in eine App umziehen](#move-an-existing-install-into-an-app).

1. Öffne Termux.
2. Starte den Launcher.

```bash
cd Marinara-Engine
./start-termux.sh
```

Der Launcher aktualisiert den Code, hebt Node.js bei Bedarf an, baut die App neu und startet den Server. Macht ein Update etwas kaputt und willst du auf deiner aktuellen Kopie bleiben, häng `--skip-update` an. Um automatische Updates abzuschalten, setz `AUTO_UPDATE_ENABLED=false` in der `.env` des Projekts.

Nutzt du die Termux-APK, [lade die neueste herunter](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), also `marinara-engine-android.apk`, und öffne sie, damit Android die App aktualisiert. Öffne danach Marinara Engine und tipp auf **Install / Start Marinara**, um die Termux-Kopie zu aktualisieren und zu starten. Ein Update fragt dich nie nach Signaturdaten oder einem Geheimwert.

<a id="iphone-and-ipad"></a>

### iPhone und iPad

**Mit der App für iPhone und iPad:** Mit der App läuft Marinara auf dem Gerät selbst. Sie wird noch getestet und kommt in den App Store, sobald Apple sie freigegeben hat. Updates kommen dann aus dem App Store. Siehe [App aktualisieren](installation/iphone-app.md#update-the-app). Wenn die App ein Marinara auf einem anderen Gerät öffnet, aktualisiere Marinara auch dort.

> **Warnung:** Entfern die App nicht, um sie zu aktualisieren. iOS löscht deine Chats und Charaktere zusammen mit ihr.

**Mit Safari oder einem Symbol auf dem Home-Bildschirm:** Marinara läuft auf einem anderen Gerät. Das Symbol ist eine PWA, also eine Website, die auf dem Home-Bildschirm gespeichert ist und sich wie eine App öffnet.

1. Aktualisiere den Rechner, den Container-Host oder das Android-Gerät, auf dem dein Marinara-Server läuft. Nutz dafür den passenden Abschnitt oben.
2. Lad die App auf dem Home-Bildschirm oder den Safari-Tab neu.

Zeigt Safari weiterhin einen älteren Build, installier die PWA neu. Siehe [Die PWA löschen und neu installieren](installation/ios-pwa.md#clearing-and-reinstalling-the-pwa).

<a id="manual-update-git-copy-no-launcher"></a>

### Manuelles Update (Git-Kopie, ohne Launcher)

Nimm diesen Weg, wenn du eine Git-Kopie mit `pnpm start` statt über den Launcher startest. Führ die Befehle im Marinara-Ordner aus.

1. Hol den neuesten stabilen Code.

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
```

2. Wechsle darauf.

```bash
git merge --ff-only origin/main || git checkout --detach origin/main
```

3. Installier die Abhängigkeiten neu, bau die App neu und starte sie.

```bash
pnpm install --force --frozen-lockfile
pnpm build
pnpm start
```

Für die Staging-Version (für Testende) führst du statt der Schritte 1 und 2 diese beiden Befehle aus:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

> **Warnung:** Staging-Builds sind Vorab-Builds für Testende. Sichere deine Daten, bevor du sie verwendest.

<a id="move-an-existing-install-into-an-app"></a>

## Eine vorhandene Installation in eine App umziehen

Version 3.0 ist die letzte Version für den Windows-Installer, die Launcher `start.bat` und `start.sh` sowie Termux. Spätere Versionen gibt es als Desktop-App, Android-App und iPhone-App sowie in Docker. Der Headless-Betrieb von Marinara (ohne Fenster), zum Beispiel auf einem Server oder NAS, wird mit Docker oder Podman weiter unterstützt. Die [manuelle Einrichtung aus dem Quellcode](installation/macos-linux.md#manual-setup-without-the-launcher) bleibt.

Die Apps kopieren deine Daten. Deine vorhandene Installation bleibt, wie sie ist. Du kannst also zu ihr zurückkehren, bis du sie löschst.

### Wenn du bei Version 3.0 bleibst

Eine Installation mit Version 3.0 funktioniert weiter, bekommt aber keine späteren Versionen.

- Der Launcher gibt bei jedem Start einen Hinweis im Terminal aus. Er sagt, wo du die App bekommst, und verlinkt diesen Abschnitt.
- In Marinara sieht der Server-Betreiber das Banner **Marinara Engine is an app now** (Marinara Engine ist jetzt eine App) und kann es schließen. Unter **Settings → Advanced → Server & updates** bleiben die Links zur App und zu diesem Abschnitt stehen.
- Enthält eine neuere Version deinen Launcher nicht mehr, aktualisiert er nicht. Er startet die Version, die du hast. **Check for updates** zeigt die neuere Version weiterhin an, meldet aber „No further updates for this way of installing“ (keine weiteren Updates für diese Art der Installation) anstelle von **Apply update**.

### Vom Windows-Installer oder einem Launcher zur Desktop-App

1. Schließ Marinara.
2. Installier die Desktop-App. Siehe die [Installationsanleitung für die Desktop-App](installation/desktop-app.md).
3. Starte sie. Fragt sie **Do you already use Marinara Engine on this computer?** (Verwendest du Marinara Engine schon auf diesem Computer?), klick auf **Bring my data** (meine Daten übernehmen) und wähl den Ordner deiner vorhandenen Installation.

Was die App kopiert und was du prüfen solltest, steht unter [Daten aus einer früheren Installation übernehmen](installation/desktop-app.md#bring-your-data-from-an-earlier-install). Öffnet dein Handy das Marinara auf diesem Computer, folge auch [Andere Geräte verbinden](installation/desktop-app.md#let-other-devices-connect).

### Von einem Launcher zu Docker oder Podman

Nimm diesen Weg, wenn du Marinara headless betreibst, zum Beispiel auf einem Server. Nimm ihn auch, wenn es für deinen Computer keine Desktop-App gibt, zum Beispiel unter Linux mit ARM-Prozessor, oder wenn dir ein Container lieber ist.

1. Leg in deiner vorhandenen Installation ein Backup an. Siehe [Vorher ein Backup anlegen](#back-up-first).
2. Schließ Marinara.
3. Installier den Container. Siehe [Installation im Container](installation/containers.md).
4. Importier das Backup in das neue Marinara. Siehe [Auf einen neuen Rechner umziehen](data/backup-and-restore.md#move-to-a-new-computer).

### Von Termux zur Android-App

Du legst in Termux ein Backup an und importierst es in der Android-App. Siehe [Daten aus Termux übernehmen](installation/android-app.md#move-your-data-over-from-termux).

### Zur App für iPhone und iPad

Deine Chats liegen auf dem Computer oder Server, auf dem Marinara läuft, auch wenn du es in Safari oder über ein Symbol auf dem Home-Bildschirm öffnest. Du hast zwei Möglichkeiten:

- **Lass sie dort.** Verbinde die App mit diesem Marinara. Du musst nichts übertragen. Siehe [Mit Marinara auf einem anderen Gerät verbinden](installation/iphone-app.md#connect-to-marinara-on-another-device).
- **Übertrag sie auf dein iPhone oder iPad.** Dann braucht die App kein anderes Gerät mehr. Du legst dort, wo Marinara läuft, ein Backup an und importierst es in der App. Siehe [Daten aus einem anderen Marinara übernehmen](installation/iphone-app.md#move-your-data-over-from-another-marinara).

## Update aus der App heraus

Marinara kann bei GitHub nach einer neueren Version suchen. Manche Installationen können das Update auch aus dem Browser einspielen. Die Desktop-App aktualisiert sich stattdessen selbst, und die Handy-Apps haben keine Update-Prüfung. Dieser Abschnitt gilt also nicht für sie.

1. Öffne **Settings**.
2. Wechsle zum Tab **Advanced**.
3. Such den Abschnitt **Server & updates**.

### Einen Release-Kanal wählen

**Release channel** (Release-Kanal) legt fest, welche Builds du verfolgst.

- **Latest stable:** getaggte `vX.Y.Z`-Releases. Das ist die übliche Wahl.
- **Staging/UAT:** Vorab-Builds für Testende, die unfertig sein können. Bei dieser Wahl erscheint die Warnung „Staging builds are pre-release tester builds. Back up your app data before applying them.“
- Weitere Vorabversions-Branches erscheinen hier ebenfalls, wenn das Marinara-Team sie aufnimmt, jeder mit einer eigenen Warnung. Die Liste ist `release-channels.json` im Repository. Container-Installationen zeigen nur Latest stable und Staging/UAT, weil es nur für diese beiden Images gibt.

Die Desktop-App hat eine eigene Auswahl für **Release channel**. Siehe [Zu einem Vorabversions-Kanal wechseln](installation/desktop-app.md#switch-to-a-pre-release-channel). Alle Installationsarten, auch die Handy-Apps und Git-Befehle, stehen unter [Release-Kanäle](installation/release-channels.md).

Wählst du in einem Browser auf dem Rechner des Servers einen anderen Kanal, heißt die Update-Schaltfläche **Switch to**, gefolgt vom Kanalnamen. Sie funktioniert selbst dann, wenn gewöhnliche Updates in der App abgeschaltet sind, und zeigt **Switching…**, solange der Wechsel läuft. Entfernte Geräte können das nur, wenn sie die Bedingungen für **Apply update** (Update einspielen) unten erfüllen.

### Check for updates

Klick auf **Check for updates** (nach Updates suchen). Während der Prüfung zeigt die Schaltfläche **Checking…**. Darunter siehst du deine Version unter **Release**, deinen Commit-Code unter **Build** und, sofern bekannt, deinen **Branch**.

- Bist du aktuell, meldet eine grüne Zeile „You're up to date on“ samt deinem Release-Kanal und deiner Version.
- Gibt es ein neueres Release, zeigt eine Karte „vX.Y.Z available“ mit einem Link **Release notes**.
- Hängt eine Git-Kopie hinterher, zeigt die Karte „N commits behind“. Ein Commit ist eine gespeicherte Änderung am Code, deshalb kann die Zahl auch unveröffentlichte Arbeit enthalten.

Die Release-Prüfung bleibt rund 15 Minuten zwischengespeichert, die Zahl der Commits rund 5 Minuten. Ein zweiter Klick direkt danach kann also dieselben Zahlen zeigen.

Schlägt die Prüfung fehl, erscheint „Could not check for updates. Try again later.“ Meist steckt ein Netzwerk- oder GitHub-Problem dahinter.

### Apply update

**Apply update** aktualisiert eine Git-Kopie aus dem Browser heraus. Die Schaltfläche erscheint nur, wenn alle diese Punkte zutreffen:

- Die Installation ist eine Git-Kopie. Container und andere Installationen können Updates nicht auf diesem Weg einspielen.
- Der Branch ist `main`, `master`, `staging` oder der Branch eines aufgeführten Release-Kanals, oder die Kopie steht ohne Branch auf einem Commit (detached). Eine Kopie auf einem anderen Branch gilt als Entwicklungs-Installation, und Marinara verweigert das Update.
- Der Server-Betreiber hat `UPDATES_APPLY_ENABLED=true` in der `.env`-Datei des Servers gesetzt.
- `UPDATES_APPLY_DISABLED` ist nicht gesetzt. Diese Variable sperrt jedes Einspielen, auch den Kanalwechsel, und Launcher für Entwickler setzen sie.

Auf dem Rechner, der den Server ausführt, brauchst du zum Einspielen kein Admin-Secret. Öffne Marinara dort unter `http://127.0.0.1:7860` oder `http://localhost:7860`.

Zwei Einstellungen ändern das:

- Eine Adresse, die ein Reverse-Proxy oder Tunnel bereitstellt, zählt als anderes Gerät. Mit `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false` gelten diese Besucher als lokal, auch für die lokale Ausnahme vom Admin-Secret. Lass die Einstellung bei einem öffentlichen Proxy oder Tunnel eingeschaltet.
- Mit `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` brauchen auch lokale Anfragen das Geheimnis.

Das Einspielen von einem anderen Gerät aus ist standardmäßig abgeschaltet. Dafür braucht es alle drei Punkte:

- `UPDATES_ALLOW_REMOTE_APPLY=true` in der `.env` des Servers.
- `ADMIN_SECRET` ist in der `.env` des Servers gesetzt. Das ist ein zweites Passwort für riskante Aktionen.
- Dasselbe Geheimnis ist auf deinem Gerät unter **Settings → Advanced → Server & updates → Admin access** gespeichert.

Klick auf **Apply update**. Die Schaltfläche zeigt **Updating…**, während der Server den Code holt, neu installiert, die App neu baut und herunterfährt. Danach erscheint „Update applied successfully. Please relaunch the app to use the new version.“ Starte Marinara erneut, um das Update abzuschließen.

Wenn es nicht funktioniert hat: Fehlt **Apply update**, zeigt Marinara den Grund an.

- Container-Installationen zeigen das Image-Tag und den Befehl `docker compose pull && docker compose up -d`, den du auf dem Host ausführst.
- Git-Kopien mit abgeschaltetem Einspielen zeigen einen manuellen Befehl zum Kopieren.
- Installationen, deren Launcher die neue Version nicht mehr enthält, melden „No further updates for this way of installing“. Siehe [Eine vorhandene Installation in eine App umziehen](#move-an-existing-install-into-an-app).
- Andere Installationen zeigen einen Link **Download** zum GitHub-Release.

<a id="refresh-the-app-in-your-browser"></a>

## Die App im Browser neu laden

**Refresh app** (App neu laden) sitzt im selben Abschnitt **Server & updates**. Die Schaltfläche aktualisiert nicht den Server. Sie entfernt den Service Worker (ein kleines Skript, mit dem dein Browser Benachrichtigungen anzeigt) und alles, was eine ältere Version von Marinara für die App gespeichert hat, und lädt dann die aktuelle Version der Seite. Deine Chats und Einstellungen bleiben erhalten.

Nutz sie, wenn die App veraltet oder leer aussieht, obwohl der Server schon aktualisiert ist. Während der Arbeit zeigt die Schaltfläche **Refreshing…**.

<a id="your-data-and-optional-downloads"></a>

## Deine Daten und optionale Downloads

Ein Update ersetzt den Programmcode, nicht deinen Datenordner oder das Volume `marinara-data`. Chats, Charaktere, Personas, Lorebooks, Presets, Verbindungen und Einstellungen bleiben, wo sie sind. Wo die Daten liegen, steht unter [Marinara sichern und wiederherstellen](data/backup-and-restore.md).

- **Alter und Nutzungsbedingungen.** Eine Installation, die noch nicht gefragt hat, fragt nach dem Update einmal, ob du 18 oder älter bist, und zeigt die Nutzungsbedingungen. Siehe [Alter bestätigen und Nutzungsbedingungen annehmen](home/welcome.md#confirm-your-age-and-accept-the-terms). Bis du antwortest, wartet nur die Seite der App. Der Server läuft weiter, mit seinen automatischen Updates und den Verbindungen von Gästen im Mehrspielermodus.
- **Optionale Pakete.** Kommst du von einer Version, die Erstanbieter-Agenten, Karten, Anrufe oder Conversation-Spiele mitgeliefert hat, lädt der erste Start die passenden optionalen Pakete herunter. Deine Auswahl, deine Einstellungen und der Verlauf bleiben erhalten. Lass den Server für diesen ersten Start online. Ist die Download-Quelle nicht erreichbar, versucht Marinara es beim nächsten Start erneut und löscht nichts.
- **Sprache der Anleitungen.** Nutzt du eine heruntergeladene Doku-Sprache (**Settings → General → Documentation language**), frischt der erste Start nach einem Update sie auf. Ist die Quelle nicht erreichbar, behält Marinara dein installiertes Paket, zeigt fehlende Anleitungen auf Englisch und versucht es beim nächsten Start erneut.
- **Konten für Music & sound effects.** Beim Upgrade von einer Version ohne diesen Kontotyp bekommt jedes Audio-Konto mit eingeschalteter Generierung ein separates Konto für Music & sound effects. Ältere eigenständige ElevenLabs-Einstellungen für Game können ein eigenes erzeugen, sodass du mehr als eines sehen kannst. Sprachkonten und Stimmenzuweisungen bleiben unverändert, und gespeicherte Game-Konto-IDs ändern sich nicht. Die Generierung funktioniert nur, wenn das passende migrierte Konto verfügbar ist und darin die Option für Musik oder Soundeffekte eingeschaltet ist. Wähle andernfalls ein anderes geeignetes Konto. Entfernst du ein migriertes Konto, wird es beim Neustart nicht neu angelegt. Aus einem Profil wiederhergestellte Endpunkte bleiben unverfügbar, bis du sie lokal geprüft und gespeichert hast.
- **Verbundene Chats.** Verknüpfungen von vor der Auswahl **Out of character** / **Part of the story** funktionieren weiter. War **Time together** oder **Allow character DMs** eingeschaltet, zählen sie als Teil der Geschichte, sonst als außerhalb der Rolle. Siehe [Verbundene Chats](chats/connected-chats.md).
- **Sprache der Oberfläche.** Sprachpakete für die Oberfläche lädst du separat und von Hand herunter. Beim ersten Update von einer Version mit mitgelieferten Übersetzungen kehrt die Oberfläche zu Englisch zurück. Wähl deine Sprache unter **Settings → General → Language** erneut aus. Spätere Updates behalten heruntergeladene Pakete. Mit **Refresh language pack** (Sprachpaket aktualisieren) holst du neue Übersetzungen. Fehlende Übersetzungen erscheinen auf Englisch.

<a id="updating-from-250"></a>

## Gemeinsam genutzte Server nach einem Update

Die Update-Schritte sind für einen Server, den andere Geräte oder Personen nutzen, dieselben. Prüfe nach einem Update von 2.5.0 oder älter diese Punkte:

- **Ein Reverse-Proxy oder Tunnel auf demselben Computer.** Besucher, die nginx, Caddy, Cloudflare Tunnel, Tailscale Serve oder ngrok an Marinara weiterreichen, zählen als entfernt. Ohne Anmeldung sehen sie die Einrichtungsseite, und Backups und andere geschützte Aktionen brauchen das Admin-Secret. Siehe [Reverse-Proxys und Tunnel auf demselben Rechner](REMOTE_ACCESS.md#reverse-proxies-and-tunnels-on-the-same-computer).
- **Tailscale-Anmeldeausnahme.** Direkte Verbindungen zur Tailscale-Adresse dieses Computers überspringen die Anmeldung weiterhin. Andere Verbindungen aus `100.64.0.0/10` überspringen sie nicht mehr, und Besucher über Tailscale Serve und Funnel brauchen eine Anmeldung. Siehe [Ausnahme für Tailscale und Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Docker mit Passwort oder Allowlist.** Ist eine Anmeldung gesetzt (eine App-Anmeldung oder Basic Auth), fragt auch der Browser auf dem Host-Computer danach. Dasselbe gilt für `TRUSTED_AUTH_PROXY`, außer der Proxy ist der, der sich verbindet. Ist nur `IP_ALLOWLIST` gesetzt, wird der Browser auf dem Host abgewiesen, solange du das Gateway des Containers nicht einträgst. Nutze also eine Anmeldung. Siehe [Ausnahme für Tailscale und Docker](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Chats und Profile, die in eine andere Installation umziehen.** Ein Chat-Verlauf, ein Einstellungsprofil oder ein vollständiges Profil nimmt **Discord mirror**, **DeepLX URL**, **DeepL API key** und **Intiface URL** nicht mehr in eine andere Installation mit. Trag sie dort neu ein. Deine eigenen Profile und ein vollständiges Profil, das in derselben Installation wiederhergestellt wird, behalten sie.
- **Ausgesperrt nach dem Update?** Siehe [Ausgesperrt nach dem Update](REMOTE_ACCESS.md#locked-out-after-updating).

<a id="downgrading-to-an-older-version"></a>

## Downgrade auf eine ältere Version

Ein älterer Build kann keine Daten öffnen, die in einem neueren Speicherformat gespeichert wurden. Das Speicherformat ist eine Nummer für die Art, wie Marinara deine Daten auf der Festplatte anordnet. Sie ist unabhängig von der Versionsnummer und ändert sich nur, wenn sich diese Anordnung ändert. Version 2.5.4 verwendet Speicherformat 13, und 2.5.3 kann es nicht öffnen.

Der Launcher überspringt ein Auto-Update, das eine inkompatible Version installieren würde, und der Updater in der App verweigert das Einspielen. Um zu einem älteren Build zurückzukehren:

1. Stoppe Marinara.
2. Stelle ein vollständiges Backup wieder her, das du vor dem Upgrade erstellt hast. Siehe [Marinara sichern und wiederherstellen](data/backup-and-restore.md).
3. Starte den älteren Build.

Ändere die Formatnummer nicht von Hand. Als deine Daten Format 12 erreichten, hat Marinara die alten Persona-Dateien einschließlich früherer `.pre-v11`-Kopien in `storage/tables/personas.pre-v12/` aufbewahrt.

Sind deine Daten älter als Speicherformat 8, kann ein einzelner Konvertierungsbefehl die Chat-Dateien in das alte Layout zurückversetzen. Siehe [Nach dem Wechsel zu einer älteren Version zeigen Chats keine Nachrichten](TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version).

<a id="going-back-to-250"></a>

### Zurück zu 2.5.0

Version 2.5.0 kann keine Daten öffnen, die auf Speicherformat 8 oder neuer aktualisiert wurden. Verwende ein Backup von vor dem Update.

Bei älteren Daten, die 2.5.0 öffnen kann, kennt die Version nicht, was neuere Funktionen hinzugefügt haben: einige Verbindungseinstellungen, die Angaben zum Neugenerieren von Chat-Bildern sowie Teile von Game-Checkpoints, Uhren aus Regelsätzen und Szenenvideos. Sobald 2.5.0 einen Chat oder eine Verbindung speichert, etwa wenn du eine Nachricht sendest, einen Spielzug machst, ein Bild erstellst oder eine Verbindung änderst, entfernt es diese neueren Daten aus dem gesamten Chat beziehungsweise der gesamten Verbindung. Ein erneutes Update holt sie nicht zurück.

Damit du genau dorthin zurückkehren kannst, wo du warst, leg vor dem Update ein Backup an. Siehe [Vorher ein Backup anlegen](#back-up-first).

## Wenn ein Update fehlschlägt

Die meisten Fehlschläge kommen von einer alten Node.js-Version, einem unvollständigen Download oder einem veralteten Browser-Cache.

- Meldet der Launcher, Node.js sei zu alt, installier Node.js 24 LTS und starte erneut.
- Wirkt die App nach dem Server-Update kaputt, klick auf **Refresh app**.
- Lässt sich eine Git-Kopie nicht sauber aktualisieren, nimm die Befehle für das [manuelle Update](#manual-update-git-copy-no-launcher).

Fehlermeldungen und Lösungen findest du unter [Fehlerbehebung in Marinara Engine](TROUBLESHOOTING.md).

## Verwandte Anleitungen

- [Marinara sichern und wiederherstellen](data/backup-and-restore.md)
- [Fehlerbehebung in Marinara Engine](TROUBLESHOOTING.md)
- [Installationsanleitung für die Desktop-App](installation/desktop-app.md)
- [Installationsanleitung für die Android-App](installation/android-app.md)
- [Installationsanleitung für die App für iPhone und iPad](installation/iphone-app.md)
- [Installationsanleitung für Windows](installation/windows.md)
- [Installationsanleitung für macOS und Linux](installation/macos-linux.md)
- [Im Container betreiben (Docker / Podman)](installation/containers.md)
- [Installationsanleitung für Android (Termux)](installation/android-termux.md)
- [Anleitung für iOS / iPadOS (PWA)](installation/ios-pwa.md)
