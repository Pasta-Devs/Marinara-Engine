# Game mode: Sitzungen und Spielstände

Game mode teilt dein Abenteuer in nummerierte Sitzungen, wie Spieleabende am Tisch. In dieser Anleitung erfährst du, wie du eine Sitzung beendest und startest, frühere Sitzungen nachliest, dein Setup teilst, gespeicherte Daten von Hand korrigierst und zu einem früheren Moment zurückkehrst.

Deine erste Sitzung ist **Session 1**. Beendest du sie und startest neu, entsteht **Session 2** und so weiter. Beendest du eine Sitzung, schreibt der Game Master (GM, die KI, die dein Spiel leitet) eine Zusammenfassung, die du später nachlesen kannst.

## Speichern und weiterspielen

Eine Speichern-Schaltfläche gibt es nicht. Dein Spiel speichert sich beim Spielen von selbst.

1. Um vorerst aufzuhören, schließ den Tab oder die App.
2. Um weiterzuspielen, öffne denselben Game-Chat. Du bist wieder da, wo du aufgehört hast.
3. Um ein Kapitel abzuschließen, beende die Sitzung (siehe [Eine Sitzung beenden](#end-a-session)).

Wie du zu einem früheren Moment zurückkehrst, steht unter [Wie das Spiel speichert](#how-your-game-saves).

<a id="opening-session"></a>

## Session öffnen

In **Session** (Sitzung) beendest du Sitzungen, startest neue und liest deinen Verlauf nach.

1. Öffne einen Game-Chat.
2. Klick oder tippe nahe der oberen rechten Ecke des Chats auf die Schaltfläche **Session** (das Feder-Symbol). Du kannst sie an eine andere Stelle ziehen (siehe [Steuerungsfenster und ihre Schaltflächen](../chats/windows-and-layouts.md#control-windows-and-their-buttons)).
3. **Session** öffnet sich am Computer als Fenster und am Handy als Panel über die ganze Breite. Die erste Zeile zeigt die aktuelle Sitzungsnummer und den Status.
4. Es gibt zwei Tabs: **Session history** (Sitzungsverlauf) und **Journal**. Bleib für die Sitzungssteuerung auf **Session history**.

Hast du dieses Fenster mit **Put back in Chat settings** (zurück in die Chat-Einstellungen) verschoben, öffne stattdessen den Abschnitt **Session** in Chat settings.

<a id="end-a-session"></a>

## Eine Sitzung beenden

Beende eine Sitzung, wenn du ein Kapitel abschließen und den GM zusammenfassen lassen willst.

1. Öffne **Session** und bleib auf **Session history**.
2. Ganz oben findest du die aktuelle Sitzung, beschriftet mit **Session N (current)**.
3. Klick in dieser Zeile auf die Schaltfläche **Sitzung beenden** – das kleine Quadrat-Symbol. Die Zeile hat mehrere kleine Symbol-Schaltflächen, also fahr mit der Maus darüber, um ihre Tooltips zu lesen. Ein Dialogfenster mit dem Titel **Sitzung beenden** bittet um Bestätigung.
4. Optional: Schreib eine Notiz in das Feld **Was soll in der nächsten Sitzung passieren (optional)?**, bis zu 5.000 Zeichen. Lass es leer, damit der GM entscheidet.
5. Klick im Dialogfenster auf **Sitzung beenden**. Mit **Cancel** (Abbrechen) brichst du ab.

Während der GM die Zusammenfassung schreibt, lautet der Titel des Dialogfensters **Sitzung wird beendet**. Bleib auf diesem Bildschirm, bis sie fertig ist. Danach gilt die Sitzung als abgeschlossen und erscheint in deinem Verlauf.

Wenn es nicht funktioniert hat, prüf, ob dein GM-Modell erreichbar ist. Die Zusammenfassung ist eine Modellanfrage und kann wie jede andere fehlschlagen. Versuch es noch einmal und sieh unter [Fehlerbehebung in Marinara Engine](../TROUBLESHOOTING.md) nach.

## Eine neue Sitzung starten

Ist eine Sitzung abgeschlossen, heißt dieselbe Schaltfläche in ihrer Zeile **New session** (neue Sitzung).

1. Öffne **Session** und wechsle zu **Session history**.
2. Klick in der Zeile der aktuellen Sitzung auf **New session** (das Play-Symbol).

Der GM setzt die Geschichte mit der letzten Zusammenfassung fort und mit der Notiz, die du gegebenenfalls beim Beenden der Sitzung geschrieben hast.

## Frühere Sitzungen nachlesen

**Session history** listet die abgeschlossenen Sitzungen auf, die neueste zuerst. Bevor du eine beendet hast, steht dort **No completed sessions yet**. Jede Zeile zeigt die Sitzungsnummer, das Datum und wie viele Entdeckungen sie festgehalten hat. Klick auf eine Zeile, um sie aufzuklappen. Diese Felder können erscheinen:

| Feld | Was es enthält |
| --- | --- |
| **Summary** | Was passiert ist. |
| **Resume point** | Wie die nächste Sitzung anknüpfen soll. |
| **Party dynamics** | Wie die Partymitglieder zueinander standen. |
| **Key discoveries** | Wichtige Fakten, Wendungen und Enthüllungen. |
| **Character moments** | Herausragende Momente. |
| **Little details to recall** | Kleine Angewohnheiten, Versprechen oder Details. |
| **NPC updates** | Änderungen an NPCs (Nicht-Spieler-Charaktere, Personen, die der GM steuert). |
| **Next session request** | Die Notiz, die du beim Beenden der Sitzung hinterlassen hast. |
| **Stats snapshot**, **Party status** | Gespeicherte Werte und der Zustand der Party. |

### Eine Sitzung erneut abspielen

Die Wiederholung ist reine Ansicht. Sie ruft den GM nicht auf, erzeugt keine Nachrichten, ändert weder Inventar noch Werte, aktualisiert das Journal nicht und stellt keinen Checkpoint wieder her.

1. Klapp eine abgeschlossene Sitzung auf.
2. Klick auf **Replay session** (Sitzung wiederholen).
3. Mit **Next** (weiter) und **Next turn** (nächster Zug) klickst du dich durch die ursprüngliche Erzählung und die Dialoge.
4. An einer Entscheidung ist nur die Option aktiv, die du damals gewählt hast. Klick darauf, um dem aufgezeichneten Weg zu folgen.
5. Klick zum Schluss oben auf die Schließen-Schaltfläche oder auf **Return to current session** (zurück zur aktuellen Sitzung).

Sitzungen aus der Zeit vor der Wiederholung lassen sich trotzdem abspielen, mit ihrem gespeicherten Text, ihren Effekten, Entscheidungen und Assets. Bei einem älteren Zug kann ein Szeneneffekt fehlen, der damals nicht gespeichert wurde.

### Eine frühere Sitzung bearbeiten

Bearbeite die Notizen einer abgeschlossenen Sitzung, damit spätere Sitzungen sie richtig erinnern.

1. Klapp die Sitzung auf.
2. Klick auf **Edit details** (Details bearbeiten).
3. Ändere beliebige Felder und klick dann auf **Save details** (Details speichern). Mit **Cancel** verwirfst du deine Änderungen.

Auf einer aufgeklappten Sitzung erscheinen zwei weitere Schaltflächen:

- **Regenerate** führt den KI-Abschluss erneut aus. Er überschreibt die Zusammenfassung und jedes andere Feld, Änderungen aus **Edit details** gehen also verloren.
- **Update plot arcs** lässt die KI die verborgenen Story-Pläne des GM anhand der Ereignisse dieser Sitzung aktualisieren. Diese Pläne sind **Story arc**, **Plot twists** und **Party arcs** in der Ansicht **Show spoilers** (Spoiler anzeigen).

**Regenerate lorebook** erscheint nur bei deiner zuletzt abgeschlossenen Sitzung und nur, wenn die Funktion Lorebook Keeper eingeschaltet ist. Ein Lorebook ist eine Sammlung von Weltwissen, auf die die KI zurückgreifen kann.

## Das Setup teilen, aus dem ein Spiel entstanden ist

Game mode legt für jede neue Kampagne eine Momentaufnahme des Setups ab, mit dem sie erstellt wurde. Spiel erst und teil die Kombination dann, wenn sie gut funktioniert.

1. Öffne die Kampagne und dann **Session**.
2. Klapp auf **Session history** den Bereich **Initial game setup** (ursprüngliches Spiel-Setup) auf.
3. Sieh dir die gespeicherten Angaben an: Abenteuer, Besetzung, Modell, Prompt, Generierungsparameter sowie Optik-, Storyboard- und Weltwerkzeug-Einstellungen.
4. Klick auf **Copy setup** (Setup kopieren), um den Text zu kopieren, oder auf **Download setup** (Setup herunterladen), um eine Textdatei zu speichern.

> **Warnung:** Der Text enthält deine langen Spielerpräferenzen und eigenen GM-Anweisungen. Eine heruntergeladene Datei enthält außerdem die Richtlinien zur Altersfreigabe und die inhaltlichen Grenzen des Spiels. Lies ihn, bevor du ihn postest. Zugangsdaten, Server-URLs, API-Keys und lokale Datenbank-IDs sind nie enthalten.

Charakterkarten, Personas, Lorebooks, Modelle und Konten werden genannt, aber nicht mitgeliefert. Wer damit spielen will, braucht also eigene Entsprechungen. Kampagnen aus der Zeit vor den Momentaufnahmen können Einstellungen, die nie gespeichert wurden, nicht wiederherstellen. **Initial game setup** erscheint deshalb nur, wenn eine verlässliche Momentaufnahme vorliegt.

## Die verborgenen Notizen des GM ansehen

**Show spoilers** (das Augen-Symbol in der Zeile der aktuellen Sitzung) legt die privaten Notizen des GM zur aktuellen Sitzung offen. Wer sie liest, verdirbt sich womöglich die Wendungen der Geschichte.

1. Öffne **Session** und wechsle zu **Session history**.
2. Klick in der Zeile der aktuellen Sitzung auf **Show spoilers** (das Augen-Symbol).

Die Ansicht kann **World overview**, **Story arc**, **Plot twists**, **Party arcs** und die gespeicherten **Maps**, **NPCs** und **Character cards** zeigen. Um sie auszublenden, klick auf dieselbe Schaltfläche, die jetzt **Hide spoilers** heißt.

Um diese Notizen zu ändern, klick auf **Edit spoilers** (Spoiler bearbeiten), bearbeite den Text und klick auf **Save spoilers** (Spoiler speichern). Manche Felder sind JSON, ein strukturiertes Textformat. Bearbeite sie nur, wenn du das Format kennst, denn fehlerhaftes JSON lässt sich nicht speichern.

<a id="editing-game-data-by-hand"></a>

## Spieldaten von Hand bearbeiten

Wenn der GM etwas falsch macht, etwa beim Ruf eines NPC oder bei einer Quest, die offen bleibt, kannst du die gespeicherten Daten selbst korrigieren.

1. Öffne **Game controls** (Spielsteuerung) und wähle **Edit game data** (Spieldaten bearbeiten). Am Handy steckt **Game controls** im Drei-Punkte-Menü **Chat tools**.
2. Das Fenster **Game data** (Spieldaten) öffnet sich. Eine Warnung lautet: „Hand edits can break a game. Every change is checked before it saves, and names can't change here.“
3. Wähl einen Abschnitt aus der Liste (am Handy aus einer Reihe von Chips). Das Suchfeld findet einen Wert in allen Abschnitten gleichzeitig.
4. Ändere Werte unter **Fields** (Felder) oder wechsle für die Rohdaten zu **JSON**.
5. Klick auf **Review changes** (Änderungen prüfen), um genau zu sehen, was sich ändert, und dann auf **Save changes** (Änderungen speichern).

> **Warnung:** Änderungen von Hand können ein Spiel beschädigen. Vor jedem Speichern versucht Marinara, einen Checkpoint mit der Markierung **Vor dem Speichern im State editor** anzulegen (siehe [Wie das Spiel speichert](#how-your-game-saves)). Lade ihn, um eine misslungene Änderung rückgängig zu machen. Für ein neues Spiel, dessen erster Zug noch nicht gespeichert ist, lässt sich noch kein Checkpoint anlegen.

Wenn es nicht funktioniert hat, nennt der Editor den Grund und behält deinen Entwurf, damit du ihn korrigieren kannst. Hat das Spiel dieselben Daten geändert, während du bearbeitet hast, wird das Speichern abgelehnt, damit es die Änderung des Spiels nicht rückgängig macht. **Reload** (neu laden) zeigt die Fassung des Spiels und verwirft deine Entwürfe.

Diese Abschnitte kannst du ändern: **Gruppenkarten**, **Gruppenbogen**, **NPCs**, **Tagebuch**, **Spielernotizen**, **Inventar**, **Geschichte**, **Sitzungszusammenfassungen** und **HUD-Widgets**. Ein Abschnitt erscheint nur, wenn das Spiel diese Daten hat. Ein Spiel ohne Gruppenbogen hat also keinen Abschnitt **Gruppenbogen**. Abschnitte wie **Karten & Position**, **Zeit, Wetter & Moral**, **Kampf** und **Einstellungen** sind als **Schreibgeschützt** markiert. Du kannst sie lesen und durchsuchen, aber nur das Spiel kann sie ändern. Einstellungen für Prompts, Bilder, Musik und Würfel änderst du in **Chat-Einstellungen**.

Diese Regeln setzen die Prüfungen durch:

- Namen lassen sich nicht ändern, weil Karten, NPCs, die Party und Taschen einander über den Namen finden. Partymitglieder lassen sich hier weder hinzufügen noch entfernen.
- Der Ruf eines NPC reicht von -100 bis 100.
- Unter **Inventar** kannst du bei einem Gegenstand Menge, Spitznamen und Träger ändern und festlegen, ob er getragen, eingestimmt oder eingeschaltet ist. Lösch einen Stapel aus den Daten, um ihn zu entfernen, oder füg einen Stapel ohne ID hinzu, um einen Gegenstand hinzuzufügen.
- Unter **Session summaries** lässt sich nur der Text einer Sitzung ändern.

Das Fenster funktioniert wie der State editor in Roleplay. Siehe [Der State editor](../roleplay/hud-and-trackers.md#the-state-editor).

<a id="how-your-game-saves"></a>

## Wie das Spiel speichert

Game mode speichert automatisch. Welt, Party, Karte, Inventar, Spielzeit und Sitzungszusammenfassungen bleiben beim Spielen erhalten, ganz ohne Speichern-Schaltfläche.

Marinara legt außerdem automatische Checkpoints an: beim Start und beim Ende einer Sitzung sowie zu Beginn und am Ende eines Kampfes. Von jeder Art behält es die fünf neuesten und räumt ältere auf. Auch der Spieldaten-Editor versucht, vor jedem Speichern einen anzulegen.

So kehrst du zurück:

1. Öffne **Game controls → Checkpoints**. Dort stehen die neuesten zuerst.
2. Klick beim gewünschten Moment auf **Load** (laden).

**Load** bringt das Spiel zu diesem Moment zurück. Tracker, Karte, Geschichte, die Karten und Bögen der Party, NPCs, Journal, deine Notizen, Inventar, Sitzungszusammenfassungen, die Story-Pläne des GM, HUD-Widgets, Zeit, Wetter und Moral kehren alle dorthin zurück. Eine Systemnachricht markiert die Stelle, an der das Spiel zurückgesetzt wurde. Deine Einstellungen bleiben, wie sie sind. **Delete** (löschen) entfernt einen Checkpoint endgültig.

Um nur einen misslungenen Zug rückgängig zu machen, nutze **Retry turn** (Zug wiederholen) in **Game controls** oder wechsle per Swipe zu einer anderen Version der Antwort.

Wie du eine eigene Kopie deiner Daten anlegst, steht unter [Marinara sichern und wiederherstellen](../data/backup-and-restore.md).

## Verwandte Anleitungen

- [Game mode: Erste Schritte](getting-started.md)
- [Marinara sichern und wiederherstellen](../data/backup-and-restore.md)
