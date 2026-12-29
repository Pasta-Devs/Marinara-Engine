# Szenen-Hintergründe und die Gallery

KI-generierte Szenen-Hintergründe sind Hintergrundbilder, die Marinara Engine aus der **Galerie** heraus für deine aktuelle Szene erstellt. Erstelle eines, wenn der Chat noch kein Bild für einen neuen Ort hat. In der Galerie kannst du auch jedes Chat-Bild neu zeichnen oder prüfen. Die Bibliothek selbst hochgeladener Bilder, aus der du von Hand auswählst, beschreibt [Chat-Hintergründe](../appearance/chat-backgrounds.md). Den Agenten, der in jedem Zug einen Hintergrund auswählt, beschreibt [Roleplay-Hintergründe](../roleplay/backgrounds.md).

## Wo Szenen-Hintergründe funktionieren

Szenen-Hintergründe gibt es in den Modi Roleplay und Game. Im Modus Conversation stehen sie nicht zur Verfügung, deshalb hat die Gallery dort keine Schaltfläche **Background**.

Bevor du loslegst: Du brauchst ein Bildmodell. Richte zuerst eines ein, falls noch nicht geschehen. Siehe [Anbieter für Bildgenerierung und Einrichtung](image-providers.md).

<a id="generating-and-applying-a-background-from-the-gallery"></a>

## Hintergrund aus der Gallery generieren und anwenden

Die **Gallery** enthält die Bilder und Videos eines Chats. Sie ist ein Abschnitt von **Chat Settings** (Chat-Einstellungen). Am Computer kannst du sie in ein eigenes Fenster auslagern (siehe [Einen Abschnitt in ein eigenes Fenster auslagern](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)). Mit ihrer Schaltfläche **Background** (Hintergrund) erstellst du ein Hintergrundbild für die aktuelle Szene.

In Roleplay erscheint die Schaltfläche **Hintergrund**, sobald der Agent **Illustrator** installiert ist. Du musst ihn weder dem Chat hinzufügen noch Agenten aktivieren. Wie **Illustrieren** führt die Schaltfläche **Hintergrund** den Illustrator einmal aus und startet keine automatischen Läufe.

So generierst du einen Hintergrund:

1. Öffne den Abschnitt **Gallery** in **Chat Settings**.
2. Klick auf die Schaltfläche **Background**.
3. Während das Bild entsteht, wechselt die Beschriftung auf **Generating...**.
4. Eine Statusmeldung lautet: „Illustrator generiert ein Hintergrundbild für diese Szene.“
5. Ist es fertig, wird das neue Bild deiner Hintergrundbibliothek hinzugefügt und sofort auf die aktuelle Szene angewendet.

Als Vorlage dient die aktuelle Szene. In einem Spiel fließen Genre, Setting, Ort, Wetter und Tageszeit mit ein. Generierte Hintergründe nutzen die Leinwandgröße **Backgrounds**, standardmäßig 1280 mal 720 Pixel. Ändern lässt sich diese Größe unter **Settings** (Einstellungen), dann **Images & Video**, dann **Canvases**.

Falls es nicht geklappt hat: Findet Marinara kein Bildmodell, das es nutzen kann, bricht der Schritt in Roleplay mit dieser Meldung ab:

```
No image model is set for Illustrator or as the Images default in the Connections sidebar.
```

Marinara nutzt zuerst das eigene **Image model** (Bildmodell) des Chats, dann das des Agenten **Illustrator**, dann die Aufgabe **Bilder**. Zur Abhilfe setzt du im Tab **Aufgaben** des Panels **Verbindungen** die Aufgabe **Bilder**, oder du gibst dem Agenten **Illustrator** ein eigenes Bildmodell. Ein Spiel nutzt die Aufgabe **Bilder** hier nicht: Schalte in den **Chat Settings** des Spiels **Game Illustrator** ein und wähle dort sein **Image model**.

<a id="the-gallery-section"></a>

## Der Gallery-Abschnitt

Die **Gallery** hat zwei Tabs: **Images** und **Videos**. Jeder Tab zeigt an, wie viele Einträge er enthält. Der Tab **Videos** enthält in Roleplay- und Game-Chats die Szenenvideos und in Conversation-Chats die Videonachrichten.

Diese Chat-Galerie unterscheidet sich von der Galerie auf einer Charakter- oder Personakarte, die Bilder dauerhaft bei der Karte aufbewahrt. Siehe [Charakter- und Persona-Galerien](../characters/galleries.md).

Oben im Abschnitt erscheinen Schaltflächen jeweils nur dann, wenn die passende Funktion für den Chat infrage kommt:

