# Installationsanleitung für die Desktop-App

Mit der Desktop-App von Marinara Engine läuft Marinara auf deinem Computer, in einem eigenen Fenster. Es gibt sie für Windows, macOS und Linux, und für eine neue Installation auf diesen Systemen ist sie die erste Wahl. Du brauchst weder einen Browser noch Node.js oder Git.

## App herunterladen

1. Öffne das [neueste Release](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest).
2. Lade die Datei für deinen Computer herunter. In der Tabelle steht `<version>` für die Versionsnummer.

| Dein Computer | Datei |
| --- | --- |
| Windows, 64-Bit-Prozessor von Intel oder AMD | `Marinara-Engine-<version>-windows-x64.exe` |
| Mac mit Apple Silicon | `Marinara-Engine-<version>-macos-arm64.dmg` |
| Mac mit Intel-Prozessor | `Marinara-Engine-<version>-macos-x64.dmg` |
| Ubuntu, Debian und andere Linux-Systeme, die `.deb`-Dateien verwenden, 64-Bit-Prozessor von Intel oder AMD | `Marinara-Engine-<version>-linux-x64.deb` |
| Andere Linux-Systeme, 64-Bit-Prozessor von Intel oder AMD | `Marinara-Engine-<version>-linux-x64.AppImage` |

`Marinara-Engine-Installer-<version>.exe` ist eine andere Datei, nämlich der frühere [Windows-Installer](windows.md).

Hat das Release keine Datei für deinen Computer, installier Marinara mit der [Windows-Anleitung](windows.md), der [Anleitung für macOS und Linux](macos-linux.md) oder als [Container](containers.md). Für ARM-Prozessoren gibt es außer beim Mac keine Datei.

## App installieren

### Windows

1. Öffne die heruntergeladene `.exe`-Datei. Sie installiert die App für dein Windows-Konto. Sie stellt keine Fragen und braucht keine Administratorrechte.
2. Öffne **Marinara Engine** über das Startmenü oder die Desktop-Verknüpfung.

Die Desktop-Verknüpfung heißt genauso wie die des früheren [Windows-Installers](windows.md). Hast du die App installiert, öffnet die Verknüpfung **Marinara Engine** auf dem Desktop die App. Die frühere Installation startest du weiterhin mit `start.bat` in ihrem eigenen Ordner. Deinstallierst du die frühere Installation, verschwindet auch diese Desktop-Verknüpfung. Der Eintrag der App im Startmenü bleibt, und daraus kannst du eine neue Verknüpfung erstellen.

### macOS

1. Öffne die heruntergeladene `.dmg`-Datei. Ein Fenster zeigt die App und den Ordner „Programme“.
2. Zieh die App auf den Ordner „Programme“.
3. Öffne **Marinara Engine** im Ordner „Programme“.

### Linux mit der .deb-Datei

1. Öffne im Ordner mit der heruntergeladenen Datei ein Terminal, also ein Fenster, in das du Befehle eintippst.
2. Installier die Datei.

   ```bash
   sudo apt-get install ./Marinara-Engine-*-linux-x64.deb
   ```

3. Öffne **Marinara Engine** über das Anwendungsmenü oder führ `marinara-engine` aus.

### Linux mit dem AppImage

Ein AppImage ist eine einzelne Datei, in der die ganze App steckt. Installiert wird dabei nichts.

1. Verschieb die Datei in einen Ordner, in dem sie bleiben kann. Die App aktualisiert sich nur dann selbst, wenn sie in ihren Ordner schreiben darf, und die Datei behält dabei ihren Namen.
2. Öffne ein Terminal in diesem Ordner.
3. Mach die Datei ausführbar und starte sie dann.

   ```bash
   chmod +x Marinara-Engine-*-linux-x64.AppImage
   ./Marinara-Engine-*-linux-x64.AppImage
   ```

> **Warnung:** Nimm unter Ubuntu 24.04 die `.deb`-Datei. Das AppImage startet dort ohne die Sandbox, also ohne den Schutz, der die Seiten im Fenster der App vom Rest deines Computers trennt.

