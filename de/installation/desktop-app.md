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
- Die Einstellungen aus der `.env`-Datei der früheren Installation werden ebenfalls kopiert, Marinara nutzt also denselben Port wie vorher. Deshalb kann immer nur eine der beiden Installationen laufen.
- Nennt die Meldung **Your data is in the app** Einstellungen, die noch Dateien in der früheren Installation verwenden, behalte diese Dateien.

Hat es nicht funktioniert, sagt dir die Meldung, was zu tun ist, etwa das frühere Marinara zu schließen oder Platz zu schaffen. Ein abgebrochenes oder fehlgeschlagenes Kopieren hinterlässt nichts, und die App stellt ihre Frage erneut.

## Fenster schließen oder App beenden

- **Unter Windows und macOS** läuft Marinara weiter, nachdem du das Fenster geschlossen hast. Beim ersten Mal weist dich die App darauf hin.
- **Unter Linux** beendet das Schließen des Fensters die App, weil manche Linux-Desktops kein Tray-Symbol anzeigen, also kein Symbol im Infobereich.

Ändern kannst du das mit **Keep running when the window is closed** (weiterlaufen, wenn das Fenster geschlossen wird) im Menü des Tray-Symbols. Um Marinara zu beenden, wähl im selben Menü **Quit Marinara Engine** (Marinara Engine beenden).

<a id="use-the-tray-icon"></a>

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

