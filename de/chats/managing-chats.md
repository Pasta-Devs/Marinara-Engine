# Die Chatliste verwalten

Das Panel **Chats** enthält alle deine Chats. Hier kannst du Chats starten, finden, sortieren, organisieren und löschen. Klick zum Öffnen in der oberen Leiste auf **Chats**. Falls du es nicht siehst, öffne zuerst **Mehr**.

Auf einem Computer öffnet sich **Chats** in der Seitenleiste, an derselben Stelle wie **Charaktere** und die anderen Panels. Es ist immer nur eines sichtbar: Öffnest du ein Panel, ersetzt es **Chats**; ein Klick auf **Chats** bringt die Chatliste zurück. Die Seitenleiste steht rechts, sofern du **Position der Seitenleiste** nicht auf **Links** setzt (siehe [Darstellungseinstellungen](../appearance/appearance-settings.md#other-app-style-controls)). Auf einem Smartphone oder Tablet öffnet sie sich als Vollbild-Panel.

Am Computer kann **Chats** auch in einem eigenen Fenster neben dem Chat schweben. So bleibt die Liste offen, während ein Panel die Seitenleiste nutzt: Klick in ihrer Kopfzeile auf **Float Chats** (Chats schweben lassen) oder zieh die Kopfzeile heraus. Ein Chat, den du im Fenster auswählst, öffnet sich dahinter, und das Fenster bleibt offen. Siehe [Ein Panel neben deiner Arbeit schweben lassen](windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Chatliste und Modus-Tabs

Oben im Panel sitzen drei Modus-Tabs. Jeder Tab listet nur die Chats seines Modus.

| Tab | Modus |
| --- | --- |
| **CONVO** | Conversation: ein Chat im Messenger-Stil. |
| **RP** | Roleplay: eine Szene mit Charakteren und Weltverfolgung. |
| **GM** | Game: ein Einzelspieler-Rollenspiel, das die KI leitet. |

Jede Zeile zeigt den Chatnamen und die Avatare seiner Charaktere. In Conversation-Chats zeigt ein farbiger Punkt an einem Avatar den Status dieses Charakters. Ein rotes Abzeichen nennt die Zahl der ungelesenen Nachrichten. Eine Zeile mit einem kleinen Verzweigungssymbol und einer Zahl ist ein Chat mit mehreren Verzweigungen, die zu einer Zeile zusammengefasst sind. Siehe [Chat-Verzweigungen](branches.md).

## Einen Chat starten

Bevor du anfängst: Füge unter **Connections** (Verbindungen) mindestens ein Konto hinzu. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

1. Klick auf den Tab des gewünschten Modus.
2. Tipp oben im Panel auf **Hinzufügen** (die Schaltfläche **+**).

Marinara legt den Chat an und öffnet ihn. Daneben öffnen sich **Chat Settings** (Chat-Einstellungen) und ein Einrichtungsassistent. Der Chat heißt anfangs **New Conversation**, **New Roleplay** oder **New Game**. Hast du für Conversation oder Roleplay ein mit Stern markiertes Standard-Einstellungsprofil gespeichert, wendet Marinara es auf den neuen Chat an. Siehe [Einstellungsprofile](settings-profiles.md).

Wenn es nicht funktioniert hat: Ist noch kein Konto gespeichert, öffnet sich statt eines Chats das Fenster **Add account** (Konto hinzufügen). Wähl einen Dienst, klick auf **Connect** (Verbinden) und wähl dann ein Modell. Die vollständigen Schritte stehen in [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

## Einen Chat importieren

**Import / Export** oben im Panel öffnet das Fenster **Import / Export Chats**. Es importiert `.jsonl`-Chats aus SillyTavern oder Marinara oder eine `.zip` mit solchen Chats und exportiert Chats als eine `.zip`. Siehe [Einen Chat als neuen Chat importieren](export-import.md#import-a-chat-as-a-new-chat) und [Mehrere Chats auf einmal exportieren](export-import.md#export-several-chats-at-once).

## Einen Chat umbenennen

Den Chatnamen siehst nur du. Er wird nicht an das Modell gesendet.

1. Öffne den Chat und dann **Chat Settings**.
2. Klick unter **Chat Name** (Chatname) auf den aktuellen Namen.
3. Tipp den neuen Namen ein und drück <kbd>Enter</kbd> oder klick auf das Häkchen.

Wie du das Panel öffnest, steht in [Chat Settings](chat-settings.md).

<a id="delete-a-chat"></a>

## Einen Chat löschen

1. Tipp in der Zeile des Chats auf die Papierkorb-Schaltfläche. Am Computer erscheint sie, wenn du auf die Zeile zeigst.
2. Klick im Dialogfenster **Chat löschen** auf **Löschen**.

Löschen ist endgültig. Es stoppt außerdem eine Antwort, die für diesen Chat noch geschrieben wird.

Hat der Chat mehrere Verzweigungen, nennt das Dialogfenster die Anzahl und bietet **Nur diese Verzweigung löschen** oder **Alle N Verzweigungen löschen** an. Um Verzweigungen zu verwalten, ohne den Chat zu löschen, siehe [Eine Verzweigung löschen](branches.md#delete-a-branch).

Die appweite Einstellung **Confirm before deleting** (Vor dem Löschen nachfragen) steuert diese Dialogfenster. Sie ist standardmäßig an. Du findest sie unter **Settings → General**.

## Chat-Ordner

Ordner gruppieren Chats innerhalb eines Modus-Tabs.

1. Öffne einen Tab mit mindestens einem Chat. Nur dann erscheint unter den Tabs **New Folder** (Neuer Ordner).
2. Klick auf **New Folder**. Der Ordner heißt **unnamed** (danach **unnamed 2**, **unnamed 3**).

| Vorhaben | So geht's |
| --- | --- |
| Einen Ordner umbenennen | Doppelklick oder Doppeltipp darauf, oder fokussiere ihn und drück <kbd>F2</kbd>. Ein leerer Name wird ignoriert. |
| Einen Ordner löschen | Klick in der Ordnerzeile auf die Papierkorb-Schaltfläche. Enthält der Ordner Chats oder Ordner, erscheint ein Dialogfenster **Delete folder** (Ordner löschen). Die Chats wandern in den Ordner darüber oder auf die oberste Ebene und werden nicht gelöscht. |
| Einen Ordner in einem Ordner anlegen | Klick in der Ordnerzeile auf **New subfolder** (Neuer Unterordner). Ordner lassen sich bis zu sechs Ebenen tief verschachteln: Siehe [Ordner in Ordnern](../characters/library-organization.md#folders-inside-folders). |
| Einen Ordner in einen anderen verschieben | Zieh ihn auf den Namen des anderen Ordners, oder klick in seiner Zeile auf **Move folder** (Ordner verschieben). |
| Ordner umsortieren | Zieh einen Ordner nach oben oder unten. Das Sortiermenü springt auf **Custom** (Benutzerdefiniert). |
| Einen Chat in einen Ordner legen | Zieh die Chatzeile auf den Ordner. Auf einem Touchscreen hältst du den Chat zuerst etwa eine halbe Sekunde gedrückt. |
| Einen Chat aus einem Ordner nehmen | Zieh ihn auf die freie Fläche unterhalb der Ordner. |

Sind mehrere Chats ausgewählt, verschiebt das Ziehen eines davon die ganze Auswahl. Chats außerhalb von Ordnern stehen unterhalb der Ordner.

## Suchen, sortieren und filtern

### Einen Chat nach Namen finden

Jeder Tab hat ein Suchfeld. Sein Platzhalter lautet **Search conversations**, **Search roleplays** oder **Search games**. Tipp ein Wort ein. Gesucht wird in Chatnamen, Tags und Charakternamen, nicht im Nachrichtentext.

### Eine Nachricht in allen Chats finden

1. Tipp auf **Search all chats** (alle Chats durchsuchen), die Schaltfläche neben dem Sortiermenü.
2. Tipp deine Suchbegriffe ein.

Die Suche läuft über jeden Chat und kann nach Modus, Charakter, Absender und Datum filtern.

Das Sortiermenü (**Sort chats**) bietet diese Optionen:

| Option | Reihenfolge |
| --- | --- |
| **Custom** | Deine Ordnerreihenfolge. |
| **Manual order** (manuelle Reihenfolge) | Chats in der Reihenfolge, in die du sie ziehst. Mit der Tastatur fokussierst du einen Chat und drückst <kbd>Alt</kbd>+<kbd>Pfeil nach oben</kbd> oder <kbd>Alt</kbd>+<kbd>Pfeil nach unten</kbd>. |
| **Recent** (zuletzt aktiv) | Zuletzt aktive Chats zuerst. Das ist der Standard. |
| **Newest** | Zuletzt erstellte Chats zuerst. |
| **Oldest** | Älteste Chats zuerst. |
| **A-Z** und **Z-A** | Nach Name. |

Hat irgendein Chat im Tab ein Tag, erscheint die Schaltfläche **Tags (N)**. Klick darauf, um die Tag-Liste zu öffnen:

- Klick auf ein Tag, um nur Chats mit diesem Tag zu zeigen. Klick erneut darauf, um stattdessen Chats mit diesem Tag auszublenden (das Tag erscheint als **− Tag**). Ein dritter Klick entfernt es aus dem Filter.
- Wähle bei mehreren Tags **Any (OR)**, um Chats mit irgendeinem davon zu zeigen, oder **All (AND)** für Chats mit allen ausgewählten Tags.
- Klick auf **Leeren**, um alle Tag-Filter zu entfernen.

In diesem Panel kannst du einem Chat keine Tags hinzufügen.

<a id="selecting-multiple-chats"></a>

## Mehrere Chats auswählen

1. Klick auf **Weitere Aktionen** (die Schaltfläche **⋯** neben dem Sortiermenü), dann auf **Chats auswählen**.
2. Klick jeden gewünschten Chat an. Statt sich zu öffnen, zeigen die Zeilen nun ein Kontrollkästchen.
3. Nutze die Leiste unten, die anzeigt, wie viele Chats ausgewählt sind.

**Export** (Exportieren) lädt die ausgewählten Chats als eine `.zip`-Datei mit `.jsonl`-Dateien herunter (siehe [Mehrere Chats auf einmal exportieren](export-import.md#export-several-chats-at-once)). **Delete** fordert dich in einem Dialogfenster **Delete Chats** zur Bestätigung auf und entfernt sie dann. **Move** (Verschieben) legt sie in einem Ordner ab, den du auswählst. Um den Auswahlmodus zu verlassen, klick in der Leiste auf **Fertig** oder wähle **Weitere Aktionen → Auswahl aufheben**. Auch ein Tab-Wechsel hebt die Auswahl auf.

<a id="applying-a-profile-to-several-chats"></a>

### Ein Profil auf mehrere Chats anwenden

Auf den Tabs Conversation und Roleplay wendet **Profil** ein [Einstellungsprofil](settings-profiles.md) auf jeden ausgewählten Chat an. Wähl **Standard**, um sie auf die Standardeinstellungen zurückzusetzen, wodurch autonome Nachrichten ausgeschaltet werden. Das chatübergreifende Erinnern ist standardmäßig an, daher bleibt es beim Anwenden von **Standard** eingeschaltet. Um beides in vielen Chats auf einmal auszuschalten, speichere ein Profil, in dem beides aus ist, und wende dieses an.

1. Wähl die Chats aus und klick dann auf **Profile**.
2. Wähl ein Profil aus der Liste.
3. Bestätige im Dialogfenster.

Die Chats übernehmen die Einstellungen des Profils und verwenden dieses Profil von da an. Ihre Nachrichten, Charaktere, Modell, Prompt-Preset und Persona bleiben, wie sie sind. Um auch Modell, Prompt-Preset und Persona auf die des Profils umzustellen, setz vor dem Bestätigen den Haken bei **Also switch their Model, prompt preset and persona to the profile's**. Die Lorebooks des Profils werden jedem Chat hinzugefügt.

Lässt sich ein Chat nicht ändern, bleibt er ausgewählt, und eine Meldung nennt, wie viele Chats geändert wurden, damit du es noch einmal versuchen kannst.

## Recent chats auf dem Home-Bildschirm

Der Home-Bildschirm hat ein Widget **Letzte Chats** mit deinen neuesten Chats. Jeder zeigt seinen Namen, ein Modus-Abzeichen und seine letzte Nachricht. Klick auf einen Chat, um ihn zu öffnen. Ohne Chats steht dort **Your chats will show here**. Siehe [Home-Widgets](../home/welcome.md#home-widgets).

## Weiterführende Anleitungen

- [Chats exportieren und importieren](export-import.md): Dateiformate, Import und Sammelexport.
- [Chat-Verzweigungen](branches.md): Verzweigungsgruppen und das Löschen von Verzweigungen.
- [Einstellungsprofile](settings-profiles.md): die Profile, die du auf viele Chats anwenden kannst.
- [Fenster, Panels und Layouts](windows-and-layouts.md#float-a-panel-beside-your-work-computer): **Chats** in einem eigenen Fenster öffnen.