## App zum ersten Mal starten

Beim ersten Start stellt die App eine Frage: **Do you already use Marinara Engine on this computer?** (Verwendest du Marinara Engine schon auf diesem Computer?)

- **Start fresh** (neu anfangen) öffnet ein neues, leeres Marinara.
- **Bring my data** (meine Daten übernehmen) kopiert deine Charaktere, Chats, Verbindungen und Einstellungen aus einer Installation, die du schon hast. Die Schritte stehen unten.

Die App fragt nur, solange sie noch keine eigenen Daten hat. Willst du Daten später oder von einem anderen Computer übernehmen, nutz dort **Download Backup** (Backup herunterladen) und hier **Import Profile** (Profil importieren). Siehe [Marinara sichern und wiederherstellen](../data/backup-and-restore.md).

<a id="bring-your-data-from-an-earlier-install"></a>

### Daten aus einer früheren Installation übernehmen

Die App kopiert deine Daten. In der früheren Installation ändert, verschiebt oder löscht sie nie etwas.

Schließ das frühere Marinara, bevor du anfängst. Eine Kopie, die entsteht, während es speichert, könnte beschädigt sein.

1. Klick auf **Bring my data**.
2. Wähl den Ordner, in dem du Marinara installiert hast, also den mit `start.bat` oder `start.sh`. Du kannst auch seinen Datenordner wählen. Unter Windows öffnet sich die Ordnerauswahl gleich im Ordner des Windows-Installers, falls es einen gibt.
3. Prüf den Ordner und die Größe und klick dann auf **Copy** (Kopieren). Ein Fortschrittsfenster öffnet sich, und mit **Cancel** (Abbrechen) stoppst du das Kopieren.
4. Warte, bis die App mit **Your data is in the app** meldet, dass deine Daten da sind.
5. Sieh dir deine Chats und Charaktere an. Ist alles da, kannst du die frühere Installation löschen.

Gut zu wissen:

- Das Laufwerk mit den Daten der App braucht Platz für die Kopie und zusätzlich ein Zehntel ihrer Größe oder 512 MiB, je nachdem, was mehr ist.
- Gespeicherte API-Keys funktionieren weiter, wenn die frühere Installation ihren Verschlüsselungsschlüssel hat. Meldet die App, dass sie keinen Schlüssel gefunden hat, gib deine API-Keys neu ein.
- Die Einstellungen aus der `.env`-Datei der früheren Installation kommen mit, Marinara nutzt also denselben Port wie vorher. Deshalb kann immer nur eine der beiden Installationen laufen.
- Nennt die Meldung **Your data is in the app** Einstellungen, die noch Dateien in der früheren Installation verwenden, behalte diese Dateien.

Hat es nicht funktioniert, sagt dir die Meldung, was zu tun ist, etwa das frühere Marinara zu schließen oder Platz zu schaffen. Ein abgebrochenes oder fehlgeschlagenes Kopieren hinterlässt nichts, und die App stellt ihre Frage erneut.

## Fenster schließen oder App beenden

- **Unter Windows und macOS** läuft Marinara weiter, nachdem du das Fenster geschlossen hast. Beim ersten Mal weist dich die App darauf hin.
- **Unter Linux** beendet das Schließen des Fensters die App, weil manche Linux-Desktops kein Tray-Symbol anzeigen, also kein Symbol im Infobereich.

Ändern kannst du das mit **Keep running when the window is closed** (weiterlaufen, wenn das Fenster geschlossen wird) im Menü des Tray-Symbols. Um Marinara zu beenden, wähl im selben Menü **Quit Marinara Engine** (Marinara Engine beenden).

## Das Tray-Symbol nutzen

Solange die App läuft, findest du ihr Symbol unter Windows im Infobereich der Taskleiste, unter macOS in der Menüleiste und unter Linux im Infobereich des Desktops. Windows blendet es manchmal aus, dann findest du es unter dem Pfeil.

