# Nachrichten senden und streamen

Tippe eine Nachricht, sende sie und sieh zu, wie die Antwort erscheint. Hänge Dateien an, stoppe eine Antwort, versuche es erneut oder lies eine Fehlermeldung, wenn eine erscheint.

## Eine Nachricht senden

Bevor du anfängst: Dein Chat braucht ein Modell. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

1. Tipp in die Eingabeleiste unten im Chat.
2. Klick auf **Send** (Senden) oder drück <kbd>Enter</kbd>, wenn **Send on Enter** (Mit Enter senden) für diesen Chat-Modus an ist.

Deine Nachricht erscheint, dann streamt die Antwort herein. Pro Chat kann immer nur eine Antwort gleichzeitig entstehen. Während eine Antwort streamt, wird **Send** zur Stopp-Schaltfläche.

Wenn es nicht funktioniert hat: Ist für den Chat kein Modell eingestellt, schlägt die Antwort sofort fehl, mit dem Hinweis, dass keine Verbindung eingerichtet ist. Wähl eine in den [Chat Settings](chat-settings.md).

### Send on Enter

Du findest die Einstellung unter **Settings → General → Input & Editing**. Pro Chat-Modus gibt es einen Schalter. Es wird auf dem jeweiligen Gerät gespeichert. Auf dem Handy kann die Einstellung also anders sein als am Computer.

| Chat-Modus | Standard | Wenn aus |
| --- | --- | --- |
| Roleplay | Aus | <kbd>Strg</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> auf dem Mac) sendet. |
| Conversations | An | <kbd>Strg</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> auf dem Mac) sendet. |
| Game | An | <kbd>Strg</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> auf dem Mac) sendet. |

Bei Roleplay ist die Einstellung standardmäßig aus, weil Roleplay-Nachrichten oft lang sind und Zeilenumbrüche brauchen. Professor Mari hat einen eigenen Schalter, **Enter sends to Professor Mari** (Enter sendet an Professor Mari), unter **Settings → General → Search and Professor Mari settings**.

## Bilder und Dateien anhängen

1. Tipp auf die Plus-Schaltfläche in der Eingabeleiste. Das Menü öffnet sich am Computer über der Schaltfläche und am Telefon als Einblendung vom unteren Bildschirmrand.
2. Wähl **Attach files or photos** (Dateien oder Fotos anhängen) und dann eine Datei. Sie erscheint als kleiner Chip über dem Eingabefeld.
3. Sende wie gewohnt.

Du kannst ein Bild oder eine Datei auch ins Nachrichtenfeld einfügen oder darauf ziehen, ohne das Menü zu öffnen.

Marinara akzeptiert Bilder, PDF-Dateien und reine Textdateien (`.txt`, `.md`, `.markdown`, `.json`, `.jsonl`, `.csv`, `.log`, `.xml`, `.yaml`, `.yml`). Jede Datei darf höchstens 20 MB groß sein. Eine größere Datei oder einen nicht unterstützten Typ lehnt Marinara mit einem Hinweis ab.

