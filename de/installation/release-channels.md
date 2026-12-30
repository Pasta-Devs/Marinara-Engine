# Release-Kanäle

Ein Release-Kanal ist die Version von Marinara, die bei dir läuft. Die meisten bleiben bei **Latest stable**. Wechsle auf einen anderen Kanal, um neue Funktionen auszuprobieren, bevor sie erscheinen, und wechsle zurück, wann immer du willst.

| Kanal | Branch | Was er ist |
| --- | --- | --- |
| **Latest stable** | `main` | Das neueste Release. Das ist die normale Wahl. |
| **Staging/UAT** | `staging` | Das nächste Release, während es getestet wird. Es bekommt neue Funktionen zuerst und kann Fehler haben. |
| **ui/kolacheee** | `ui/kolacheee` | Die Version von kolacheee mit anderem Layout und Design. Sie bekommt jeden Tag die Änderungen von **Staging/UAT** und dazu eigene Änderungen. |

Ein Branch ist eine Entwicklungslinie im Code von Marinara auf GitHub. Die Liste der Kanäle kann sich ohne Update der App ändern.

> **Warnung:** Ein Vorabversions-Kanal kann deine Daten in einem neueren Speicherformat speichern, das **Latest stable** nicht öffnen kann. Mach vor dem Wechsel eine Sicherung mit **Download backup** (Sicherung herunterladen). Siehe [Auf eine ältere Version zurückgehen](../UPGRADING.md#downgrading-to-an-older-version).

<a id="which-way-works-on-your-device"></a>

## Welcher Weg auf deinem Gerät geht

| Deine Installation | So wechselst du |
| --- | --- |
| Desktop-App unter Windows, macOS oder Linux | In den **Settings** (Einstellungen) der App. Siehe [Desktop-App](#desktop-app). |
| Android-App von GitHub | In den **Settings** (Einstellungen) der App. Siehe [Android-App](#android-app). |
| Android-App aus Google Play | Nicht möglich. Installationen aus Google Play haben keinen **Release channel** (Release-Kanal). Nimm die App von GitHub, um einen Kanal auszuprobieren. |
| App für iPhone oder iPad | Mit einem TestFlight-Link für jeden Kanal. Siehe [App für iPhone und iPad](#iphone-and-ipad-app). |
| `start.bat`, `start.sh` oder Termux | In den **Settings** (Einstellungen) oder mit zwei Befehlen. Siehe [Launcher- und Quellcode-Installationen](#launcher-and-source-installs). |
| Docker oder Podman | Nur **Latest stable** und **Staging/UAT**. Siehe [Docker oder Podman](#docker-or-podman). |

<a id="desktop-app"></a>

## Desktop-App

Die Desktop-App kommt mit **Latest stable**. Du wechselst den Kanal in der App. Für eine neue Installation installierst du zuerst die App, siehe [Desktop-App](desktop-app.md), und wechselst dann.

### Zu ui/kolacheee oder Staging/UAT wechseln

1. Öffne **Settings → Advanced → Server & updates** (Einstellungen → Erweitert → Server und Updates) und such **Release channel** (Release-Kanal).
2. Wähle **ui/kolacheee** oder **Staging/UAT**. Die Zeile darunter sagt, was das für ein Kanal ist.
3. Klick auf **Switch channel** (Kanal wechseln) und dann in der Frage der App auf **Accept** (annehmen).
4. Klick auf **Restart now** (Jetzt neu starten) oder auf **Later** (Später), um beim nächsten Start der App zu wechseln.

Der erste Start auf einem Kanal dauert zehn Minuten oder länger, weil die App den Branch von GitHub herunterlädt und baut. Danach steht im Menü des Tray-Symbols **Channel:** (Kanal) mit dem Namen des Kanals.

### Zurück zu Latest stable

Wähle unter **Release channel** (Release-Kanal) **Latest stable**, klick auf **Switch channel** (Kanal wechseln) und starte die App dann neu. Um zwischen **ui/kolacheee** und **Staging/UAT** zu wechseln, wähle den anderen Kanal auf dieselbe Weise.

Zu Updates, Sicherungen und dem, was passiert, wenn ein Build fehlschlägt, siehe [Zu einem Vorabversions-Kanal wechseln](desktop-app.md#switch-to-a-pre-release-channel).

<a id="android-app"></a>

## Android-App

Release-Kanäle gibt es nur in der Android-App von GitHub. Eine Kopie aus Google Play bekommt ihre Versionen über Google Play. Wie du die App von GitHub installierst, steht unter [Android-App](android-app.md).

### Zu ui/kolacheee oder Staging/UAT wechseln

1. Öffne **Settings → Advanced → App version** (Einstellungen → Erweitert → App-Version) und such **Release channel** (Release-Kanal).
2. Wähle **ui/kolacheee** oder **Staging/UAT**.
3. Tippe auf **Switch channel** (Kanal wechseln). Die App lädt den Kanal herunter und zeigt, wie weit sie ist.
4. Tippe auf **Restart now** (Jetzt neu starten). Marinara startet auf dem neuen Kanal neu.

Der Download braucht eine Internetverbindung und etwas freien Speicher.

### Zurück zu Latest stable

Wähle unter **Release channel** (Release-Kanal) **Latest stable**, tippe auf **Switch channel** (Kanal wechseln) und dann auf **Restart now** (Jetzt neu starten).

Zu Updates und dem, was passiert, wenn ein Kanal nicht startet, siehe [Zu einem Vorabversions-Kanal wechseln](android-app.md#switch-to-a-pre-release-channel).

<a id="iphone-and-ipad-app"></a>

## App für iPhone und iPad

Eine iPhone-App kann keine neue Version von sich selbst herunterladen. Deshalb kommt jeder Vorabversions-Kanal als eigener TestFlight-Build. TestFlight ist die App von Apple, mit der man Apps testet, bevor sie im App Store sind.

### Zu ui/kolacheee oder Staging/UAT wechseln

1. Installiere **TestFlight** aus dem App Store.
2. Öffne auf deinem iPhone oder iPad den Link des Kanals, den du willst: [ui/kolacheee auf TestFlight](https://testflight.apple.com/join/dQFpkG5g) oder [Staging/UAT auf TestFlight](https://testflight.apple.com/join/j5NWcw7e).
3. Tippe auf **Accept** (Annehmen) und dann in TestFlight auf **Install** (Installieren). Der TestFlight-Build ersetzt die App, die du hast, und deine Daten bleiben erhalten.

Tritt nur einem Kanal bei. Mit zwei Kanälen installiert TestFlight immer den neuesten Build. Um von einem Kanal zum anderen zu wechseln, öffne in TestFlight den Kanal, den du verlässt, tippe auf **Stop Testing** (Testen beenden) und öffne dann den Link des anderen.

Welchen Kanal du nutzt, siehst du unter **Settings → Advanced → App version** (Einstellungen → Erweitert → App-Version) bei **Release channel** (Release-Kanal).

### Zurück zu Latest stable

Installiere Marinara Engine aus dem App Store, sobald Apple die App freigegeben hat. Bis dahin sind die TestFlight-Kanäle der einzige Weg, die App zu nutzen. Siehe [Eine Vorabversion ausprobieren](iphone-app.md#try-a-pre-release-version).

<a id="launcher-and-source-installs"></a>

## Launcher- und Quellcode-Installationen

Das gilt für Marinara, das mit `start.bat`, `start.sh` oder Termux installiert oder von Hand aus dem Code eingerichtet wurde. Diese Installationen sind eine Git-Kopie eines Branches. Bei jedem Start aktualisiert der Launcher von dem Branch, auf dem du bist, solange dieser Branch ein gelisteter Kanal ist.

### In den Einstellungen wechseln

1. Öffne Marinara unter `http://127.0.0.1:7860` auf dem Computer, auf dem es läuft.
2. Öffne **Settings → Advanced → Server & updates** (Einstellungen → Erweitert → Server und Updates) und such **Release channel** (Release-Kanal).
3. Wähle **ui/kolacheee**, **Staging/UAT** oder **Latest stable**.
4. Klick auf **Switch to** (Wechseln zu) mit dem Namen des Kanals. Während es läuft, zeigt der Knopf **Switching…** (Wird gewechselt …).
5. Warte auf die Meldung „Update applied successfully. Please relaunch the app to use the new version.“ (Update erfolgreich angewendet. Starte die App neu, um die neue Version zu nutzen.). Marinara beendet sich dann. Starte es mit deinem Launcher wieder.

Version 2.5.4 und älter listen nur **Latest stable** und **Staging/UAT**. Wechsle dort zuerst zu **Staging/UAT**. Danach erscheint **ui/kolacheee** in der Liste, und du kannst noch einmal wechseln.

Der Knopf funktioniert auf dem Computer, auf dem Marinara läuft. Ein anderes Gerät braucht die Einstellungen unter [Apply update](../UPGRADING.md#apply-update).

### Mit Befehlen wechseln

Beende Marinara und öffne dann ein Terminal im Marinara-Ordner: die Eingabeaufforderung unter Windows, Termux unter Android. Die Befehle sind auf jedem System gleich.

Für **ui/kolacheee**:

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

Für **Staging/UAT**:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

Zurück zu **Latest stable**:

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

Starte Marinara dann wie gewohnt mit deinem Launcher (`start.bat`, `./start.sh` oder `./start-termux.sh`). Er installiert und baut den neuen Branch und folgt ihm danach bei jedem Start.

Sagt `git checkout`, dass deine lokalen Änderungen überschrieben würden, hast du Dateien im Marinara-Ordner geändert. Sichere eine Kopie davon, führe `git stash` aus und führe die Befehle dann noch einmal aus.

### ui/kolacheee von Anfang an installieren

Um eine neue Kopie auf **ui/kolacheee** einzurichten, gib den Branch beim Herunterladen des Codes an:

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

Folge dann dem Rest von [Installation unter Windows](windows.md#install-from-source) oder [Installation unter macOS und Linux](macos-linux.md).

<a id="docker-or-podman"></a>

## Docker oder Podman

Container-Images gibt es nur für **Latest stable** und **Staging/UAT**, deshalb können Container **ui/kolacheee** nicht ausführen. Um zwischen diesen beiden zu wechseln, änderst du den Image-Tag, siehe [Installation im Container](containers.md). Gib **Staging/UAT** ein eigenes Volume, damit es deine stabilen Daten nicht ändern kann.

Um **ui/kolacheee** auf einem Server auszuprobieren, nimm stattdessen eine [Launcher- oder Quellcode-Installation](#launcher-and-source-installs).