- **Windows:** Ein Klick auf das Symbol öffnet das Fenster, ein Rechtsklick das Menü.
- **macOS:** Ein Klick auf das Symbol öffnet das Menü. Das Dock-Symbol öffnet das Fenster.
- **Linux:** Ein Klick öffnet das Menü oder das Fenster, je nach Desktop.

| Menüeintrag | Was er bewirkt |
| --- | --- |
| **Open Marinara Engine** (Marinara Engine öffnen) | Zeigt das Fenster. |
| **Open in browser** (im Browser öffnen) | Öffnet Marinara in deinem Browser. |
| **Update to Marinara Engine** (auf Marinara Engine aktualisieren) und eine Versionsnummer | Installiert die neue Version. Erscheint nur, wenn es eine gibt. |
| **Check for updates now** (jetzt nach Updates suchen) | Sucht sofort nach einer neuen Version. |
| **Check for updates automatically** (automatisch nach Updates suchen) | Schaltet die automatische Suche ein oder aus. |
| **Keep running when the window is closed** | Lässt Marinara im Hintergrund weiterlaufen. Unter Windows und macOS standardmäßig an. |
| **Hardware acceleration** (Hardwarebeschleunigung) | Zeichnet das Fenster mit der Grafikkarte. Standardmäßig an. Eine Änderung braucht einen Neustart, den die App dir anbietet. |
| **Move data folder…** (Datenordner verschieben…) | Verschiebt deine Daten in einen anderen Ordner oder auf ein anderes Laufwerk. |
| **Quit Marinara Engine** | Beendet Marinara. |

Zeigt dein Linux-Desktop kein Symbol, starte die App noch einmal, um das Fenster zurückzuholen. Zum Beenden drückst du <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

Das Menü und die eigenen Meldungen der App erscheinen in der Sprache, die du unter **Settings → General → App Behavior → Language** (Einstellungen → Allgemein → App-Verhalten → Sprache) auswählst.

<a id="update-the-app"></a>

## App aktualisieren

Die App sucht beim Start nach einer neuen Version. Lässt du sie laufen, kannst du mit **Check for updates now** im Menü des Tray-Symbols sofort suchen. Die App lädt nichts herunter, bevor du zustimmst, und ein Update lässt deinen Datenordner unberührt.

1. Meldet die App, dass eine neue Version verfügbar ist, klick auf **Install and restart** (installieren und neu starten). Mit **Later** (später) bleibt die neue Version im Menü des Tray-Symbols stehen.
2. Warte, während die App sie herunterlädt. Marinara läuft dabei weiter. Danach hält es an und startet mit der neuen Version wieder. Eine Antwort, die es gerade schreibt, bricht dabei ab.

Um die automatische Suche abzuschalten, schalte im Menü des Tray-Symbols **Check for updates automatically** aus. Die App sucht dann nur noch, wenn du **Check for updates now** wählst.

Eine `.deb`-Installation kann sich nicht selbst ersetzen, und ein AppImage kann es auch nicht, wenn es nicht in seinen Ordner schreiben darf. Die App bietet dann **Open the download page** (Downloadseite öffnen) an. Lade die neue Version herunter, beende Marinara und installier sie über die vorhandene.

<a id="find-your-data-and-settings"></a>

## Deine Daten und Einstellungen finden

Deine Charaktere, Chats und Dateien liegen in einem Ordner, dem Datenordner.

| System | Datenordner, sofern du ihn nicht verschoben hast |
| --- | --- |
| Windows | `%APPDATA%\Marinara Engine\data` |
| macOS | `~/Library/Application Support/Marinara Engine/data` |
| Linux | `~/.config/Marinara Engine/data` |

Darin liegen noch zwei weitere Dinge:

- `.env`, die Textdatei mit den Server-Einstellungen. Siehe die [Referenz zur Server-Konfiguration](../CONFIGURATION.md).
- `logs/server.log`, das Log, auf das Fehlermeldungen verweisen.

Hast du den Ordner verschoben und vergessen, wohin, öffne `desktop-settings.json`. Diese Datei bleibt im Ordner `Marinara Engine` deines Systems, unter Windows zum Beispiel in `%APPDATA%\Marinara Engine`. Die Zeile `dataDir` nennt den Ort.

