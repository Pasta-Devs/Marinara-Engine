# Regex-Skripte

Ein Regex-Skript ist eine Suchen-und-Ersetzen-Regel, die Text im Chat automatisch umschreibt. Damit kannst du eine KI-Antwort säubern, deine eigene Nachricht umformen oder den Text ändern, den das Modell erhält. Programmierkenntnisse brauchst du dafür nicht.

Regex steht für „regular expression“, also regulärer Ausdruck: ein Suchmuster, das Text findet, der einer Regel entspricht. Du legst das Muster einmal fest, danach greift es in jeder passenden Nachricht.

Beispiel: Manche Modelle setzen Handlungen in Sternchen.

```text
*She smiles* Hello there.
```

Übernimm dieses Muster genau so: `\*([^*]+)\*`. Ersetze es durch `$1`, dann fallen die Sternchen weg und der Text dazwischen bleibt stehen:

```text
She smiles Hello there.
```

`$1` bedeutet „der Text, den das erste Klammerpaar erfasst hat“. Weitere typische Einsätze: Anmerkungen außerhalb der Rolle in Klammern löschen, ein Wort zensieren oder die Formatierungsmacken eines bestimmten Charakters geradeziehen.

## Ein Regex-Skript anlegen

Deine globalen Skripte liegen im Tab **Regexes** (Regex-Skripte) des Panels **Presets**.

<a id="creating-a-regex-script"></a>