Wenn du auf diesem Computer ein Modell ausführst, schalte **Hardwarebeschleunigung** aus, damit das Modell den Speicher der Grafikkarte nutzen kann. Dein Prozessor zeichnet dann das Fenster, deshalb schaltet die App auch [**Umgebungsanimationen & -effekte reduzieren**](../appearance/appearance-settings.md#other-app-style-controls) ein. Andere Geräte, die dieses Marinara öffnen, teilen diese Einstellung.

Um die Effekte zu behalten, schalte **Reduce motion and effects** in **Settings → Appearance → App Style** (Einstellungen → Erscheinungsbild → App-Stil) aus. Die App schaltet die Einstellung erst wieder ein, wenn du **Hardware acceleration** das nächste Mal ausschaltest. Wenn du **Hardware acceleration** wieder einschaltest, kommen auch die Effekte zurück, außer du hast die Einstellung selbst geändert.

Zeigt dein Linux-Desktop kein Symbol, starte die App noch einmal, um das Fenster zurückzuholen. Zum Beenden drückst du <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

Um der App ein anderes Symbol zu geben, nutz [**App icon**](../appearance/appearance-settings.md#app-icon) (App-Symbol) unter **Settings → Appearance → App Style**. Das Symbol in der Menüleiste von macOS bleibt gleich.

Das Menü und die eigenen Meldungen der App erscheinen in der Sprache, die du unter **Settings → General → App Behavior → Language** (Einstellungen → Allgemein → App-Verhalten → Sprache) auswählst.

<a id="update-the-app"></a>

## App aktualisieren

Die App sucht beim Start nach einer neuen Version. Lässt du sie laufen, kannst du mit **Check for updates now** im Menü des Tray-Symbols sofort suchen. Die App lädt nichts herunter, bevor du zustimmst, und ein Update lässt deinen Datenordner unberührt.

1. Meldet die App, dass eine neue Version verfügbar ist, klick auf **Install and restart** (installieren und neu starten). Mit **Later** (später) bleibt die neue Version im Menü des Tray-Symbols stehen.
2. Warte, während die App sie herunterlädt. Marinara läuft dabei weiter. Danach hält es an und startet mit der neuen Version wieder. Eine Antwort, die es gerade schreibt, bricht dabei ab.

Um die automatische Suche abzuschalten, schalte im Menü des Tray-Symbols **Check for updates automatically** aus. Die App sucht dann nur noch, wenn du **Check for updates now** wählst.

Eine `.deb`-Installation kann sich nicht selbst ersetzen, und ein AppImage kann es auch nicht, wenn es nicht in seinen Ordner schreiben darf. Die App bietet dann **Open the download page** (Downloadseite öffnen) an. Lade die neue Version herunter, beende Marinara und installier sie über die vorhandene.

<a id="switch-to-a-pre-release-channel"></a>

## Zu einem Vorabversions-Kanal wechseln

Die App kommt mit **Latest Stable**, dem neuesten Release. Du kannst sie auf einen Vorabversions-Branch wie **Staging/UAT** umstellen, um neue Funktionen auszuprobieren, bevor sie erscheinen. Vorabversionen können unfertig sein.

1. Öffne **Settings → Advanced → Server & Updates** (Einstellungen → Erweitert → Server und Updates) und such **Release Channel** (Release-Kanal).
2. Wähle einen Kanal. Die Zeile darunter sagt, was das für ein Kanal ist.
3. Klick auf **Switch channel** (Kanal wechseln) und dann in der Frage der App auf **Accept** (annehmen).
4. Klick auf **Restart now** (jetzt neu starten) oder auf **Later** (später), um beim nächsten Start der App zu wechseln.

Der erste Start auf einem neuen Kanal dauert zehn Minuten oder länger. Die App lädt den Branch von GitHub herunter, prüft jede Datei und installiert und baut ihn dann in einem Fenster, das den Fortschritt zeigt. Danach startet Marinara auf diesem Kanal, und im Menü des Tray-Symbols steht **Channel:** (Kanal) mit seinem Namen.

Speichert ein Kanal deine Daten in einem neueren Speicherformat, als deine Daten haben, kopiert die App deine Daten zuerst in den Ordner `storage-backups` in deinem Datenordner und sagt dir, wo die Kopie liegt. Ältere Versionen können Daten in einem neueren Format nicht öffnen, also behalte die Kopie, bis du sicher bist, dass du bleiben willst.

<a id="update-a-pre-release-channel"></a>

### Einen Vorabversions-Kanal aktualisieren

Bei jedem Start prüft die App, ob der Branch des Kanals eine neuere Version hat, und fragt, bevor sie aktualisiert. Den Kanal prüft sie erst, wenn die App selbst auf dem neuesten Stand ist. Klick auf **Update** (aktualisieren), um die neue Version zu bauen, während Marinara weiterläuft. Sobald sie gebaut ist, startet Marinara neu. Mit **Later** fragt die App bei der nächsten neueren Version wieder, oder wenn du im Menü des Tray-Symbols **Check for updates now** wählst.

<a id="go-back-to-latest-stable"></a>

### Zurück zu Latest Stable

Wähle unter **Release Channel** den Kanal **Latest Stable**, klick auf **Switch channel** und starte die App dann neu. Beim nächsten Start löscht die App die Dateien des Kanals.

Hat der Kanal deine Daten schon in einem neueren Speicherformat gespeichert, verweigert die App den Wechsel zurück, weil Latest Stable diese Daten nicht öffnen kann. Bleib auf dem Kanal, bis Latest Stable aufgeholt hat, oder stelle die Kopie aus `storage-backups` wieder her.

Schlägt der Build eines Kanals fehl oder startet er nicht, führt Marinara bei diesem Start Latest Stable aus, sagt dir warum und versucht es beim nächsten Start noch einmal. Der Kanal und der [Quellcode-Modus](#let-professor-mari-change-marinaras-own-code) können nicht gleichzeitig an sein: Ein Wechsel zu einem Kanal schaltet den Quellcode-Modus aus.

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
3. Prüf beide Ordner und klick dann auf **Verschieben**. Marinara hält an, und eine Antwort, die es gerade schreibt, bricht ab. Die App kopiert deine Daten, prüft die Kopie und startet mit dem neuen Ordner wieder.
4. Die App fragt **Do you want to remove the old folder?** (Möchtest du den alten Ordner entfernen?) Klick auf **Keep old folder** (Alten Ordner behalten), um ihn zu behalten. Du kannst ihn später selbst löschen.

> **Warnung:** **Remove old folder** (Alten Ordner entfernen) löscht diesen Ordner und alles, was darin ist.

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

Unter **Settings → Advanced → Access** (Einstellungen → Erweitert → Zugriff) siehst du dann die Adresse für dein Handy und einen QR-Code dazu. Die weiteren Schritte findest du unter [Zugriff von einem Handy oder Tablet](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

<a id="let-professor-mari-change-marinaras-own-code"></a>

## Professor Mari den Code von Marinara ändern lassen

Der Quellcode-Modus ist für alle, die [Professor Mari](../home/professor-mari.md) ändern lassen wollen, wie Marinara selbst funktioniert. Die App führt Marinara dann aus einer Kopie des Quellcodes aus, also der Dateien, aus denen das Programm gebaut wird, und Professor Mari kann diese Kopie bearbeiten. Für etwas anderes brauchst du ihn nicht. Er ist aus, bis du ihn einschaltest.

Prüf vorher, ob auf dem Laufwerk, auf dem `desktop-settings.json` liegt, 4 GB frei sind (siehe [Deine Daten und Einstellungen finden](#find-your-data-and-settings)). Etwa 2,5 GB davon bleiben belegt.

<a id="turn-on-source-mode"></a>

### Quellcode-Modus einschalten

1. Öffne im eigenen Fenster der App **Settings → Advanced → Source mode** (Einstellungen → Erweitert → Quellcode-Modus). In einem Browser erscheint der Abschnitt nicht.
2. Schalte **Run Marinara Engine from its source** (Marinara Engine aus dem Quellcode ausführen) ein. Die App fragt **Turn on source mode?** (Quellcode-Modus einschalten?) und sagt, was sie herunterlädt.
3. Klick auf **Accept** (annehmen). Vorher lädt die App nichts herunter, und **Decline** (ablehnen) ändert nichts.
4. Warte. Die App lädt den Quellcode von GitHub und die Bibliotheken dafür aus der npm-Registry, einem öffentlichen Verzeichnis für Programmbibliotheken, zusammen etwa 650 MB. Dann baut sie die Kopie. Das kann zehn Minuten oder länger dauern. Marinara läuft währenddessen weiter, und **Cancel** im Fortschrittsfenster bricht den Vorgang ab.
5. Danach startet Marinara neu, und eine Antwort, die es gerade schreibt, wird dabei abgebrochen. Im Abschnitt steht dann **On. Marinara Engine runs from the copy of its source.** (An. Marinara Engine läuft aus der Kopie des Quellcodes.)

Deine Charaktere, Chats und Einstellungen bleiben, wie sie sind. Beide Versionen verwenden denselben Datenordner.

Hat es nicht geklappt, nennt die App den Grund, und Marinara läuft mit der eingebauten Version weiter. Schalte den Modus wieder ein, um dort weiterzumachen, wo der Vorgang abgebrochen wurde.

### Den Modus über Professor Mari einschalten

Bitte Professor Mari um eine Änderung am Code von Marinara selbst, zum Beispiel um eine andere Farbe für eine Schaltfläche. Die App zeigt dieselbe Frage auf dem Computer, auf dem sie läuft, und darüber die Begründung von Professor Mari. Klick auf **Accept** oder **Decline**.

Nach dem Neustart macht sie nicht von selbst weiter. Schreib ihr noch einmal, wenn Marinara wieder da ist. Nach **Decline** zeigen ihre Anfragen zehn Minuten lang keine neue Frage. Der Schalter in **Einstellungen** funktioniert sofort.

### Die Kopie nach einer Änderung bauen

Eine Änderung in der Kopie wirkt erst, wenn die App die Kopie neu gebaut hat. Hat Professor Mari etwas geändert, startet sie das Bauen selbst. Nach einer eigenen Änderung klickst du unter **Settings → Advanced → Source mode** auf **Build again** (neu bauen).

**Settings → Advanced → Source mode** zeigt, wo die Kopie ist. Sie liegt im Ordner `source`, neben `desktop-settings.json` (siehe [Deine Daten und Einstellungen finden](#find-your-data-and-settings)). Sie gehört nicht zu deinem Datenordner, also ist sie in keinem Backup enthalten.

<a id="if-a-build-fails"></a>

### Wenn das Bauen fehlschlägt

Die App sagt, was fehlgeschlagen ist, und führt ihre eingebaute Version aus. Der Quellcode-Modus bleibt an, und in der Kopie wird nichts gelöscht. Dasselbe passiert, wenn eine geänderte Kopie gleich nach dem Start wieder stoppt.

- Bitte Professor Mari, die Änderung zu reparieren. Sie kann lesen, was fehlgeschlagen ist, und erreicht die Kopie weiterhin.
- Oder mach die Änderung in der Kopie rückgängig und klick dann auf **Build again**.

Die App lehnt eine Änderung ab, die deine Daten so speichern würde, dass die eingebaute Version sie nicht lesen kann. Marinara läuft dann weiter wie vorher.

### Wenn die App ein Update erhält

Die App erhält ihre Updates wie gewohnt, und die Änderungen in deiner Kopie werden auf die neue Version angewendet. Ist der Quellcode-Modus an, passiert nach dem Update Folgendes:

1. Marinara startet mit der eingebauten Version, damit du sofort weitermachen kannst.
2. Die App lädt den Quellcode der neuen Version herunter und übernimmt deine Änderungen darin. Ein Fortschrittsfenster zeigt, wie weit sie ist. **Abbrechen** stoppt den Vorgang vorerst.
3. Wenn die neue Kopie gebaut ist, startet Marinara neu. Eine Antwort, die es gerade schreibt, wird dabei abgebrochen. Danach läuft Marinara aus der neuen Kopie, und die App löscht die alte.

Dabei werden etwa 150 MB und die Bibliotheken heruntergeladen, die in dieser Version neu sind. Dafür müssen 2 GB frei sein. Bist du offline oder klickst auf **Abbrechen**, behält die App deine alte Kopie und versucht es beim nächsten Start erneut.

Ist der Quellcode-Modus aus, lädt die App nach einem Update nichts herunter. Deine Änderungen werden angewendet, wenn du den Quellcode-Modus wieder einschaltest.

### Wenn eine Änderung mit der neuen Version in Konflikt steht

Eine neue Version kann in denselben Zeilen, die du oder Professor Mari geändert habt, anderen Text enthalten. Die App nennt dann bis zu zehn dieser Dateien und übernimmt keine deiner Änderungen. `logs/server.log` im Datenordner nennt sie alle. Marinara führt die eingebaute Version aus, der Quellcode-Modus ist aus, und deine alte Kopie bleibt unverändert.

1. Klick in dieser Meldung auf **Accept**, um ohne die Änderungen an diesen Dateien weiterzumachen. Alle anderen Änderungen werden übernommen. Wenn du das später machen willst, schalte den Quellcode-Modus wieder ein. Die App nennt dieselben Dateien, bevor du zustimmst.
2. Wenn Marinara aus der neuen Kopie läuft, bitte Professor Mari, die fehlenden Änderungen noch einmal vorzunehmen. Sie findet sie im Ordner `left-out-changes` der neuen Kopie, neben den Dateien in ihrem Zustand vor der Änderung. **Settings → Advanced → Source mode** zeigt, wo dieser Ordner ist.
3. Lösch den Ordner `left-out-changes`, wenn du ihn nicht mehr brauchst.

Die App behält außerdem die alte Kopie mit all ihren Änderungen im Ordner `source` neben `desktop-settings.json`. Der Ordner trägt die alte Versionsnummer im Namen. Du kannst ihn zusammen mit dem gleichnamigen Ordner löschen, dessen Name auf `.tools` endet.

Eine Änderung kann sich auch ohne Konflikt übernehmen lassen, aber mit der neuen Version nicht funktionieren, sodass sich die neue Kopie zunächst nicht bauen oder starten lässt. Dann behält die App die alte Kopie ebenfalls. Siehe [Wenn das Bauen fehlschlägt](#if-a-build-fails).

### Quellcode-Modus ausschalten

1. Schalte **Run Marinara Engine from its source** unter **Settings → Advanced → Source mode** aus.
2. Klick auf **Accept**. Marinara startet neu und führt die eingebaute Version aus.

Die Kopie bleibt mit ihren Änderungen auf dem Laufwerk, und die App verwendet sie wieder, wenn du den Quellcode-Modus einschaltest. Willst du den Platz freigeben, schalte den Quellcode-Modus aus und lösch dann den Ordner `source`.

## Was anders ist als beim Start aus dem Quellcode

- **Professor Mari** kann keine Programmdateien lesen oder ändern, keine Shell-Befehle ausführen und keine Bibliotheken installieren. Bis du den [Quellcode-Modus](#let-professor-mari-change-marinaras-own-code) einschaltest, hat die App keine Programmdateien, die sie ändern könnte. Charaktere, Personas, Lorebooks und Presets erstellt und bearbeitet sie weiterhin.
- **Claude (Subscription)** hat eine Schaltfläche **Sign in** (anmelden), solange Claude Code, das Programm dahinter, nicht angemeldet ist. Die Schaltfläche erscheint nur im eigenen Fenster der App, nicht in einem Browser.
- **Claude Code** gehört nicht zur App. Marinara verwendet das Claude Code auf deinem Computer, wenn es neu genug ist. Sonst lädt es eine eigene Kopie herunter, sobald du das Konto zum ersten Mal testest oder nutzt. Siehe [Wann Marinara Claude Code herunterlädt](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **Auf einem Mac mit Intel-Prozessor** laufen die kleinen lokalen Modelle für Memory Recall, Speech-to-Text, Stimmen und die Stimmungserkennung der Avatare nicht. Für die ersten drei kannst du stattdessen ein Konto bei einem Dienst nutzen.
- **Speech-to-text**, die Mikrofon-Schaltfläche in den Chat-Eingabefeldern, funktioniert im Fenster der App nicht. Wähl im Menü des Tray-Symbols **Open in browser** und diktier dort, in einem Browser, der das unterstützt, etwa Chrome oder Safari. Auf einem Mac kann die App das Mikrofon überhaupt nicht nutzen.
- **Die Rechtschreibprüfung** richtet sich unter Windows und Linux nach der Sprache deines Systems und funktioniert ohne Internetverbindung für Englisch, Französisch, Deutsch, Hindi, Koreanisch, Polnisch, Portugiesisch, Russisch und Spanisch. Für jede andere Sprache gibt es unter Linux keine Rechtschreibprüfung, und Windows verwendet seine eigene, wenn diese Sprache dort installiert ist. macOS verwendet seine eigene Rechtschreibprüfung.
- **Klick mit der rechten Maustaste** auf ein unterstrichenes Wort und wähl einen Vorschlag oder **Add to dictionary** (zum Wörterbuch hinzufügen). Unter macOS und Windows trägt **Add to dictionary** das Wort zusätzlich in das Wörterbuch des Systems ein, das auch andere Programme nutzen. In jedem Textfeld bietet ein Rechtsklick **Cut** (Ausschneiden), **Copy** und **Paste** (Einfügen).
- **Updates** kommen von der App selbst. In den **Settings** gibt es **Release Channel** (Release-Kanal), aber kein **Apply Update** (Update einspielen). Siehe [Zu einem Vorabversions-Kanal wechseln](#switch-to-a-pre-release-channel).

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
