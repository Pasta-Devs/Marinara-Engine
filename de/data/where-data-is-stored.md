# Wo Marinara deine Daten speichert

Finde den Ordner, in dem Marinara Engine deine Daten speichert, und erfahre, was du beim Umzug oder Kopieren mitnehmen musst.

Marinara läuft auf deinem eigenen Rechner und speichert dort deine Charaktere, Chats und Einstellungen. Wenn du eine Antwort erzeugst, sendet Marinara den Chat-Inhalt trotzdem an den verbundenen KI-Dienst.

<a id="find-the-data-folder"></a>

## Den Datenordner finden

Alles, was du erstellst, liegt in einem Ordner auf dem Rechner, auf dem der Server läuft. Das ist der Datenordner. Die Einstellung dafür heißt `DATA_DIR`: eine Umgebungsvariable, die du vor dem Start des Servers setzt. Sie steht nicht unter **Settings**.

- In der Desktop-App ist es unter Windows `%APPDATA%\Marinara Engine\data`, unter macOS `~/Library/Application Support/Marinara Engine/data` und unter Linux `~/.config/Marinara Engine/data`, sofern du ihn nicht verschoben hast.
- In der Android-App liegt er im privaten Speicher der App, den du nicht öffnen kannst. Siehe [Daten von Android kopieren](#copy-your-data-from-android).
- In der App für iPhone und iPad liegt er im eigenen Speicher der App. Die App „Dateien“ zeigt ihn nicht. Das Backup, das das Gerät selbst macht, in iCloud oder auf einem Computer, enthält ihn. Siehe [Eine Kopie deiner Daten aufbewahren](../installation/iphone-app.md#keep-a-copy-of-your-data).
- In anderen Installationen heißt der Ordner standardmäßig `data` und liegt neben den Server-Dateien. Ist `DATA_DIR` gesetzt, ist es der Ordner, den `DATA_DIR` nennt.
- Im offiziellen Docker-Container lautet der Pfad `/app/data`.
- Den genauen Pfad findest du im Fenster, in dem du Marinara gestartet hast (Terminal oder Konsole). Beim Start erscheint eine Zeile, die mit `[storage] DATA_DIR=` beginnt; danach folgt der Pfad. Findest du das Fenster nicht mehr, suche im Marinara-Ordner nach einem Ordner namens `data`.

Wie du den Ordner in der Desktop-App verlegst, steht unter [Datenordner verschieben](../installation/desktop-app.md#move-the-data-folder). In anderen Installationen setzt du `DATA_DIR` und startest Marinara neu. Siehe die [Referenz zur Server-Konfiguration](../CONFIGURATION.md).

Die Desktop-App hat in ihrem Datenordner außerdem zwei Dinge, die bei anderen Installationen woanders liegen: die `.env`-Datei mit den Server-Einstellungen und das Log im Ordner `logs`.

## Was im Datenordner liegt

Deine Textdaten liegen im Ordner `storage`: Charaktere, Chats, Nachrichten, Lorebooks, Presets und Verbindungen. Marinara speichert sie in vielen kleinen Dateien. Nach einem Upgrade von einer älteren Ordnerstruktur können unter `storage/tables/` noch alte Kopien mit der Endung `.pre-shard` liegen. Marinara löscht sie nie. Sobald alles funktioniert, kannst du sie selbst löschen, um Platz freizugeben.

Bilder, Audio und andere Dateien liegen in eigenen Ordnern neben `storage`:

| Ordner | Inhalt |
| --- | --- |
| `avatars` | Avatare von Charakteren und Personas |
| `sprites` | Sprite-Grafiken der Charaktere |
| `avatar-models` | Dateien für die Agenten **2D Avatars** und **3D Avatars**, etwa PNGTuber-Bilder und 3D-Modelle |
| `backgrounds` | Hochgeladene Chat-Hintergründe |
| `gallery` | Galeriebilder |
| `fonts` | Eigene Schriftarten |
| `knowledge-sources` | Dateien für Wissens-Agenten |
| `game-assets` | Assets für Game mode |
| `game-scene-videos` | Szenenvideos für Game mode |
| `package-data` | Dateien installierter Agenten, ein Ordner pro Agent, etwa Clips und Sounds für Anrufe und das Langzeitgedächtnis |
| `custom-emojis` | Eigene Emoji-Bilder |
| `custom-stickers` | Eigene Sticker-Bilder |
| `notification-sounds` | Dein eigener Benachrichtigungston |
| `conversation-call-character-videos`, `long-term-memory` | Anruf-Clips und Langzeitgedächtnis aus älteren Versionen dieser Agenten |
| `lorebooks/images`, `prompts/images`, `agents/images`, `connections/images` | Bilder für Lorebooks, Presets, Agenten und Konten |

Der Datenordner enthält außerdem `backups/` (deine [automatischen Backups](backup-and-restore.md#automatic-backups)), die Schlüsseldatei und `capability-packages/` mit den Agenten, die du über **Agent organizer** installiert hast (siehe [Agenten-Repositories und externe Erweiterungen](../agents/agent-repositories.md#how-installed-agent-packages-are-kept)). Die Anmeldung und die angemeldeten Browser sind in `.remote-login.json` und `.remote-sessions.json` gespeichert, der Fingerabdruck des Admin-Geheimnisses in `.admin-secret.json`. **Backup herunterladen** enthält alle Ordner in der Tabelle, den Ordner `storage` und die Schlüsseldatei. Für Entwickler gibt es die Anleitung [File-Native Storage](../development/file-storage.md).

<a id="keep-the-encryption-key-file"></a>

## Die Schlüsseldatei aufbewahren

Marinara verschlüsselt deine gespeicherten API-Keys. Der Schlüssel dafür liegt in der Datei `.encryption-key` im Datenordner.

Kopierst du deine Daten ohne diese Datei auf einen neuen Rechner, kann Marinara die gespeicherten API-Keys nicht lesen. Du musst sie erneut eingeben. Kopiere die Datei daher zusammen mit dem übrigen Datenordner.

Manche Installationen beziehen den Schlüssel stattdessen aus der Umgebungsvariable `ENCRYPTION_KEY`. Dann gibt es keine Datei zum Kopieren. Bewahre den Wert separat sicher auf. Siehe die [Referenz zur Server-Konfiguration](../CONFIGURATION.md).

In der App für iPhone und iPad liegt der Schlüssel im Schlüsselbund des Geräts, also dort, wo iOS Passwörter aufbewahrt. Eine Schlüsseldatei gibt es nicht. Ziehst du mit deinen Daten auf ein anderes iPhone um und der Schlüssel kommt nicht mit, nennt ein Banner die Konten, die ihren API-Key wieder brauchen. Gib jeden Key unter **Connections** (Verbindungen) ein.

<a id="copy-your-data-from-android"></a>

## Daten von Android kopieren

Unter Android liegt der Datenordner im App-Speicher. Ohne Root-Zugriff kannst du ihn nicht öffnen und daher nicht kopieren. Das gilt für die Android-App und für Termux. Nutze **Settings → Data → Backup & restore → Download backup** (Einstellungen → Daten → Backup und Wiederherstellung → Backup herunterladen). Die `.zip` enthält die Datei `.encryption-key`, sofern vorhanden. Siehe [Marinara sichern und wiederherstellen](backup-and-restore.md).

Automatische Backups liegen im selben App-Speicher. Wenn du die App deinstallierst oder zurücksetzt, können sie zusammen mit den aktiven Daten verloren gehen. Bewahre deshalb eine Kopie an einem anderen Ort auf.

Wie du deine Daten aus Termux in die Android-App holst, steht unter [Daten aus Termux übernehmen](../installation/android-app.md#move-your-data-over-from-termux).

## Verwandte Anleitungen

- [Marinara sichern und wiederherstellen](backup-and-restore.md)
- [Daten löschen oder zurücksetzen](clearing-data.md)
- [Referenz zur Server-Konfiguration](../CONFIGURATION.md)
- [File-Native Storage](../development/file-storage.md)