1. Öffne **Presets → Regexes** über die obere Leiste.
2. Klick auf **Add** (hinzufügen). Der vollständige Editor öffnet sich.
3. Trag oben einen Namen ein. Ein neues Skript heißt zunächst „New regex script“.
4. Gib unter **Find pattern (regex)** `\*([^*]+)\*` ein (siehe [Felder im Editor](#editor-fields)).
5. Gib unter **Replace with** (Ersetzen durch) `$1` ein.
6. Lass unter **Apply to** (Anwenden auf) **AI output** (KI-Ausgabe) ausgewählt. Der standardmäßig gewählte Modus **Only display** (nur Anzeige) ist die sichere Wahl (siehe [Festlegen, wo ein Skript läuft](#choose-where-a-script-runs)).
7. Füg `*She smiles* Hello there.` in **Live test** (Live-Test) ein. Unter **Result:** sollte `She smiles Hello there.` stehen.
8. Klick auf **Save** (Speichern). Kurz erscheint ein grüner Hinweis **Saved**.
9. Prüf es in einem Chat: Enthält eine KI-Antwort Text zwischen Sternchen, sind die Sternchen nicht mehr zu sehen.

Wenn es nicht funktioniert hat:

- Ein roter Fehler unter **Find pattern (regex)** blockiert das Speichern. Er sagt, was am Muster nicht stimmt, etwa dass eine schließende Klammer fehlt.
- Ein Skript mit der Kennzeichnung **Took too long** (zu langsam) wurde gestoppt. Siehe [Sicherheit und Geschwindigkeit](#safety-and-performance).

<a id="manage-your-scripts"></a>

### Deine Skripte verwalten

Jede Zeile zeigt den Skriptnamen, ein Tag **AI** oder **User** und das Muster als `/pattern/flags`. Öffne den Editor über den Namen oder **Edit regex** (Regex bearbeiten). Der Schalter daneben bestimmt, ob das Skript läuft. Mit **Delete regex** (Regex löschen) entfernst du es. Sind keine Skripte oder Ordner vorhanden, steht im Tab „No regexes yet“. Charakterspezifische Skripte liegen beim Charakter. Siehe [Ein Skript auf einen Charakter begrenzen](#limit-a-script-to-one-character).

Such im Feld **Search regexes** (Regex-Skripte suchen) nach Skriptnamen oder Mustern. Die Suche öffnet jeden Ordner mit einem Treffer. Während der Suche kannst du Skripte nicht verschieben.

<a id="organize-scripts-in-folders"></a>

### Skripte in Ordnern organisieren

1. Lege mit **New folder** (Neuer Ordner) einen Ordner an.
2. Klick in der Skriptzeile auf das Ordnersymbol, um **Move to folder** (In Ordner verschieben) zu öffnen.
3. Wähle den Zielordner. Um das Skript aus einem Ordner zu nehmen, wähle **No folder (top level)** (Kein Ordner, oberste Ebene).

Klick auf seinen Namen, um ihn auf- oder zuzuklappen. Schalte ihn aus, um seine Skripte in allen Chats zu pausieren. In der Kopfzeile steht **Pausiert**. Jedes Skript behält seine gespeicherte Schalterstellung. Ein eingeschaltetes Skript in einem pausierten Ordner zeigt einen grauen Schalter und **Durch Ordner pausiert**. Ein Ordner in einem pausierten Ordner ist ebenfalls pausiert. Löschst du den Ordner, wandern seine Skripte in den Ordner darüber oder auf die oberste Ebene und folgen ihren eigenen Schaltern. Ordner können weitere Ordner enthalten: Siehe [Ordner in Ordnern](../characters/library-organization.md#folders-inside-folders).

Ordner gruppieren Skripte, ohne ihre Ausführungsreihenfolge zu ändern. Klick auf **Execution order** (Ausführungsreihenfolge), um die vollständige Liste in dieser Reihenfolge zu sehen. Zieh ein Skript an seinem Griff, um die Reihenfolge zu ändern. Ohne Ordner steht die Liste bereits in Ausführungsreihenfolge.

### Mehrere Skripte auf einmal ändern

1. Öffne neben dem Suchfeld **More actions** (weitere Aktionen, **…**) und wähl **Select regex scripts** (Regex-Skripte auswählen).
2. Markiere die Skripte, die du ändern willst.
3. Klick auf **Enable** (aktivieren), **Disable** (deaktivieren) oder **Move** (verschieben). Du kannst die Auswahl auch exportieren oder löschen.

**Enable** ändert die einzelnen Skriptschalter. Heb die Pause des Ordners auf, damit seine eingeschalteten Skripte wieder laufen.

<a id="editor-fields"></a>

## Felder im Editor

### Find pattern (regex)

Das Suchmuster. Schreib nur das Muster, ohne Schrägstrich am Anfang oder Ende. Der Platzhalter zeigt ein Beispiel: `\*([^*]+)\*`.

### Replace with

Der Text, der jeden Treffer ersetzt. Lass das Feld leer, um den Treffer zu löschen. Erfassten Text verwendest du mit `$1`, `$2` und so weiter wieder. `$0`, `$&` und `{{match}}` setzen wie in SillyTavern den gesamten Treffer wieder ein. Diese Umwandlungen der Groß- und Kleinschreibung wirken vor einer Erfassung:

| Eingabe | Ergebnis |
| --- | --- |
| `\u$1` | Schreibt den ersten Buchstaben der Erfassung groß |
| `\U$1\E` | Schreibt die ganze Erfassung in Großbuchstaben |
| `\l$1` | Schreibt den ersten Buchstaben der Erfassung klein |
| `\L$1\E` | Schreibt die ganze Erfassung in Kleinbuchstaben |

Wörtlicher Text mit Backslash, etwa ein Windows-Pfad wie `C:\Users`, bleibt so stehen, wie du ihn schreibst.

### Regex flags

Umschalter, die steuern, wie das Muster Treffer findet. Bei einem neuen Skript sind `g` und `i` eingeschaltet.

| Flag | Bedeutung |
| --- | --- |
| `g` | Global: ersetzt jeden Treffer, nicht nur den ersten |
| `i` | Case-insensitive: ignoriert Groß- und Kleinschreibung |
| `m` | Multiline: `^` und `$` passen auch an Zeilenumbrüchen |
| `s` | dotAll: `.` passt auch auf Zeilenumbruchzeichen |
| `u`, `y`, `d` | Unicode, sticky und match indices, für Spezialfälle |

### Trim strings

Eine optionale Liste einfacher Zeichenfolgen, die entfernt werden sollen. Mit **Zu entfernende Zeichenfolge hinzufügen** fügst du eine Zeile hinzu, mit der Schaltfläche **X** entfernst du eine. Das eignet sich für ein festes Textstück, das sich leichter eintippen als mit einem Muster treffen lässt.

Sobald ein Skript eine zu entfernende Zeichenfolge hat, legt **Entfernen aus** fest, wo sie entfernt wird:

- **Gesamtem Ergebnis**: aus der gesamten Nachricht nach dem Ersetzen, auch dort, wo das Muster nicht passt. Neue Skripte starten mit dieser Einstellung.
- **Gefundenem Text (wie in SillyTavern)**: nur aus dem gefundenen Text, den `$0`, `{{match}}` oder `$1` wieder einsetzen. Text, den du in **Ersetzen durch** eingegeben hast, und der Rest der Nachricht bleiben unverändert. Wo das Muster nicht passt, ändert sich nichts.

Aus SillyTavern importierte Skripte verwenden **Gefundenem Text**. Entfernt ein älteres importiertes Skript zu viel, siehe [Ältere Skripte und Nachrichten](#older-scripts-and-messages).

### Live test

Füg Beispieltext ein, und das Ergebnis erscheint unter **Result:**. **Live test** prüft nur die Logik aus Suchen, Ersetzen und Entfernen. Platzierung, Ordnerpause, Skriptschalter, Charakterbindung und Tiefe prüfst du in einem echten Chat. Im Muster, in der Ersetzung und in den Trim strings kannst du Makros wie `{{user}}` und `{{char}}` verwenden. Im **Live test** verwenden sie Beispielwerte. Siehe [Makros](../prompts/macros.md).

<a id="choose-where-a-script-runs"></a>

## Festlegen, wo ein Skript läuft

### Apply to

**Anwenden auf** legt fest, auf welcher Seite des Chats ein Skript ausgeführt wird. Mindestens eine Option muss ausgewählt bleiben. Du kannst auch beide wählen.

- **AI output**: läuft auf KI-Antworten.
- **User input** (Nutzereingabe): läuft auf deinen eigenen Nachrichten.

### Apply mode

**Apply mode** (Wirkungsbereich) sitzt in den **Advanced options** (erweiterte Optionen). Er bestimmt, was die Umschreibung ändert. Ein neues Skript startet mit **Only display**.

- **Only display**: ändert, was du im Chat siehst. Die gespeicherte Nachricht und der spätere Kontext des Modells bleiben gleich. Die sicherste Wahl, um aufzuräumen, wie eine Antwort aussieht.
- **Only prompt** (nur Prompt): ändert, was das Modell erhält, und das zeigt auch die Prompt-Vorschau. Anzeige und gespeicherte Nachricht bleiben gleich. Nutze es, um etwas zu entfernen, das das Modell ständig kopiert.
- **Both** (beides): ändert die Anzeige und den Prompt-Text.

Skripte für **Nutzereingabe** funktionieren genauso wie bei KI-Antworten, wie in SillyTavern. Ein Skript mit **Nur Anzeige** ändert, wie deine Nachricht im Chat aussieht; gespeichert wird sie so, wie du sie eingegeben hast. **Beides** ändert auch, was das Modell erhält, und **Nur Prompt** ändert nur das. Aus SillyTavern importierte Nachrichten werden so gespeichert, wie sie eingegeben wurden, sodass die Skripte darauf angewendet werden.

### Execution order und Depth range

Beide sitzen in den **Advanced options**.

- **Execution order** (Ausführungsreihenfolge) ist eine Zahl. Kleinere Zahlen laufen zuerst. Das zählt, wenn mehrere Skripte denselben Text treffen können. Ein neues Skript startet bei 0, und beim Speichern vergibt die App die nächste freie Zahl. Wie du die Reihenfolge im Panel änderst, steht unter [Skripte in Ordnern organisieren](#organize-scripts-in-folders).
- **Depth range** (Tiefenbereich) begrenzt mit **Min** und **Max**, wie weit zurück ein Skript läuft. Die neueste Nachricht hat Tiefe 0, die davor Tiefe 1 und so weiter. Lass beide Felder leer, damit das Skript in jeder Tiefe läuft. Ist **Min** größer als **Max**, wird das Speichern blockiert.

### Gruppenchats

Das gilt für **Only prompt** und **Both** in einem **Roleplay**-Chat mit dem Gruppenmodus **Individual** (einzelne Antworten).

- Die Platzierung richtet sich nach dem Charakter, der den Prompt erhält.
- Deine Nachrichten und die Nachrichten anderer Charaktere zählen als **User input**.
- Die eigenen Antworten des antwortenden Charakters zählen als **AI output**, auch frühere Antworten im selben Gruppenzug.
- Die Charakterbeschränkungen bestimmen weiterhin, wer den umgeschriebenen Prompt erhält. Ein Erzähler, der von einem Skript zum Ausblenden von Gedanken ausgenommen ist, behält die ursprünglichen Gedanken.

## HTML in einer Nachricht anzeigen

Ein Skript kann einen Teil einer Nachricht in HTML verwandeln, etwa in ein Statuspanel mit Tabs. In Roleplay wird dieses HTML in den Nachrichten dargestellt. Ein neues Skript ändert nur die Antworten. Wähl deshalb für deine eigenen Nachrichten unter **Apply to** zusätzlich **User input** aus. Lass **Apply mode** auf **Only display** stehen, damit das Modell das HTML nicht liest.

Dieser Text für **Replace with** setzt den erfassten Text in einen Kasten mit einem Dropdown-Menü, das die Farben ändert:

```html
<style>
.scene:has(option[value="night"]:checked) { background: #1b2340; color: #dfe6ff; }
</style>
<div class="scene"><select><option value="day">Tag</option><option value="night">Nacht</option></select> $1</div>
```

| Teil der Nachricht | Passendes HTML |
| --- | --- |
| Text, Listen, Tabellen, Bilder | Die üblichen Tags, etwa `<div>`, `<ul>`, `<table>` und `<img>` |
| Text zum Aufklappen | `<details>` mit einem `<summary>` |
| Kontrollkästchen und Tabs | `<input type="checkbox">` oder `<input type="radio">`, jeweils mit einem `<label>` |
| Dropdown-Menüs | `<select>` mit `<option>`-Zeilen |
| Pop-ups und die Schaltflächen dafür | Ein Element mit `popover` und einer `id`, dazu `<button popovertarget="the-id">` |
| Farben und Layout | Ein `<style>`-Block oder ein `style`-Attribut |

Was ein Kontrollkästchen, ein Tab oder ein Dropdown-Menü ändert, bestimmt das CSS mit `:checked` und `:has()`, wie im Beispiel. Card CSS kann `:has()` nicht verwenden, eine Nachricht dagegen schon.

Diese Teile werden aus einer Nachricht entfernt:

- JavaScript und alles andere, was Code ausführt, etwa `onclick`.
- Formulare, Textfelder, Schieberegler und alle anderen Arten von `<input>`.
- `!important`, `position: fixed` und anderes CSS, das die App verdecken könnte.

Jede Nachricht funktioniert für sich. Ein Label oder eine Schaltfläche wirkt nur in der eigenen Nachricht, auch wenn mehrere Nachrichten dieselben Namen verwenden. Ein Pop-up öffnet sich nur, wenn du auf seine Schaltfläche klickst. Klick daneben oder drück <kbd>Esc</kbd>, um es zu schließen.

Was du anhakst oder auswählst, wird nicht gespeichert. Nach einem Neuladen oder bei einem anderen Swipe (alternative Antwort) erscheint die Nachricht wieder so, wie sie geschrieben wurde.

<a id="limit-a-script-to-one-character"></a>

## Ein Skript auf einen Charakter begrenzen

Ein Skript kann zu bestimmten Charakteren gehören, statt überall zu laufen. Dafür gibt es zwei Wege.

- Im Editor: Schalte in der Karte **Apply to** den Schalter **Specific characters** (bestimmte Charaktere) ein und wähl einen oder mehrere Charaktere aus. Ist der Schalter aus, gilt für das Skript „Applies to all characters“. Ist er an, wähl mindestens einen Charakter aus.
- Am Charakter: Öffne den Charakter, geh zum Abschnitt **Prompts & scripts** und such **Regex-Skripte**. Dort stehen nur die Skripte dieses Charakters, mit eigenen Schaltflächen für **Regex erstellen**, Import und Export. Speichere zuerst den Charakter, sonst steht dort, dass noch keine Skripte hinzugefügt werden können.

Öffnest du von dieser Karte aus den vollständigen Editor, verlässt du den Character editor. Hat der Charakter ungespeicherte Änderungen, warnt dich die App vorher.

<a id="the-per-chat-scoped-regex-scripts-setting"></a>

### Die Chat-Einstellung Scoped regex scripts

Gebundene Skripte laufen nicht von selbst in jedem Chat. Eine Einstellung pro Chat steuert sie. Öffne **Chat settings** (Chat-Einstellungen). Der Abschnitt **Scoped regex scripts** (gebundene Regex-Skripte) erscheint nur, wenn mindestens ein Charakter in diesem Chat gebundene Skripte hat.

| Modus | Was passiert |
| --- | --- |
| **Disabled** (Standard) | Gebundene Skripte sind aus. Nur globale Skripte laufen. |
| **Exclusive** | Jedes gebundene Skript ändert nur Nachrichten seines eigenen Charakters. |
| **Chat** | Jedes gebundene Skript ändert jede Nachricht im Chat. |

**Use preset default** (Preset-Standard verwenden) folgt dem **Scoped regex default** (Standard für bereichsbezogene Regex-Skripte) des Prompt-Presets. Wählst du einen Modus, gilt stattdessen dieser für den Chat. Damit neue Chats mit einem Modus starten, hast du diese Möglichkeiten:

- Leg ihn als Standard des Presets fest.
- Speichere ihn in deinem [Standard-Einstellungsprofil](../chats/settings-profiles.md#choosing-the-default-profile).
- Wähl ihn und klick dann auf den Stern für die Lieblingsanordnung neben **Reset view** (Ansicht zurücksetzen). Die Schritte stehen unter [Eine Anordnung für neue Chats wählen](../chats/windows-and-layouts.md#choose-a-layout-for-new-chats).

Unter den Modi listet das Panel die gebundenen Skripte jedes Charakters, jedes mit einem eigenen Schalter. Dieser Schalter gehört zum Skript selbst und ändert es deshalb in jedem Chat. Der Modus steuert die Skripte auf der Anzeigeseite. Prompt-Skripte richten sich immer nach dem Charakter, der die Antwort generiert.

<a id="limit-a-script-to-prompt-presets"></a>

## Ein Skript auf Prompt-Presets begrenzen

Ein Skript kann auch nur dann laufen, wenn bestimmte Prompt-Presets verwendet werden. Dafür gibt es zwei Wege.

- Im Editor: Schalte **Bestimmte Prompt-Presets** in der Karte **Anwenden auf** ein und wähle mit **Prompt-Preset hinzufügen…** ein oder mehrere Presets. Das Skript läuft dann nur, solange eines dieser Presets aktiv ist. Ist der Schalter aus, steht dort „Gilt für alle Prompt-Presets“. Wähle mindestens ein Preset, wenn er an ist.
- Am Preset: Öffne das Preset und geh zu seinem Abschnitt **Regex**. Die Karte **Regex-Skripte** listet die mit diesem Preset verknüpften Skripte auf. Klick auf **Regex erstellen**, um ein Skript anzulegen, das von Anfang an mit diesem Preset verknüpft ist, oder auf **Import** (importieren), um alle Skripte aus einer Regex-Datei zu verknüpfen. Mit **Vorhandenes Skript hinzufügen** verknüpfst du eines, das du schon hast. Importierte Skripte landen unter **Presets → Regexes** in einem Ordner mit dem Namen des Presets.

Verknüpfst du ein globales Skript mit einem Preset, läuft es nicht mehr mit anderen Presets. Im selben Abschnitt steht der **Scoped regex default** des Presets; siehe [Presets](../prompts/presets.md).

<a id="import-and-replace-scripts"></a>

## Skripte importieren und ersetzen

<a id="import-from-sillytavern"></a>

### Aus SillyTavern importieren

Marinara liest Regex-Skripte, die in einer SillyTavern-Charakterkarte mitgeliefert werden. Beim Import einer Karte bietet der Abschnitt **Imported regex scripts** (importierte Regex-Skripte) zwei Möglichkeiten:

- **Character only** (Standard): Die Skripte bleiben an diesen Charakter gebunden.
- **Global**: Die Skripte landen unter **Presets → Regexes** und können chatübergreifend laufen.

Die Auswahl erscheint im Importdialog für einzelne Charaktere und im Sammelimport über **Import from SillyTavern folder**. Marinara lässt Skripte aus, deren Muster leer oder fehlerhaft ist, und auch solche, die nur auf Slash-Befehle, World Info oder Gedankengänge angewendet werden. Eine einfache JSON-Datei mit Skripten importierst du in **Regexes** mit **Import / Export** (importieren / exportieren) und dann **Import**. Siehe [Aus SillyTavern importieren](../data/importing-from-sillytavern.md).

Auch ein SillyTavern-Preset kann eigene Regex-Skripte mitbringen. Wenn du [das Preset importierst](../data/importing-from-sillytavern.md), werden seine Skripte mit ihm verknüpft und laufen deshalb nur, solange du dieses Preset verwendest. Jedes Skript bleibt ein- oder ausgeschaltet, wie in der Datei. Die Skripte landen unter **Presets → Regexes** in einem Ordner mit dem Namen des Presets. Mit dem Schalter des Ordners pausierst du sie alle zusammen oder lässt sie wieder laufen.

**Export regexes to JSON** unter **More actions** (**…**) speichert alle globalen Skripte in einer Datei. Um nur einige zu speichern, klick auf **Import / Export**, dann auf **Export** (exportieren), oder nutze **Export** in der Auswahl. Ein Regex-JSON-Export behält die Einstellungen der einzelnen Skripte. Verwende **Export profile** mit **Marinara native**, um zusätzlich Ordnerzuordnung und Pause-Einstellungen zu speichern. Siehe [Ein Profil exportieren](../data/backup-and-restore.md#export-a-profile). Skripte, die du in **Regexes** importierst, erscheinen auf der obersten Ebene. Verschieb sie nach dem Import in einen Ordner.

### Ein Regex-Paket ersetzen

1. Öffne unter **Presets → Regexes** **More actions** (**…**) und wähl **Select regex scripts** (Regex-Skripte auswählen).
2. Markiere die Einträge des alten Pakets. **Select all** (alle auswählen) wählt die ganze Bibliothek aus, auch Skripte in zugeklappten Ordnern.
3. Klick in der Aktionsleiste auf **Delete** (Löschen). Marinara fragt zur Bestätigung nach. Willst du eine Kopie behalten, klick vor dem Löschen auf **Export** (Exportieren).
4. Importiere das aktualisierte Paket.
5. Wenn du einen Ordner für das Paket nutzt, verschieb die neuen Skripte dorthin.

Fehlgeschlagene Löschungen bleiben ausgewählt, damit du es erneut versuchen kannst. Nicht ausgewählte Skripte bleiben, wo sie sind. Sollen die neuen Skripte nur mit bestimmten Prompt-Presets laufen, siehe [Ein Skript auf Prompt-Presets begrenzen](#limit-a-script-to-prompt-presets).

<a id="safety-and-performance"></a>

## Sicherheit und Geschwindigkeit

Manche Muster sind bei den meisten Texten schnell, können bei anderen aber minutenlang suchen. Marinara erkennt die üblichen an ihrer Form und führt sie mit einem Zeitlimit aus, damit sie die App nicht zum Einfrieren bringen. Ein langsames Muster, das Marinara nicht erkennt, hat im Chat kein Limit. Während du ein Muster mit Zeitlimit bearbeitest, steht diese Zeile unter **Find pattern (regex)**:

```text
This regex can take long on some texts. Marinara then stops it and shows the text without it.
```

Das ist ein Hinweis, kein Fehler. Du kannst das Skript speichern, und es läuft.

### Wenn eine Regex zu lange braucht

- **Im Chat**: Marinara stoppt die Regex nach etwa einer Sekunde und zeigt die Nachricht ohne sie an. Deine anderen Skripte ändern diese Nachricht weiterhin. Beim ersten Mal nennt eine kurze Meldung das Skript. Passiert es immer wieder, bleibt das Skript aus, bis du die Seite neu lädst oder sein Muster oder seine Flags änderst.
- **Im Text, den das Modell erhält**: Das Skript wird nur bei der betroffenen Nachricht übersprungen. Braucht ein Muster mit dem Hinweis von oben in einem Prompt immer wieder zu lange, wird es auch bei den älteren Nachrichten ausgelassen.

Ein Skript, das im Chat gestoppt wurde, trägt die graue Kennzeichnung **Took too long**. Du siehst sie unter **Presets → Regexes**, in der Skriptliste des Charakters oder des Presets und im Editor unter dem Muster. Sie verschwindet, wenn du die Seite neu lädst oder das Muster oder die Flags änderst.

### Eine Regex schneller machen

Öffne das Skript und füg die Nachricht, bei der es zu lange dauert, in **Live test** ein. Ändere das Muster, bis **Result:** stimmt und **Took too long** nicht mehr erscheint. Die meisten Probleme kommen von diesen Formen. Ein Platzhalter ist hier ein Teil wie `.*`, `\s*` oder `\w+`.

| Form | Beispiel | Was hilft |
| --- | --- | --- |
| Eine wiederholte Gruppe innerhalb einer anderen | `(a+)+` | Nur einmal wiederholen: `(a+)`. Behalte die Klammern, wenn die Ersetzung `$1` verwendet |
| Zwei Platzhalter direkt hintereinander | `\s*\w*` | Einen davon entfernen |
| Drei oder mehr Platzhalter, auch mit Text dazwischen | `<b>.*<i>.*<u>.*` | `[^<]*` statt `.*` schreiben, damit jeder Teil beim nächsten `<` aufhört |
| Mehr als 1.000 Zeichen | | Auf mehrere Skripte aufteilen |

<a id="older-scripts-and-messages"></a>

## Ältere Skripte und Nachrichten

- Skripte, die Marinara als unsicher eingestuft hat: Ältere Versionen haben manche importierten Skripte behalten, aber nie ausgeführt. Jetzt laufen sie, mit dem oben beschriebenen Zeitlimit. Schalte die aus, die du nicht willst.
- **Entfernen aus** bei älteren Importen: Skripte, die vor Einführung von **Entfernen aus** importiert wurden, verwenden **Gesamtem Ergebnis**. Entfernt eines davon zu viel, importiere es erneut oder stell es auf **Gefundenem Text** um.
- Ältere Nachrichten von dir: Bei manchen älteren Nachrichten sind die Änderungen durch Skripte mit **Nur Anzeige** und **Beides** bereits im gespeicherten Text enthalten. Diese Nachrichten werden so angezeigt, wie sie gespeichert wurden, damit ein Skript nicht zweimal angewendet wird.

## Verwandte Anleitungen

- [Makros](../prompts/macros.md)
- [Charaktere anlegen und bearbeiten](../characters/creating-and-editing-characters.md)
- [Aus SillyTavern importieren](../data/importing-from-sillytavern.md)