- **Illustrate**: startet den Agenten Illustrator für ein einzelnes Szenenbild. Siehe [Illustrator-Agent](illustrator-agent.md).
- **Selfie**: erzeugt ein Selfie eines Charakters im Modus Conversation.
- **Background**: generiert einen Szenen-Hintergrund und wendet ihn an, wie oben beschrieben.
- **Video**: macht aus der neuesten Illustration ein Szenenvideo. Im Modus Conversation schickt es stattdessen eine Videonachricht von einem Charakter; siehe [Videonachrichten](../conversation/selfies.md#video-messages).
- **Create storyboard**: erzeugt Keyframes für den letzten Game-Mode-Zug oder eine abgeschlossene Roleplay-Episode, sofern Storyboard aktiv ist.
- **View storyboard**: öffnet das neueste Game-Mode-Storyboard.

Unter den Schaltflächen liegt ein Suchfeld für Chat-, Charakter-, Persona- und Sprite-Bilder. Klick auf einen Treffer, um ihn in deine Nachricht einzufügen. Auf dem Tab **Images** (Bilder) liegt die Ablagefläche **Upload Images** (Bilder hochladen). Zieh Bilder darauf, um eigene Motive in die Gallery dieses Chats zu legen.

### Aktionen pro Bild

Zeig mit dem Mauszeiger auf ein Bild im Tab **Images** oder tipp es auf dem Handy an, um seine Aktionen zu sehen:

- Bild in voller Größe öffnen (**Open gallery image**).
- **An den Chat anheften**: heftet das Bild als schwebendes Bild an den Chat. Zieh es, um es zu verschieben, und nutze den Griff an seiner Ecke, um die Größe zu ändern. Das angeheftete Bild behält seine Position und Größe, wenn du die Seite in diesem Browser neu lädst. Die Schloss-Schaltfläche neben der Schaltfläche zum Schließen verhindert, dass das Bild verschoben oder seine Größe geändert wird, bis du es entsperrst.
- **Download image**: speichert das Bild auf deinem Gerät.
- **Animate illustration**: macht aus dem Bild ein Szenenvideo.
- **Copy prompt**: kopiert den gespeicherten Bild-Prompt. Hat das Bild keinen gespeicherten Prompt, steht dort **No prompt saved**, und die Aktion ist deaktiviert.
- **Delete gallery image**: löscht das Bild nach einer Rückfrage.

<a id="regenerating-an-image"></a>

### Ein Bild neu generieren

Du kannst ein generiertes Bild neu erstellen, ohne die Antwort neu zu generieren, zu der es gehört. Das klappt bei Bildern in der Gallery des Chats, die einen gespeicherten Prompt haben, etwa Illustrationen, Selfies und Storyboard-Frames.

1. Öffne das Bild in voller Größe, aus der Gallery oder aus der Nachricht, in der es steht.
2. Klick auf **Regenerate image** (Bild neu generieren, die Schaltfläche mit dem Kreispfeil oben rechts am Bild).
3. Ändere, was du willst, in den Feldern unter dem Bild: **Prompt**, **Negative prompt** (negativer Prompt), ein Feld für jeden Charakter unter **Character prompts** (Charakter-Prompts), falls das Bild welche hatte, und das Bildmodell.
4. Klick auf **Generate image** (Bild generieren) oder auf **Cancel** (Abbrechen), um das Bild so zu lassen, wie es ist.

Das neue Bild wird zur ausgewählten Version in der Nachricht. Frühere Ergebnisse bleiben zusammen in einer Gallery-Kachel, die die Anzahl der Versionen anzeigt. Jede Version behält ihren gespeicherten Prompt, negativen Prompt und die übrigen gespeicherten Angaben zur Generierung. Referenzbilder werden erneut aus den aktuellen Avataren der Charaktere geschickt, gefolgt von den Bildern der Lorebook-Einträge, mit denen das Bild zuerst gezeichnet wurde. Stability AI, Arli AI, SD Web UI und Draw Things bekommen keine Bilder aus Einträgen. Manche älteren Bilder haben ihren negativen Prompt und ihre Charakter-Prompts nicht gespeichert; der Editor weist dann darauf hin.

### Bildversionen

Öffne ein Bild mit mehreren Versionen, um eine davon auszuwählen. In einer Gallery wechselst du mit den Pfeilen nach links und rechts, den entsprechenden Pfeiltasten und horizontalen Wischgesten zwischen den Kacheln. Öffnest du ein Bild aus einer Chat-Nachricht, bleibst du im Stapel dieses Bildes. Mit den Bedienelementen nach oben und unten, den entsprechenden Pfeiltasten und vertikalen Wischgesten auf dem Bild wechselst du zwischen den Versionen im aktuellen Stapel. Zoome vor dem Navigieren heraus. Wenn du im Prompt scrollst, wechselt die Version nicht.

Klick auf das Bild, die Prompt-Kopfzeile oder die Schaltfläche zum Einklappen, um mit den Pfeiltasten nach oben und unten zwischen Versionen zu wechseln. Klick auf den Prompt-Text oder eine Kopierschaltfläche, um mit diesen Tasten stattdessen zu scrollen. Die Bedienelemente für Versionen bleiben auch beim Neugenerieren oder Bearbeiten sichtbar. Übernimm oder entferne eine aufgemalte Maske, bevor du die Version wechselst. Während der Generierung sind die Bedienelemente gesperrt.

Die ausgewählte Version wird gespeichert und im Chat angezeigt, auch nach dem Neuladen. Wenn du eine ältere Version neu generierst oder bearbeitest, wird das neue Ergebnis demselben Stapel hinzugefügt. Auch die späteren Versionen bleiben erhalten. Ein verzweigter Chat hat seine eigene Auswahl.

Ist **Save generated images to character galleries** (erzeugte Bilder in Charaktergalerien speichern) eingeschaltet, behalten Neugenerierungen und Bearbeitungen die Charakter- und Persona-Galerien des ursprünglichen Bildes als Ziel. Auch diese Galerien fassen die Versionen zusammen. Jede Galerie speichert ihre eigene ausgewählte Version, das Blättern dort ändert also nicht das im Chat ausgewählte Bild. Galerieeinträge teilen sich die gespeicherten Bilddateien und legen keine zusätzlichen Kopien an. Beim Öffnen einer Galerie werden außerdem fehlende Versionen aus älteren Chat-Stapeln wiederhergestellt, wenn ihr ursprünglicher Galerieeintrag noch auf den Quell-Chat verweist. Versionen, die du aus einer bereits zusammengefassten Galerie gelöscht hast, bleiben gelöscht.

Klick in der Gallery des Chats auf **Galeriebild löschen** auf der Kachel oder auf die Schaltfläche zum Löschen in der Bildansicht, um auszuwählen, was entfernt werden soll:

- **Diese Version löschen** entfernt die angezeigte Version. War sie ausgewählt, wird die neueste verbleibende Version angezeigt.
- **Andere Versionen löschen** behält die angezeigte Version und entfernt alle anderen.
- **Gesamten Stapel löschen** entfernt alle Versionen und ihre Bildanhänge aus dem Chat.

Diese Optionen löschen die gespeicherten Versionen endgültig. Mit **Abbrechen** bleiben alle erhalten.

## Den Prompt vor dem Senden prüfen

Du kannst den Prompt kontrollieren und bearbeiten, bevor Marinara die Hintergrund-Anfrage an deinen Bilddienst schickt.

1. Öffne **Settings**, dann **Images & Video**, dann **Overall Generations**.
2. Schalte **Review image and video prompts** (Bild- und Video-Prompts prüfen) ein.

Ist die Einstellung aktiv, öffnet sich vor jeder Anfrage das Fenster **Review Image Prompt**. Sein Hilfetext lautet: „Edit the prompt below before Marinara sends the image request to your provider.“

In diesem Fenster kannst du:

- den Prompt-Text und den negativen Prompt bearbeiten.
- Bildart und Größe sehen, dazu eine laufende Zeichenzählung.
- auf **Cancel** klicken, um abzubrechen, oder auf **Generate**, um zu senden.

Ist eines der Prompt-Felder leer, bleibt **Generate** deaktiviert, und dieser Hinweis erscheint: „Every image request needs a prompt.“ Der eingetippte Text geht exakt so raus, wie du ihn schreibst.

## Gespeicherte Hintergründe verwalten

Jeder generierte Szenen-Hintergrund landet in deiner Hintergrund-Bibliothek. Dorthin kannst du auch eigene Bilder legen. Hochgeladene Hintergründe dürfen JPG, PNG, GIF, WebP und AVIF sein, jeweils bis 20 MB.

Selbst hinzugefügte Hintergründe lassen sich mit Tags (Schlagwörtern) versehen, umbenennen und löschen. Tags werden kleingeschrieben und dürfen Buchstaben, Zahlen, Leerzeichen, Bindestriche und Unterstriche enthalten, höchstens 40 Zeichen pro Tag. Mitgelieferte Hintergründe aus den Spiel-Assets stehen neben deinen eigenen, lassen sich aber weder umbenennen noch taggen oder löschen.

Verwaltet wird diese Bibliothek in den Darstellungseinstellungen; dort legst du auch einen Hintergrund pro Chat oder einen Standard fest. Die komplette Bibliothek, die Auswahl und **Background Blur** beschreibt [Chat-Hintergründe](../appearance/chat-backgrounds.md).

## Verwandte Anleitungen

- [Chat-Hintergründe](../appearance/chat-backgrounds.md): die Bibliothek hochgeladener Bilder, aus der du von Hand auswählst.
- [Roleplay-Hintergründe](../roleplay/backgrounds.md): der Agent, der in jedem Zug automatisch einen Hintergrund setzt.
- [Illustrator-Agent](illustrator-agent.md): Szenen-Illustrationen für die Modi Roleplay und Game.
- [Anbieter für Bildgenerierung und Einrichtung](image-providers.md): ein Bildmodell einrichten.
- [Szenenvideos generieren](scene-video.md): ein Bild aus der Gallery in ein Video verwandeln.
