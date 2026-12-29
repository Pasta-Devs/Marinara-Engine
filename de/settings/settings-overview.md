# Überblick über die Einstellungen

Finde heraus, welcher Teil von **Settings** (Einstellungen) welche Steuerung enthält, richte den Tab **General** ein und erfahre, wie sich deine Einstellungen zwischen Geräten abgleichen.

## Das Settings-Panel und seine sechs Tabs

Öffne **Settings** über das Zahnrad in der oberen Leiste. Im Feld **Search all settings** (Alle Einstellungen durchsuchen) findest du Einstellungen nach Namen. Tipp ein Wort wie `delete`, `streaming` oder `quotes` ein und wähl einen Treffer, um das Thema zu öffnen. Die Suche findet Namen in deiner Oberflächensprache und auf Englisch.

Das Panel hat sechs Tabs. Wähl in einem Tab ein Thema oder öffne **All settings** (Alle Einstellungen), um alle Abschnitte zu sehen.

### Ich möchte …

| Ich möchte … | Gehe zu |
| --- | --- |
| Die Sprache ändern | **Settings → General → App Behavior → Language** |
| Den Text vergrößern | **Settings → Appearance → Text & Scale** |
| Theme oder Farben ändern | **Settings → Appearance → App Style** |
| Einen Benachrichtigungston festlegen | **Settings → General → Notifications** |
| Schnelle Antworten hinzufügen | **Settings → General → Input & Editing** |
| Ein Backup erstellen | **Settings → Data → Backup & Restore** |
| Meine Daten löschen | **Settings → Advanced → Danger Zone** |
| Marinara aktualisieren | **Settings → Advanced → Server & Updates** |

### Was jeder Tab enthält