Was in den anderen Ordnern liegt, steht unter [Wo Marinara deine Daten speichert](../data/where-data-is-stored.md).

<a id="move-the-data-folder"></a>

### Datenordner verschieben

Du kannst deine Daten verschieben, zum Beispiel auf ein zweites Laufwerk.

1. Wähl im Menü des Tray-Symbols **Move data folder…**.
2. Wähl einen leeren Ordner. Du kannst auch ein Laufwerk wählen oder einen Ordner, in dem schon andere Dateien liegen. Dann bietet die App an, dort einen neuen Ordner namens `Marinara Engine Data` anzulegen. Klick dann auf **Make the folder** (Ordner anlegen).
3. Prüf beide Ordner und klick dann auf **Move** (Verschieben). Marinara hält an, und eine Antwort, die es gerade schreibt, bricht ab. Die App kopiert deine Daten, prüft die Kopie und startet mit dem neuen Ordner wieder.
4. Die App fragt **Do you want to remove the old folder?** (Möchtest du den alten Ordner entfernen?) Klick auf **No** (Nein), um ihn zu behalten. Du kannst ihn später selbst löschen.

> **Warnung:** **Yes** (Ja) löscht den alten Ordner und alles, was darin ist.

Schlägt das Verschieben fehl oder brichst du es ab, nutzt die App weiter den alten Ordner.

Liegen deine Chats, Charaktere und Einstellungen durch `FILE_STORAGE_DIR` in deiner `.env` in einem Ordner außerhalb des Datenordners, bleibt dieser Ordner, wo er ist. Die App weist dich vor dem Verschieben darauf hin.

Unter Windows übernimmt ein neuer Ordner auf einem zweiten Laufwerk die Berechtigungen des Ortes, an dem er liegt. Andere Konten auf dem Computer können ihn dann vielleicht lesen.

<a id="let-other-devices-connect"></a>

## Andere Geräte verbinden

Die Desktop-App antwortet nur dem eigenen Computer, solange die Zeile `HOST` in ihrer `.env`-Datei nichts anderes sagt. Die Launcher früherer Installationen öffnen Marinara auch ohne diese Zeile für dein Netzwerk. Deshalb brauchst du diese Schritte vielleicht selbst dann, wenn sich dein Handy vorher verbinden konnte. Hast du deine Daten übernommen und stand in ihrer `.env` eine Zeile `HOST`, nutzt die App diese Zeile.

1. Öffne die Datei `.env` im Datenordner mit einem Texteditor.
2. Füg diese Zeile hinzu oder ändere die vorhandene Zeile `HOST`. Speichere die Datei dann.

   ```env
   HOST=0.0.0.0
   ```