Wenn du ein Bild zum Senden erstellen möchtest, siehe [Ein Bild generieren](#generate-a-picture).

Ein Bild sieht ein Modell nur, wenn es Bilder verarbeiten kann (Vision). Bei einem reinen Textmodell schalte **Image captioning** (Bildbeschreibung) unter **Chat Settings → Advanced Parameters** ein. Standardmäßig ist es aus. Marinara beschreibt dann jedes Bild mit einem Modell deiner Wahl in Textform und schickt diese Beschreibung statt des Bildes.

<a id="generate-a-picture"></a>

## Ein Bild generieren

Mit **Generate a picture** (Ein Bild generieren) im Abschnitt **Anhängen** des Plus-Menüs erstellst du ein Bild über deine Bildverbindung und hängst es an deine nächste Nachricht an. Auch `/photo` öffnet das Formular. Was du nach dem Befehl eingibst, dient als Beschreibung.

1. Beschreib das Bild unter **What it shows** (Was zu sehen ist). Die Beschreibung geht unverändert mit dem Stilprofil und dem Zeichenstil des Chats an das Bildmodell.
2. Optional: Markiere unter **Wer ist auf dem Bild** die Charaktere im Bild und **Me** (Ich) für deine Persona. Ihr Aussehen kommt zur Beschreibung hinzu.
3. Optional: Schalte **Write the prompt for me** (Prompt für mich schreiben) ein. Das Prompt-Modell des Chats erstellt dann aus deiner Beschreibung und dem Aussehen der ausgewählten Personen den Bild-Prompt. Es liest nur diese Angaben und keinen Chatverlauf. Die App merkt sich die Einstellung für alle Chats. Fehlt im Chat ein Prompt-Modell oder schlägt es fehl, nennt das Formular den Grund und es wird kein Bild erstellt.
4. Wähl unter **Shape** (Format) **Square** (Quadratisch), **Wide** (Breit) oder **Tall** (Hoch). Die Formate nutzen die Größen **Porträts**, **Hintergründe** und **Illustrationen** unter **Einstellungen → Bilder und Videos → Leinwände**, jeweils angepasst an das gewählte Format.
5. Klick auf **Generate** (Generieren). Ein Bild kann eine Minute dauern. Wenn **Bild- und Video-Prompts prüfen** unter **Einstellungen → Bilder und Videos → Allgemeine Generierungen** an ist, siehst du zuerst den Prompt und kannst ihn bearbeiten.
6. Wähle unter **How it's sent** (Wie es gesendet wird), wie das Modell das Bild einordnet. Bei **Sent in the chat** (Im Chat gesendet) liest es, dass du das Bild geschickt hast. Bei **Reference for the narrator** (Vorlage für den Erzähler) liest es, dass du das Bild als Vorlage außerhalb der Geschichte bereitstellst. In Conversation startet das Formular immer mit **Sent in the chat**, in Roleplay mit **Reference for the narrator**. Was das Bild zeigt, erfährt das Modell aus deiner Beschreibung.
7. Klick auf **Anhängen**. Das Bild erscheint wie eine angehängte Datei als Chip über dem Eingabefeld und wird mit deiner nächsten Nachricht gesendet.

Vor dem Anhängen öffnet **Bearbeiten** das Bild in der vollständigen Bildansicht. Dort kannst du es mit einem geänderten Prompt neu generieren oder einen Bereich durch Übermalen bearbeiten, falls deine Verbindung das unterstützt. **Anhängen** verwendet das Bild, das beim Schließen der Ansicht angezeigt wird. **Change description** (Beschreibung ändern) führt zum ersten Schritt zurück.

Alle Bilder, die du nicht anhängst, werden beim Schließen des Formulars gelöscht, auch wenn du den Chat wechselst oder die Seite neu lädst. So füllen verworfene Versuche die Chat-Galerie nicht. Das angehängte Bild bleibt in der Galerie.

Bei einem NovelAI-Bildmodell bekommt jede ausgewählte Person mit Bild-Tags eine eigene Figurenbeschreibung im Bild-Prompt. Wenn **Write the prompt for me** an ist, schreibt das Prompt-Modell auch diese Beschreibungen. In der Vorschau siehst du sie und sie werden mit dem bestätigten Prompt mitgesendet.

Ob die Avatare der Personen als Referenzbilder an das Bildmodell gehen, richtet sich nach der Einstellung des jeweiligen Chats: nach der Selfie-Einstellung in Conversation, der Einstellung von Illustrator in Roleplay und der eigenen Einstellung in Game. Ein [Charakterbogen](../characters/sprites.md#character-sheet) mit eingeschaltetem **Use as reference for illustrations** (als Referenz für Illustrationen verwenden) wird auch dann gesendet, wenn diese Einstellung aus ist. Eine Zeile unter dem Bild zeigt an, wenn Avatare oder Bögen als Referenz mitgesendet wurden.

Ein angehängtes Bild behält seine Verknüpfung zur Galerie. Klick in der gesendeten Nachricht darauf, um die Bildansicht zu öffnen. Dort siehst du den Prompt und kannst **Regenerate** (Neu generieren) wählen. Eine neue Version ersetzt das Bild in der Nachricht. Löschst du es aus der Galerie, verschwindet es auch aus der Nachricht.

Conversation verwendet wie bei Selfies die Bildverbindung des Chats. Roleplay verwendet die Bildverbindung des Illustrator-Agenten. Fehlt die jeweilige Verbindung, verwendet Marinara die Standard-Bildverbindung.

<a id="the-plus-menu"></a>

## Das Plus-Menü

Neben **Attach files or photos** und **Generate a picture** bietet das Plus-Menü die häufigsten [Slash-Befehle](slash-commands.md) zur Auswahl an. Du musst sie dir also nicht merken.

| Abschnitt | Conversation | Roleplay |
| --- | --- | --- |
| **Attach** | **Attach files or photos**, **Generate a picture** | **Attach files or photos**, **Generate a picture** |
| **Fun** | **Selfie**, **Video message**, **Games**, **Roll dice** | **Illustrate**, **Video clip**, **Roll dice**, **Random event**, **HTML panel** |
| **Reference** | **Link with @** | keine Einträge |
| **Chat** | **Status**, **Remind me**, **New scene**, **Messages**, **Peek prompt**, **Help** | **Guide the reply**, **Impersonate**, **Speak as**, **Text a character**, **New scene**, **Messages**, **Peek prompt**, **Help** |

- **Spiele**, **Random event**, **Prompt ansehen** und **Hilfe** laufen sofort, als hättest du `/games`, `/random`, `/prompt` oder `/help` eingegeben. Was du bereits getippt hast, bleibt im Eingabefeld. **Prompt ansehen** öffnet die [Prompt-Vorschau](peek-prompt.md).
- Die anderen Befehlseinträge öffnen ein Formular. Am Computer erscheint ein Fenster, am Telefon eine Einblendung vom unteren Bildschirmrand. Das Formular fragt die Angaben ab und zeigt unter **Same as typing** (Entspricht der Eingabe) den Befehl, den es ausführt. Die Hauptschaltfläche führt ihn so aus, als hättest du ihn eingegeben. Dein bisheriger Text bleibt im Feld.
  - **Videonachricht** fragt, wer zu sehen sein soll. Bei **Selfie** kannst du beliebig viele Charaktere aus dem Chat und **Me** für deine Persona auswählen. Wer zuerst ausgewählt ist, sendet das Selfie, die anderen sind darauf zu sehen. Das Formular fragt auch, was das Bild zeigen soll.
  - **Guide the reply** fragt, wer antwortet (oder ob **Anyone** antworten darf) und welche Richtung die Geschichte nehmen soll.
  - **Status** fragt nach dem Status und bei mehreren Charakteren im Chat auch nach dem Charakter.
  - **Roll dice** startet bei `1d20` und bietet Schaltflächen von d4 bis d100. Du kannst einen beliebigen Würfelausdruck wie `2d6+3` eingeben.
  - **Remind me** fragt, wie lange es bis zur Erinnerung dauern soll, in Stunden und Minuten oder über eine Schaltfläche wie **15 min**, und woran es dich erinnern soll.
  - **Verkörpern** in Roleplay öffnet ein Untermenü, siehe [Untermenüs](#submenus-and-more). **Write it as a draft** (Als Entwurf schreiben) setzt die Antwort zuerst zum Bearbeiten in dein Nachrichtenfeld. **Senden** schreibt und sendet sie sofort. Bei beiden kannst du eine Richtung vorgeben. **Impersonate prompt** (Impersonate-Prompt) zeigt die Anweisung, die Impersonate in diesem Chat nutzt. Du kannst sie ändern oder mit **Auf Standard zurücksetzen** wiederherstellen. Siehe [Geführte Generierung und Impersonate](guided-and-impersonate.md).
  - **Speak as** (Sprechen als) in Roleplay fragt, wer spricht und was gesagt werden soll. Im Eingabefeld angehängte Dateien gehen wie bei `/as` mit der Nachricht dieses Charakters raus. Lass die Nachricht leer und häng nichts an, damit der Charakter seine eigene Antwort schreibt.
  - **Text a character** (Charakter anschreiben) in Roleplay fragt, wem du schreibst, nach dem Text und, bei einer verknüpften Conversation, ob er an den verknüpften Chat oder an einen privaten Chat geht. Siehe [Einen Charakter aus der Story anschreiben](connected-chats.md#text-a-character-from-the-story).
  - **New scene** (Neue Szene) fragt, was passiert. Ohne Eingabe setzt die Szene das bisherige Gespräch fort. Wie `/scene` zweigt der Eintrag eine Roleplay-Szene vom Chat ab.
  - **HTML panel** (HTML-Panel) in Roleplay fragt, was das Panel zeigen soll. Es gibt vier Vorlagen für den Einstieg: **Karte**, **Brief**, **Notice board** (Pinnwand) und **Charakterbogen**. Das Panel wird als statisches Bild ohne Skripte dargestellt und ist deshalb nicht interaktiv.
  - **Nachrichten** ist ein Untermenü mit **Hide messages** (Nachrichten ausblenden), **Unhide messages** (Nachrichten wieder einblenden) und **Go to message** (Zur Nachricht springen). Bei den ersten beiden gibst du eine Nachricht oder die erste und letzte Nachricht eines Bereichs an. Die Zählung beginnt bei der ersten Nachricht im Chat. In Roleplay lässt sich beides auch auf einen einzelnen Charakter beschränken. Bei **Go to message** gibst du eine Nummer ein und der Chat scrollt zu dieser Nachricht.
  - **Illustrieren** kann einen Nachrichtenbereich als Vorlage nutzen, etwa 4 bis 9. Gib an, was auf dem Bild zu sehen sein soll. Wähle beliebig viele Beteiligte aus den Charakteren im Chat und **Me** oder lass offen, wer darin vorkommt, damit die Szene es bestimmt. Lass den Bereich leer, um die letzten Nachrichten zu verwenden.
  - Fehlt eine Angabe, etwa der Text einer Erinnerung, zeigt das Formular den Hinweis direkt am Feld an und führt den Befehl nicht aus.
  - Wenn du ein Formular schließt, bleiben deine Eingaben für diesen Chat erhalten, bis du den Befehl ausführst.
  - Solange noch eine Antwort generiert wird, kannst du die Schaltfläche des Formulars nicht nutzen. Sie wird erst nach Abschluss der Antwort wieder verfügbar.
  - Haben zwei Charaktere denselben Namen, lässt sich keiner davon auswählen, weil der Befehl sie nicht unterscheiden kann. Das gilt auch, wenn der Befehl einen Namen als jemand anderen liest, etwa Me bei **Selfie**. **Illustrieren** schreibt die Beteiligten als Liste. Deshalb lassen sich Namen mit Komma oder Anführungszeichen dort nicht auswählen. Auch **Me** lässt sich dort nicht auswählen, wenn ein Charakter so heißt wie deine Persona. Ein solcher Name mit Komma oder Anführungszeichen kann in **Selfie** als Absender dienen, aber nicht in der Liste der übrigen Beteiligten stehen. Das Formular weist darauf hin und fordert dich auf, den Namen zuerst auszuwählen. **Illustrieren** lehnt außerdem Namen mit mehr als 100 Zeichen ab.
- **Link with @** gibt wie beim Tippen von `@` ein `@` ein und öffnet die Liste der Charaktere im Chat.

<a id="submenus-and-more"></a>

### Untermenüs und More

Ein Eintrag mit einem Pfeil wie **Verkörpern** oder **Nachrichten** öffnet seine Optionen im selben Menü. Es bleibt geöffnet. Ganz oben steht ein Zurück-Eintrag, der das aktuelle Untermenü nennt. Mit <kbd>Right arrow</kbd> öffnest du ein Untermenü. Mit <kbd>Left arrow</kbd> oder <kbd>Escape</kbd> gehst du zurück. Auf der obersten Ebene schließt <kbd>Escape</kbd> das Menü.

Der letzte Eintrag **Mehr** öffnet eine Liste aller Befehlseinträge. Jeder hat eine Stecknadel. Anfangs sind alle Einträge angeheftet und stehen auf der obersten Ebene. Klick auf die Stecknadel eines Eintrags (**Move … to More**), um ihn von der obersten Ebene zu entfernen. Er bleibt in **Mehr**. Mit **Keep … in the menu** heftest du ihn wieder an. Zieh angeheftete Einträge am Griff in die gewünschte Reihenfolge oder setz den Fokus auf den Griff und drück <kbd>Alt</kbd> + <kbd>Up</kbd> oder <kbd>Down</kbd>.

Roleplay und Conversation merken sich ihre angehefteten Einträge getrennt. Sie werden mit deinen Einstellungen gespeichert, damit du auf all deinen Geräten dasselbe Menü siehst.

Ein Eintrag erscheint nur, wenn der Chat den Befehl nutzen kann. **Generate a picture**, **Selfie**, **Video message**, **Illustrate** und **Video clip** brauchen den Illustrator-Agenten.

Mit den Pfeiltasten gehst du durchs Menü und mit <kbd>Enter</kbd> wählst du einen Eintrag. <kbd>Escape</kbd> schließt das Menü. Am Telefon ziehst du die Einblendung nach unten oder tippst daneben, um sie zu schließen.

## Ein Galerie-Bild in einer Nachricht anzeigen

Anhänge sind dafür da, dass das Modell sie sieht. Ein Galerie-Link zeigt dir ein Bild direkt im Nachrichtentext. Nachrichten verstehen Markdown-Bildsyntax, und Marinara löst `card://`-Links zu Galerie-Dateien auf:

```text
![a caption](card://characters/<character-id>/gallery/<filename>.png)
```

In Conversation und Roleplay kann die **Gallery** (Galerie) des Chats einen solchen Link für dich einfügen: Tipp etwas in ihr Suchfeld und klick in den Ergebnissen auf ein Bild. Du kannst ihn auch selbst in Nachrichten, Begrüßungen und Beispieldialoge einfügen.

Für die eigene Galerie eines Charakters nimm die portable Form `card://self/gallery/<filename>`. Sie funktioniert auch nach Export und Import des Charakters weiter. Die Schaltfläche **Copy image reference** (Bildverweis kopieren) der Galerie erzeugt sie. Siehe [Charaktergalerien](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings).

## Die Antwort streamen

Beim Streaming erscheint die Antwort Wort für Wort statt auf einmal. Diese Einstellungen liegen unter **Settings → General → Responses**.

| Einstellung | Standard | Funktion |
| --- | --- | --- |
| **Stream responses** (Streaming aktivieren) | An | Zeigt die Antwort, während sie geschrieben wird. Ist es aus, erscheint die ganze Antwort, sobald das Modell fertig ist. |
| **Streaming speed** (Streaming-Geschwindigkeit) | 50 | Regler von 1 bis 100. Ein niedrigerer Wert ergibt einen langsameren Schreibmaschinen-Effekt. Wie schnell das Modell schreibt, ändert er nicht. |
| **Trim incomplete sentences from the response** (unvollständige Sätze aus der Antwort entfernen) | Aus | Entfernt einen unvollständigen letzten Satz, bevor die Antwort gespeichert wird. Vollständige Antworten und befehlsartige Schlusszeilen bleiben, wie sie sind. |

## Tipp- und Fortschrittsanzeigen

Bevor das erste Wort eintrifft, siehst du den Namen des Charakters mit drei animierten Punkten. In einem Gruppenchat erscheint der Name jedes antwortenden Charakters. Während der Server den Prompt vorbereitet, läuft eine Fortschrittszeile durch diese Beschriftungen. Manche Schritte laufen nur, wenn der Chat die jeweilige Funktion nutzt – du siehst also womöglich nicht alle.

- **Preparing context...**
- **Building prompt...**
- **Scanning lorebooks...**
- **Recalling memories...**
- **Running agents...**
- **Retrieving knowledge...**
- **Generating...**

Steht der Status eines Charakters auf beschäftigt oder abwesend, erscheint statt der Punkte eine Warteanzeige. Die Antwort startet, sobald der Charakter verfügbar ist.

Ein Dienst kann eine Anfrage ablehnen, weil du in kurzer Zeit zu viele geschickt hast. Marinara wartet dann und versucht es erneut, bis zu 6-mal. Währenddessen zählt eine Zeile neben den Punkten die Sekunden herunter und nennt den nächsten Versuch, zum Beispiel **Rate limited. Retrying in 12s (3/6)…**. Hat dein Konto ein Limit bei **Requests per minute** (Anfragen pro Minute), kann dort auch **Pacing requests. Continuing in 4s…** stehen. Du kannst die Antwort auch während der Wartezeit stoppen.

## Das Thinking des Modells ansehen

Manche Modelle geben eine verborgene Gedankenspur zurück, „Thinking“ genannt. Hat eine Antwort eine, erscheint an der Nachricht ein Gehirn-Symbol, **View model thoughts** (Gedanken des Modells anzeigen). Klick darauf, um die Gedanken zu lesen.

Damit das funktioniert, muss das Modell seine Gedanken auch zurückgeben. Manche Modelle verpacken sie in einfache Text-Tags. Setz für diese Modelle **Thinking Tags** in den Generierungseinstellungen, damit Marinara die Gedanken von der Antwort trennen kann. Siehe [Generierungsparameter](../prompts/generation-parameters.md).

## Eine Antwort stoppen

Klick auf die Stopp-Schaltfläche – das ist die Schaltfläche **Senden**, solange eine Antwort streamt. Bereits angezeigter Text bleibt in der Regel erhalten. Ein absichtlicher Stopp zeigt nie einen Fehler.

<a id="retry-without-retyping"></a>

## Erneut versuchen, ohne neu zu tippen

Ist die letzte Nachricht von dir und hat die KI nie geantwortet, lass das Eingabefeld leer und klick auf **Send** (oder drück <kbd>Enter</kbd>). Marinara startet eine neue Antwort und legt keine doppelte Nachricht an. In Conversation zeigt die Schaltfläche in diesem Zustand einen kreisförmigen Pfeil. Steht ein Entwurf im Feld, schickt **Send** stattdessen den Entwurf ab.

In Roleplay startet ein leeres **Send** auch dann eine komplett neue Antwort, wenn die KI schon geantwortet hat. Es ergänzt die vorherige Antwort nicht. Um die vorherige Antwort zu verlängern, nimm `/continue`. Siehe [Aktionen für Nachrichten](messages.md).

## Wenn ein Fehler bei der Generierung erscheint

Bei einer fehlgeschlagenen Antwort erscheint oben am Bildschirm für etwa 15 Sekunden ein Toast (eine kurze Einblendung). Du kannst seinen Text kopieren. Manche Fehler formuliert Marinara in einen nächsten Schritt um:

| Ursache | Was der Toast dir sagt |
| --- | --- |
| Das Modell lehnt einen Parameter ab, den es nicht unterstützt | Öffne **Chat Settings → Advanced Parameters** und schalte **Send** für diesen Parameter aus. |
| Das Modell verlangt einen Parameter, der aus ist | Schalte **Send** an derselben Stelle wieder ein. |
| Die Antwort kam leer zurück | Sende deine Nachricht noch einmal. |
| Es entsteht bereits eine Antwort | Warte oder stopp sie mit der Stopp-Schaltfläche. |
| Es ist keine Verbindung eingerichtet | Richte eine für den Chat ein. |

Tritt ein Fehler immer wieder auf, siehe [Fehlerbehebung](../TROUBLESHOOTING.md).

## Langsame Verbindungen und Tabs auf dem Handy

Eine lange Antwort kann eine Weile dauern. Du kannst sie jederzeit stoppen. Auf dem Handy pausiert der Browser einen Chat-Tab womöglich, wenn du zu etwas anderem wechselst. Streamte gerade eine Antwort, zeigt Marinara **Finishing in background...** und prüft dann, ob die Antwort auf dem Server fertig geworden ist. Ist sie nicht aufgetaucht, lade den Chat kurz darauf neu. Ist die Antwort fehlgeschlagen, während du weg warst, nennt dir die Fehlermeldung den Grund.

## Verwandte Anleitungen

- [Nachrichtenaktionen: Bearbeiten, Löschen, Swipe, neu generieren](messages.md): was du mit einer bereits gesendeten Nachricht tun kannst.
- [Slash-Befehle – Referenz](slash-commands.md): alle Befehle des Plus-Menüs und weitere.
- [Charakter- und Persona-Galerien](../characters/galleries.md): Bilder, die du in Nachrichten anzeigen kannst.
- [Fehlerbehebung für Marinara Engine](../TROUBLESHOOTING.md): Abhilfe bei Fehlern, die immer wieder auftreten.