- **General** enthält **App Behavior**, **Search and Professor Mari**, **Notifications**, **Responses** und **Input & Editing**.
- Unter **Appearance** findest du neun Themen zum Stil der App, zu Themes, Text, den einzelnen Chat-Modi und Hintergründen. Siehe [Darstellungseinstellungen](../appearance/appearance-settings.md).
- **Images & Video** (Bilder und Videos) enthält **Overall Generations**, **Style Profiles**, **Canvases**, **Video Generation** und **Prompt Overrides**. Diese Einstellungen kannst du auch ohne Illustrator nutzen.
- **Addons** enthält **Revision history** (Versionsverlauf) und **Personal Extensions**. Nach der Freischaltung findest du dort auch **External Extensions**. Siehe [Personal Extensions](../extending/personal-extensions.md).
- Unter **Data** (Daten) findest du **Backup & Restore**, **Game Assets**, **SillyTavern Import** und **Storage Optimization**. Siehe [Marinara sichern und wiederherstellen](../data/backup-and-restore.md).
- Unter **Advanced** findest du Zugriff, Mehrspielermodus, Funktionsschalter, Updates, Diagnose, Zeitlimits, Parameter, Nachrichtenwerkzeuge und das Löschen von Daten. Siehe [Der Tab Advanced](#the-advanced-tab).

### Ein Panel neben deiner Arbeit schweben lassen (Computer)

<a id="float-an-editor-over-the-chat-computer"></a>

Klick am Computer in der Kopfzeile der Einstellungen auf **Float Settings** (die Bild-in-Bild-Schaltfläche), um die Einstellungen in einem eigenen Fenster zu öffnen, das du verschieben, in der Größe ändern oder am Bildschirmrand andocken kannst. Die anderen Panels und die Editoren lassen sich genauso als Fenster öffnen: siehe [Ein Panel neben deiner Arbeit schweben lassen](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer) und [Einen Editor über dem Chat schweben lassen](../chats/windows-and-layouts.md#float-an-editor-over-the-chat-computer).

## Der Tab General

Jeder Abschnitt des Tabs **General** liegt unter **Settings → General**.

| Abschnitt | Was er steuert |
| --- | --- |
| **App Behavior** | Sprache, die Schaltfläche **Help** im Chat, Errungenschaften und der **Music Player**. Siehe [App Behavior](#app-behavior). |
| **Notifications** | Benachrichtigungstöne, Benachrichtigungen im Browser und unter Android sowie Push-Benachrichtigungen über ntfy. Siehe [Notifications](#notifications). |
| **Responses** | Streaming, Kürzen und **Messages per page**. Siehe [Nachrichten senden und streamen](../chats/sending-and-streaming.md). |
| **Input & Editing** | **Send on Enter**, **Quick replies**, Tastenkürzel für Swipes und Bearbeiten. Siehe [Input & Editing](#input-and-editing). |
| **Search and Professor Mari** | Einstellungen für Suche, schnelle Antworten und Mari. Du erreichst sie auch direkt über Search und Mari. |

### App Behavior

| Einstellung | Was sie bewirkt |
| --- | --- |
| **Language** | Legt die Sprache der Oberfläche fest. Sie ändert keine Prompts ans Modell und keinen Chat-Inhalt. Noch nicht übersetzter Text erscheint auf Englisch. Arabisch nutzt ein Layout von rechts nach links. Eine neue Installation fragt zuerst nach der Sprache. Standard: Englisch. |
| **Documentation Language** | Legt die Sprache der eingebauten Anleitungen fest. Siehe unten. Standard: Englisch. |
| **Chat Help button** | Zeigt die Schaltfläche **Help** in Conversation-, Roleplay- und Game-Chats. Standard: an. |
| **Show Android status bar** | Lässt Uhrzeit, Akkustand und Benachrichtigungssymbole über Marinara sichtbar. Wirkt nur in der Android-App. Standard: aus. |
| **Achievements** | Zählt Errungenschaften, zeigt Hinweise zur Freischaltung sowie das Lesezeichen und das Widget auf dem Home-Bildschirm. Siehe [Errungenschaften](../home/achievements.md). Standard: an. |
| **Music Player** | Zeigt den kompakten Music Player. Er braucht den Agenten **Music DJ** oder **Procedural Music** unter **Agents → Agent Organizer** und bleibt ausgegraut, bis du einen davon installierst. Siehe [Musik](../media/music.md). Standard: an. |

Öffne **General → Search and Professor Mari**, um diese Einstellungen direkt dort zu ändern. Über die Einstellungsschaltflächen in Search und Mari öffnest du dieselben Einstellungen in eigenen Fenstern. Siehe [Professor Mari](../home/professor-mari.md).

Die Oberfläche gibt es auf Arabisch, in vereinfachtem Chinesisch, auf Englisch, Französisch, Deutsch, Hindi, Japanisch, Koreanisch, Polnisch, in brasilianischem Portugiesisch, auf Russisch und Spanisch. Wenn du eine Übersetzung verbessern oder eine Sprache hinzufügen willst, siehe [UI-Lokalisierung](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/localization.md) auf GitHub.

Bei **Documentation Language** ist Englisch fest eingebaut. Wähle eine andere Sprache und klicke auf **Download & Replace** (Herunterladen & Ersetzen). Marinara lädt dieses Sprachpaket einmal herunter und entfernt das vorherige, sodass immer nur eine heruntergeladene Sprache gespeichert ist. Anleitungen, die noch nicht übersetzt sind, öffnen sich auf Englisch mit einem kleinen `EN`-Badge. Die Doku-Suche arbeitet in der aktiven Sprache. Deine Wahl bleibt bei Updates erhalten, und das Paket wird nach einem Update aufgefrischt, wenn sich seine Übersetzungen geändert haben. Fehlen die heruntergeladenen Anleitungen oder sind sie beschädigt, erscheint die Schaltfläche **Fix documentation** (Dokumentation reparieren). Sie lädt das Paket erneut herunter oder setzt die Anleitungen auf Englisch zurück, wenn die Download-Quelle nicht erreichbar ist.

### Notifications

Marinara spielt einen eingebauten Ton für Benachrichtigungen ab. So nutzt du deinen eigenen Ton:

1. Öffne **Settings → General → Notifications**.
2. Lade unter **Reply sound** (Antwortton) eine Datei hoch (MP3, WAV, OGG, M4A, MP4 oder WebM, bis zu 10 MB).

Der Ton spielt auf jedem Gerät, das mit diesem Server verbunden ist. Du kannst ihn anhören, ersetzen oder entfernen. Kann Marinara die Datei nicht lesen, spielt es den eingebauten Ton. Die Datei ist Teil von Backups und Profil-Exporten.

Wähl unter **System Notifications** für **Automatic Conversation replies** und **Generation completions** jeweils **Browser** oder **Android**. Schalte **Show notifications when Marinara is focused** ein, wenn du diese Benachrichtigungen auch während der Nutzung von Marinara sehen willst. Weder der Browser noch Android zeigt den Nachrichtentext an.

In der Marinara-Engine-App auf deinem Handy findest du beide Arten unter **This app** (Diese App). Die Benachrichtigungen erscheinen nur, während die App nicht auf dem Bildschirm ist. Schaltest du eine davon zum ersten Mal ein, fragt dein Handy, ob die App dir Benachrichtigungen senden darf.

<a id="get-notifications-on-your-phone-while-marinara-is-closed"></a>

#### Benachrichtigungen aufs Handy bekommen, wenn Marinara geschlossen ist

Mit **Push notifications (ntfy)** kommen Benachrichtigungen auch dann auf dein Handy, wenn alle Browser-Tabs mit Marinara und die Android-App geschlossen sind. Dein Marinara-Server verschickt sie über ntfy, einen kostenlosen Benachrichtigungsdienst mit einer App für Android und iPhone.

Bevor du anfängst: Installiere die ntfy-App auf deinem Handy. Außerdem musst du Marinara auf dem Computer öffnen, auf dem es läuft, oder das Admin-Secret auf diesem Gerät gespeichert haben. Siehe [Fernzugriff](../REMOTE_ACCESS.md).

1. Öffne **Settings → General → Notifications** und schalte **Send push notifications** (Push-Benachrichtigungen senden) ein. Marinara erstellt ein zufälliges **Topic** (Thema), den privaten Kanal, an den deine Benachrichtigungen gehen.
2. Klick auf deinem Handy auf **Open in ntfy** (In ntfy öffnen). Oder klick auf **Copy** (Kopieren) und abonniere das Topic in der ntfy-App.
3. Klick auf **Send test notification** (Testbenachrichtigung senden). Dein Handy zeigt „Marinara test notification“ (Testbenachrichtigung von Marinara) an.

Zwei Schalter legen fest, worüber du benachrichtigt wirst:

- **Messages characters send on their own** (Nachrichten, die Charaktere von sich aus senden): Conversation-Nachrichten, die Charaktere ohne dein Zutun schreiben. Der Server schreibt sie auch dann, wenn Marinara auf keinem Gerät geöffnet ist.
- **Replies that finish after I close Marinara** (Antworten, die erst nach dem Schließen von Marinara fertig werden): Eine Antwort löst nur dann eine Benachrichtigung aus, wenn du Marinara geschlossen oder die Seite verlassen hast, bevor sie gespeichert war. Solange Marinara geöffnet ist, übernehmen das seine eigenen Benachrichtigungen.

In einer Benachrichtigung steht, wer geschrieben hat, dazu der Satz „Open Marinara to read it.“ (Öffne Marinara, um sie zu lesen). Schalte **Show a message preview** (Nachrichtenvorschau anzeigen) ein, um stattdessen die ersten bis zu 200 Zeichen der Antwort zu senden. Tippst du auf eine Benachrichtigung, öffnet sich der Chat unter der Adresse im Feld **Marinara address** (Marinara-Adresse). Dort steht die Adresse, die du beim Einschalten der Benachrichtigungen benutzt hast. Ändere sie, wenn dein Handy Marinara unter einer anderen Adresse erreicht.

> **Hinweis:** Mit `ntfy.sh` laufen Titel und Vorschauen der Benachrichtigungen über einen öffentlichen Server, und jeder, der das Topic kennt, kann sie lesen. Kennt inzwischen jemand anderes das Topic, klick auf **New topic** (Neues Thema). Damit alles auf deinen eigenen Rechnern bleibt, lass einen eigenen ntfy-Server laufen und trag seine Adresse unter **ntfy server** (ntfy-Server) ein. Dafür reicht auch ein Server in deinem lokalen Netzwerk.

Schlägt der Test fehl, zeigt Marinara eine Meldung, die den Grund nennt. Die häufigste Ursache ist eine Adresse unter **ntfy server**, die dein Marinara-Server nicht erreichen kann.

<a id="input-and-editing"></a>

### Input & Editing

Diese Einstellungen findest du unter **Settings → General → Input & Editing**:

| Einstellung | Was sie bewirkt |
| --- | --- |
| **Send on Enter** | Legt fest, welche Modi beim Druck auf Enter senden. |
| **Use drafts to guide replies** | Nutzt deinen Entwurf als Vorgabe, wenn du eine Antwort neu generierst oder einen Charakter um eine Antwort bittest. |
| **Keep guidance after regenerating** | Lässt deine Vorgabe nach einem geführten Neugenerieren im Nachrichtenfeld stehen. Standardmäßig an. |
| **Add CYOA choices to draft** | Legt eine angeklickte Auswahl in dein Nachrichtenfeld, damit du sie zuerst bearbeiten kannst. |
| **Quick replies** | Fügt neben der Senden-Schaltfläche Entwurfsaktionen hinzu. Siehe [Geführte Generierung und Impersonate](../chats/guided-and-impersonate.md). |
| **Speech-to-text** | Zeigt in Chat-Eingaben eine Mikrofon-Schaltfläche. |
| **Intuitive swipe navigation** | Wechselt mit Pfeiltasten oder per Wischgeste zwischen Swipes (mehreren Antworten, die in einer Nachricht gespeichert sind). |
| **Reroll past the newest swipe** | Erzeugt eine neue Antwort, wenn du über den neuesten Swipe hinauswischst. |
| **Up arrow edits last message** | Pfeil nach oben bei leerer Eingabe bearbeitet die neueste Nachricht, deine oder die des Charakters. |
| **Doppelklick bearbeitet Nachrichten in Roleplay** | Ein Doppelklick auf eine Roleplay-Nachricht öffnet sie zum Bearbeiten. |

Der Abschnitt **Responses** hat **Stream responses**, **Streaming speed**, **Trim incomplete sentences from the response**, **Add a new line before /continue text** (standardmäßig an) und **Messages per page**. Siehe [Nachrichten senden und streamen](../chats/sending-and-streaming.md). Zu den Nachrichtenaktionen siehe [Nachrichtenaktionen](../chats/messages.md).

### Text Rules

<a id="bold-dialogue-in-quotes"></a>
<a id="convert-latex-symbols"></a>

**Dialog in Anführungszeichen fett**, **Anführungszeichen-Stil** und **LaTeX-Symbole konvertieren** findest du unter **Einstellungen → Erscheinungsbild → Text & Skalierung**. Siehe [Anzeigegröße und Chat-Schriftgröße](../appearance/appearance-settings.md#display-size-and-chat-font-size).

### Externe Bilder automatisch laden

Den Schalter findest du unter **Settings → General → App Behavior**. Ist die Einstellung aus, zeigt ein Bild von einer anderen Website in einer Nachricht, einer Begrüßung oder einer Kartenvorschau den Namen der Website und die Schaltfläche **Load image** (Bild laden). So kann eine Nachricht nicht automatisch andere Websites kontaktieren. Wähle **Load image**, um dieses Bild anzuzeigen. Marinara merkt sich deine Wahl auf all deinen Geräten. Schalte die Einstellung ein, um jedes Bild sofort anzuzeigen. Bilder, die in Marinara gespeichert sind, etwa Galeriebilder, Avatare und Sprites, erscheinen immer.

<a id="the-advanced-tab"></a>

## Der Tab Advanced

Die Abschnitte erscheinen in dieser Reihenfolge. Manche siehst du nur in einer App oder nur am Computer.

| Abschnitt | Inhalt | Mehr dazu |
| --- | --- | --- |
| **Engine in This App** | Welche Engine die Handy-App öffnet: die auf dem Handy oder eine auf einem anderen Gerät. Nur in den Handy-Apps. | [Android-App](../installation/android-app.md#switch-between-your-phone-and-another-device), [App für iPhone und iPad](../installation/iphone-app.md#switch-between-your-iphone-and-another-device) |
| **Zugriff** | Die Anmeldung, mit der andere Geräte Marinara öffnen können. Nicht sichtbar, solange Marinara auf dem Handy selbst läuft. | [Fernzugriff](../REMOTE_ACCESS.md) |
| **Mehrspieler** | Gemeinsame Sitzungen hosten und ihnen beitreten. Nicht sichtbar, solange Marinara auf dem Handy selbst läuft. | [Mehrspielermodus](multiplayer.md) |
| **Funktionen** | Optionales Serververhalten, standardmäßig alles aus. | [Funktionsschalter](features.md) |
| **Server & Updates** | Admin-Zugriff, Serverneustart, Updates und **App aktualisieren**. Solange Marinara auf dem Handy selbst läuft, heißt dieser Abschnitt **App Version**. | [Marinara Engine aktualisieren](../UPGRADING.md) und [Admin-Zugriff](../REMOTE_ACCESS.md#admin-access-and-privileged-actions) |
| **Source mode** (Quellcode-Modus) | Führt die Desktop-App mit einer Kopie ihres Quellcodes aus. Nur im Fenster der Desktop-App. | [Desktop-App](../installation/desktop-app.md#turn-on-source-mode) |
| **Debug & Support** | Support Diagnostics, Debug-Protokollierung und die Serverkonsole. | [Debug und Support](#debug-and-support) |
| **Background Requests** | Schaltet Hinweise und die Aktualisierung der Modelllisten im Hintergrund aus, wenn Marinara auf dem Handy selbst läuft. | [Marinara-Hinweise](../CONFIGURATION.md#marinara-notices) |
| **Custom Script Tools** | Erlaubt eigenen Tools, ein Skript auszuführen, wenn Marinara auf dem Handy selbst läuft. | [Privilegierte APIs](../CONFIGURATION.md#privileged-apis-admin_secret) |
| **Zeitlimits für Anfragen** | Wie lange Text, Agenten und Medien auf ein langsames Backend warten. | [Zeitlimits](../CONFIGURATION.md#timeouts) |
| **Model Request Parameters** | Zusätzliche Anfragefelder zur Wiederverwendung, etwa Top A oder ein Seed. | [Generierungsparameter](../prompts/generation-parameters.md) |
| **Nachrichtentools** | Schalter für die Anzeige und den Export von Nachrichten. | [Nachrichtentools](#message-tools) |
| **Gefahrenzone** | Datenlöschung und die Schalter, die Importe eigener Agenten und Erweiterungen freischalten. | [Deine Daten löschen oder zurücksetzen](../data/clearing-data.md) |

### Message Tools

Diese Schalter findest du unter **Settings → Advanced → Message Tools**. Alle sind standardmäßig aus, außer **Show context usage** und **Zeigen, wenn ältere Nachrichten weggelassen wurden**.

| Schalter | Was er bewirkt |
| --- | --- |
| **Show message timestamps** | Zeigt in Conversation und Classic Roleplay die Uhrzeit der Nachrichten. Gruppierte Nachrichten teilen sich eine Zeitangabe. |
| **Show characters in Persona pickers** | Listet deine Charaktere in den Persona-Auswahlen auf, damit du als einer von ihnen spielen kannst. |
| **Show model name on messages** | Zeigt, welches Modell jede Antwort geschrieben hat. |
| **Show token usage on messages** | Zeigt pro Nachricht die Tokens für Prompt und Antwort. |
| **Show context usage** | Zeigt in den Verbindungswechslern und in den Chat-Einstellungen von Game, wie voll das Kontextfenster bei der zuletzt gemessenen Anfrage war. |
| **Show message numbers** | Zeigt an jeder Nachricht eine Nummer. |
| **Zeigen, wenn ältere Nachrichten weggelassen wurden** | Zeigt unter der neuesten Antwort einen Hinweis, wenn ältere Nachrichten nicht mehr in den Prompt gepasst haben. Eine abgeschnittene oder leere Antwort zeigt weiterhin ihren eigenen Hinweis. |
| **Include reasoning in exports** | Nimmt die verborgenen Denkschritte des Modells in Chat-Exporte auf. |
| **Include private notes in exports** | Nimmt deine privaten Notizen zu Nachrichten in JSONL- und Text-Exporte auf. Lass den Schalter aus, wenn du ein Transkript teilst. |

Mehr dazu in [Nachrichtenaktionen](../chats/messages.md), [Personas](../characters/personas.md), [Ein Modell für einen einzelnen Chat wählen](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat), [Peek Prompt](../chats/peek-prompt.md), [Geführte Generierung und Impersonate](../chats/guided-and-impersonate.md), [Chats exportieren und importieren](../chats/export-import.md) und [Fehlerbehebung](../TROUBLESHOOTING.md).

<a id="debug-and-support"></a>

### Debugging und Support

Öffne **Settings → Advanced → Debug & Support**. **Copy Support Diagnostics** kopiert die Angaben für eine Supportanfrage. **Debug mode** protokolliert Anfragen an das Modell und dessen Antworten. **Show tap timings** misst, wie schnell dieses Gerät auf Tippen und Klicken reagiert.

**Open Console** zeigt die letzten Serverprotokolle in einem verschiebbaren, schreibgeschützten Fenster. Öffne die Konsole auf dem Serverrechner oder speichere das Admin-Secret unter **Server & Updates → Admin Access**. Am Computer kannst du die Konsole mit der Schaltfläche zum Auslagern in einem eigenen Fenster öffnen.

<a id="how-settings-sync-across-devices"></a>

## Wie sich Einstellungen zwischen Geräten abgleichen

Marinara speichert die meisten Einstellungen auf dem Server, sodass dieselben Einstellungen in jedem Browser und auf jedem Gerät gelten, das du nutzt.

1. Du änderst eine Einstellung unter **Settings**.
2. Etwa eine Sekunde später speichert Marinara sie auf dem Server.
3. Ein anderer Browser, der denselben Marinara-Server öffnet, lädt diese Einstellungen.

Die neueste Änderung gewinnt. Öffnest du Marinara kurz nach einer Änderung auf einem zweiten Gerät, kann dessen ältere Fassung deine Änderung ersetzen. Warte einen Moment, bevor du das Gerät wechselst.

Einige Einstellungen werden nie synchronisiert. Stelle sie auf jedem Gerät erneut ein:

- **Display Size** und **Chat Font Size**, unter **Settings → Appearance → Text & Scale**
- **Pulse accent colors**, **RGB Mode**, **Tint menus with the accent color** und **Marinara mouse pointer**, unter **Settings → Appearance → App Style**
- **Roleplay Avatars**, **Message avatar scale** und **Simplify Roleplay effects**, unter **Settings → Appearance → Roleplay Presentation**
- **Send on Enter**, unter **Settings → General → Input & Editing**
- **Debug mode**, unter **Settings → Advanced → Debug & Support**

Siehe [Darstellungseinstellungen](../appearance/appearance-settings.md). Ist der Server nicht erreichbar, arbeitet die App mit deinen lokalen Einstellungen weiter und versucht es bei deiner nächsten Änderung erneut.

## Verwandte Anleitungen

- [Darstellungseinstellungen](../appearance/appearance-settings.md)
- [Nachrichtenaktionen](../chats/messages.md)
- [Wo Marinara deine Daten speichert](../data/where-data-is-stored.md)
- [Fehlerbehebung](../TROUBLESHOOTING.md)