3. Klick in Marinara unter **Settings → Advanced → Server & Updates** (Einstellungen → Erweitert → Server und Updates) auf **Restart Server** (Server neu starten).
4. Richte eine Anmeldung ein. Siehe [Fernzugriff](../REMOTE_ACCESS.md#option-1-login-recommended).

Unter **Settings → Advanced → Access** (Einstellungen → Erweitert → Zugriff) siehst du dann die Adresse für dein Handy und einen QR-Code dazu.

## Was anders ist als beim Start aus dem Quellcode

- **Professor Mari** kann keine Programmdateien lesen oder ändern, keine Shell-Befehle ausführen und keine Bibliotheken installieren. In der App gibt es keine Programmdateien, die sie ändern könnte. Charaktere, Personas, Lorebooks und Presets erstellt und bearbeitet sie weiterhin.
- **Claude (Subscription)** hat eine Schaltfläche **Sign in** (anmelden), solange Claude Code, das Programm dahinter, nicht angemeldet ist. Die Schaltfläche erscheint nur im eigenen Fenster der App, nicht in einem Browser.
- **Claude Code** gehört nicht zur App. Marinara verwendet das Claude Code auf deinem Computer, wenn es neu genug ist. Sonst lädt es eine eigene Kopie herunter, sobald du das Konto zum ersten Mal testest oder nutzt. Siehe [Wann Marinara Claude Code herunterlädt](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **Auf einem Mac mit Intel-Prozessor** laufen die kleinen lokalen Modelle für Memory Recall, Speech-to-Text, Stimmen und die Stimmungserkennung der Avatare nicht. Für die ersten drei kannst du stattdessen ein Konto bei einem Dienst nutzen.
- **Speech-to-text**, die Mikrofon-Schaltfläche in den Chat-Eingabefeldern, funktioniert im Fenster der App nicht. Wähl im Menü des Tray-Symbols **Open in browser** und diktier dort, in einem Browser, der das unterstützt, etwa Chrome oder Safari. Auf einem Mac kann die App das Mikrofon überhaupt nicht nutzen.
- **Die Rechtschreibprüfung** richtet sich unter Windows und Linux nach der Sprache deines Systems und funktioniert ohne Internetverbindung für Englisch, Französisch, Deutsch, Hindi, Koreanisch, Polnisch, Portugiesisch, Russisch und Spanisch. Für jede andere Sprache gibt es unter Linux keine Rechtschreibprüfung, und Windows verwendet seine eigene, wenn diese Sprache dort installiert ist. macOS verwendet seine eigene Rechtschreibprüfung.
- **Klick mit der rechten Maustaste** auf ein unterstrichenes Wort und wähl einen Vorschlag oder **Add to dictionary** (zum Wörterbuch hinzufügen). Unter macOS und Windows trägt **Add to dictionary** das Wort zusätzlich in das Wörterbuch des Systems ein, das auch andere Programme nutzen. In jedem Textfeld bietet ein Rechtsklick **Cut** (Ausschneiden), **Copy** und **Paste** (Einfügen).
- **Updates** kommen von der App selbst. In den **Settings** gibt es weder **Release Channel** (Release-Kanal) noch **Apply Update** (Update einspielen).

## App deinstallieren

- **Windows:** Deinstallier **Marinara Engine** unter **Installed apps** (Installierte Apps).
- **macOS:** Beende die App und lösch sie dann aus dem Ordner „Programme“.
- **Linux, `.deb`-Datei:** Führ `sudo apt-get remove marinara-engine-desktop` aus.
- **Linux, AppImage:** Beende die App und lösch dann die Datei.

Deine Daten bleiben auf dem Computer, eine spätere Installation findet sie also wieder. Willst du sie auch löschen, lösch den Ordner `Marinara Engine`, in dem der Datenordner liegt (siehe [Deine Daten und Einstellungen finden](#find-your-data-and-settings)). Hast du den Datenordner verschoben, lösch auch diesen. Such vorher nach `FILE_STORAGE_DIR` in der `.env`-Datei im Datenordner und in den Umgebungsvariablen deines Computers, falls du es dort einmal gesetzt hast. Der Wert in den Umgebungsvariablen [hat Vorrang](../CONFIGURATION.md#edit-the-env-file). Nennt der gültige Wert einen Ordner an einem anderen Ort, liegen deine Charaktere und Chats in diesem Ordner. Lösch ihn dann ebenfalls.

> **Warnung:** Löschst du diese Ordner, löschst du deine Charaktere und Chats. [Lade zuerst ein Backup herunter](../data/backup-and-restore.md#download-backup).

Auf einem Mac bleibt auch der Ordner `~/Library/Caches/marinara-engine-desktop-updater` zurück. Darin liegt das zuletzt heruntergeladene Update, und du kannst ihn löschen.

## Wenn etwas schiefgeht

Siehe [Probleme mit der Desktop-App](../TROUBLESHOOTING.md#desktop-app-problems).

## Verwandte Anleitungen

- [Marinara Engine installieren](../INSTALLATION.md)
- [Marinara Engine aktualisieren](../UPGRADING.md)
- [Fernzugriff: Anmeldung und IP-Allowlist](../REMOTE_ACCESS.md)
- [Wo Marinara deine Daten speichert](../data/where-data-is-stored.md)
