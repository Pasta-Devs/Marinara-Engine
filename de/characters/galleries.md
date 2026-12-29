# Galerien für Charaktere und Personas

Der Bereich **Galerie** im Bereich **Bilder** der Editoren für Charaktere und Personas bewahrt Bilder und Videos auf, die an einem Charakter oder einer Persona hängen. So bleiben sie erhalten, auch wenn du Chats löschst. Nutze ihn für Referenzbögen, Outfit-Varianten und importierte Bildpakete. Außerdem kannst du mit KI neue Bilder erstellen und ein Galerie-Bild als eigenes Emoji oder als Sticker markieren.

## Die Galerie finden

Jeder Charakter und jede Persona hat eine eigene Galerie. Öffne den Charakter im Charakter-Editor oder die Persona im Persona-Editor und öffne den Bereich **Bilder**. Klick dann oben auf **Gallery**. Bei einem Charakter heißt die Galerie **Character gallery**, bei einer Persona **Persona gallery**. Beide funktionieren gleich.

Die Galerie hat zwei Unter-Tabs:

- **Bilder** enthält Bilder, die du hochlädst oder mit KI erstellst.
- **Videos** enthält Videos, die du hochlädst, dazu Szenenvideos und Clips von Videoanrufen, die zu diesem Charakter gehören.

Die eigene **Galerie** eines Chats unter **Chat-Einstellungen** ist eine andere Funktion. Sie enthält Szenenillustrationen und generierte Anhänge für genau diesen einen Chat. Kurzlebige Szenenbilder gehören dorthin, dauerhafte Bilder hierher. Siehe [Der Bereich Gallery](../media/scene-backgrounds.md#the-gallery-section).

### Bilder hinzufügen

1. Öffne **Images → Gallery** und wähle **Images**.
2. Zieh Bilddateien auf **Upload character images** (Charakterbilder hochladen) oder klick darauf, um Dateien auszuwählen. Bei einer Persona heißt das Feld **Upload persona images**.
3. Warte, bis der Upload abgeschlossen ist. Die neuen Bilder erscheinen im Raster.

Klick auf ein Bild, um es größer zu sehen. Jede Kachel hat ein Bedienelement zum Herunterladen und eines zum Löschen.

### Videos hinzufügen

1. Öffne **Images → Gallery** und wähle **Videos**.
2. Zieh Videodateien auf **Upload character videos** (Charaktervideos hochladen) oder klick darauf, um Dateien auszuwählen. Bei einer Persona heißt das Feld **Upload persona videos**.
3. Warte, bis der Upload abgeschlossen ist.

Unterstützt werden MP4, WebM und MOV. Die neuesten Videos stehen oben. Welche Szenenvideos und Clips bei welchem Charakter erscheinen, steht unter [Welche Videos aufgelistet werden](#which-videos-are-listed).

## Bilder mit KI erstellen

Über **Mit KI generieren** in der Galerie erstellst du über deine Verbindung zur Bildgenerierung neue Bilder für diesen Charakter oder diese Persona. Wähl unter **Typ**, was du erstellen möchtest:

| Typ                | Was du bekommst                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Charakterbogen** | Einen Referenzbogen, der genauso gespeichert wird wie im Abschnitt **Charakterbogen**.                                                      |
| **Hintergrund**    | Ein breites Bild eines Ortes, ausgehend vom Szenario der Karte. Es wird in der Galerie gespeichert und als Chat-Hintergrund gekennzeichnet. |
| **Sticker sheet**  | Ein Bild mit mehreren Stickern, das in einzelne Bilder mit je einem Sticker geschnitten wird.                                               |
| **Emoji sheet**    | Dasselbe, mit kleinen Gesichts-Emojis.                                                                                                      |

Bevor du anfängst: Füge eine Verbindung zur Bildgenerierung hinzu.

1. Öffne **Bilder → Galerie** und klick auf **Mit KI generieren**.
2. Wähle einen **Typ** und bearbeite den Prompt, wenn du ein anderes Aussehen oder einen anderen Ort möchtest.
3. Gib für einen Sticker- oder Emoji-Bogen die Namen unter **Stickers to draw** oder **Emoji to draw** ein, durch Kommas getrennt. Auf einen Bogen passen bis zu 16.
4. Sticker und Emoji lassen sich nach dem Avatar oder dem [Charakterbogen](sprites.md#character-sheet) zeichnen: Kreuz das Kästchen für das gewünschte Bild an.
5. Klick auf **Generieren**.
6. Klick auf **Save as background**, **Save stickers** oder **Save emoji** oder auf **Als Charakterbogen speichern**.

### Den Zuschnitt eines Bogens korrigieren

Nach dem Generieren eines Sticker- oder Emoji-Bogens wird jeder Sticker an seinem Umriss erkannt, sein grüner Hintergrund entfernt und er erscheint als eigene Kachel mit seinem Namen. Bei einem Modell, das transparente Bilder erzeugt (siehe [Transparente Hintergründe](../media/image-providers.md#transparent-backgrounds)), wird stattdessen ein transparenter Hintergrund angefordert; Grün dient nur als Ausweichlösung. Liefert das Modell einen transparenten Bogen, bleiben seine Kanten genau wie gezeichnet erhalten. Gespeicherte Sticker sind höchstens 512 mal 512 Pixel groß, Emojis höchstens 256 mal 256. Jedes Bild wird mit seinem Namen markiert.

- Klick auf eine Kachel, um sie zu behalten oder zu überspringen. Übersprungene Kacheln werden nicht gespeichert.
- Bearbeite den Namen unter einer Kachel, um sie umzubenennen.
- Klick bei einer Kachel auf **Recut with a box**, um auf dem gesamten Bogen einen Rahmen zu platzieren. Verschiebe den Rahmen, zieh an seinen Ecken oder zeichne einen neuen Rahmen um den Sticker. Klick dann auf **Use this box**.
- Klick auf **Add a sticker** oder **Add an emoji**, um einen übersehenen Sticker oder ein übersehenes Emoji auszuschneiden.
- Klick auf **Cut again**, um den Zuschnitt neu zu starten und deine Rahmen zu verwerfen.

### Den gesamten Prompt selbst schreiben

Der Prompt für das Bildmodell wird aus den Feldern im Dialogfenster zusammengesetzt. Wenn du ihn vollständig ändern möchtest, klick auf **Edit full prompt** – etwa, um Sticker von Dingen anzufordern, die der Charakter mag, statt nur vom Charakter selbst. Der Prompt wird genau so gesendet, wie du ihn schreibst. Änderungen an den anderen Feldern werden erst übernommen, wenn du auf **Rebuild** klickst. Dabei werden auch deine Bearbeitungen ersetzt. Klick auf die Schließen-Schaltfläche neben **Rebuild**, um zum zusammengesetzten Prompt zurückzukehren.

## Ein Galerie-Bild als eigenes Emoji oder Sticker markieren

<a id="manage-a-tagged-image"></a>

Jedes Galerie-Bild kann in Conversation-Chats als eigenes Emoji (ein kleines Bild mitten im Text, geschrieben als `:name:`) oder als Sticker (ein größeres Bild als eigener Block, geschrieben als `sticker:name:`) dienen. Klick auf die kleine Tag-Schaltfläche oben links im Bild (Tooltip **Als Emoji oder Sticker markieren**), dann auf **Emoji erstellen** oder **Sticker erstellen**. Die vollständigen Schritte, Namensregeln und Größenlimits findest du unter [Ein Galerie-Bild als Emoji oder Sticker markieren](../conversation/emoji-stickers-gifs.md#tag-a-gallery-image-as-an-emoji-or-sticker).

Ein in der Galerie markiertes Emoji oder Sticker gilt nur für genau diesen einen Charakter oder diese Persona, und zwar in Chats im Conversation mode, an denen sie beteiligt sind.

<a id="describe-pictures"></a>

## Bilder beschreiben

Jedes Galerie-Bild kann eine kurze Beschreibung dessen haben, was es zeigt. Conversation-Chats nutzen die Beschreibungen markierter Emojis und Sticker, um auszuwählen, welche angeboten werden (siehe [Emojis und Sticker beschreiben](../conversation/emoji-stickers-gifs.md#describe-emojis-and-stickers)). Eine Beschreibung wird mit dem Bild gespeichert und in einen Export als **Marinara native** aufgenommen.

- Um selbst eine zu schreiben, klick auf die Tag-Schaltfläche oben links im Bild und wähle **Add description** (Beschreibung hinzufügen) oder **Edit description** (Beschreibung bearbeiten), um sie zu ändern.
- Um die Beschreibungen von der KI schreiben zu lassen, klick auf **Select images** (Bilder auswählen), wähle die Bilder aus und klick dann auf **Describe with AI** (Mit KI beschreiben). Das Modell unter **Image reading** (Bildbeschreibungen) sieht sich jedes Bild an und schreibt eine kurze Beschreibung. Wenn einige schon eine haben, kannst du entweder nur die ohne Beschreibung oder alle erneut beschreiben lassen.

Bevor du anfängst: KI-Beschreibungen brauchen ein Modell, das Bilder lesen kann. Marinara nutzt das Modell unter **Image reading**, wenn du im Tab **Jobs** (Aufgaben) in **Connections** (Verbindungen) eines festgelegt hast, sonst das Modell deiner Agenten. Es werden bis zu 8 Bilder auf einmal gesendet, deshalb dauert eine große Auswahl einen Moment.

Die Galerie eines Chats bietet im Auswahlmodus ebenfalls **Describe with AI**.

<a id="reuse-a-gallery-image-in-messages-and-greetings"></a>

## Ein Galerie-Bild in Nachrichten und Begrüßungen wiederverwenden

Jedes Bild in der Galerie eines Charakters kann im Chattext erscheinen: in einer Begrüßung, einer Beispielnachricht oder einer Nachricht, die der Charakter sendet. Zeig auf ein Galerie-Bild und klick auf **Copy image reference** (das Link-Symbol). Dadurch wird ein Stück Markdown kopiert, das du überall einfügen kannst, wo der Charakter spricht:

```text
![sunset selfie](card://self/gallery/k3m2xq7.png)
```

`self` bezeichnet den Charakter, der diese Nachricht spricht. Wenn die Nachricht angezeigt wird, ersetzt Marinara `self` durch diesen Charakter und lädt das Bild aus seiner Galerie.

Es funktioniert:

- In **First message**, **Alternate greetings** und **Example dialogue** auf der Charakterkarte. Die Markdown-Vorschau des Felds zeigt das Bild schon beim Bearbeiten.
- In jeder Nachricht, die ein Charakter sendet, in Roleplay und im Conversation mode.
- In Gruppenchats. Bei einer Antwort mit mehreren Sprechern wird `self` für jeden Sprecher aufgelöst. Fehlt die Datei in der Galerie des Sprechers, prüft Marinara die anderen Charaktere im Chat, in der Reihenfolge des Chats. Haben zwei Charaktere denselben Dateinamen, gewinnt das eigene Bild des Sprechers.

Es funktioniert nicht:

- **In deinen eigenen Nachrichten**. Sie haben keinen sprechenden Charakter, deshalb erscheint ein Verweis mit `self` als defektes Bild. Willst du selbst ein Bild eines Charakters posten, tipp etwas in das Suchfeld der **Gallery** (Galerie) des Chats und klick auf das Bild. So entsteht die vollständige Form `card://characters/<id>/...`.
- **In Systemnachrichten**. Sie zeigen keine Markdown-Bilder, deshalb erscheint der Verweis als Text.
- **In Persona-Galerien**. Deine Nachrichten haben keinen Sprecher, verwende deshalb die Persona-Form `card://personas/<id>/gallery/<file>`.

Ein vollständiger Link enthält die interne ID des Charakters, und IDs werden beim Import eines Charakters neu erzeugt. Vollständige Links brechen deshalb bei allen, mit denen du den Charakter teilst. Die Form mit `self` enthält keine ID. Sie funktioniert auch nach einem Export und Import als **Marinara native**, weil der Export die Galerie-Bilder mit ihren Dateinamen enthält. Exporte als **Compatible PNG card** und **Compatible JSON** enthalten die Galerie nicht, sodass nach dem Teilen auf diesem Weg kein Galerie-Verweis funktionieren kann. Außerdem wandeln sie lokal gespeicherte Begrüßungsbilder wieder in ihre ursprünglichen Weblinks um. Nimm **Marinara native**, wenn ein Charakter Galerie-Bilder verwendet.

<a id="save-web-images-from-greetings"></a>

### Webbilder aus Begrüßungen speichern

Viele Karten zeigen in ihren Begrüßungen Bilder von anderen Websites, und solche Links können ins Leere laufen. Zeigen **First message** oder **Alternate greetings** Webbilder, hat der Bereich **Greetings & dialogue** die Schaltfläche **Save images locally** (Bilder lokal speichern).

1. Öffne den Bereich **Greetings & dialogue**.
2. Klick auf **Save images locally**. Marinara lädt die Bilder in die Galerie herunter und ersetzt jeden Link durch einen Verweis `card://self/gallery/...`.
3. Klick auf **Save** (Speichern), um die neuen Links zu behalten.

Heruntergeladen wird erst, wenn du auf die Schaltfläche klickst. Gespeichert werden nur PNG-, JPEG-, GIF- und WebP-Bilder bis 10 MB und 40 Megapixel. Links auf deinen eigenen Rechner oder dein Heimnetz werden abgelehnt. Ein Bild, das sich nicht speichern lässt, behält seinen Weblink, und ein Hinweis nennt den Grund.

**Restore web links** (Weblinks wiederherstellen) setzt die ursprünglichen Links wieder in die Begrüßungen ein. Die gespeicherten Kopien bleiben in der Galerie, bis du sie löschst. Bilder aus Lorebooks sind davon nicht erfasst.

<a id="which-videos-are-listed"></a>

## Welche Videos aufgelistet werden

Der Unter-Tab **Videos** listet Szenenvideos auf, die in Chats mit diesem Charakter erzeugt wurden, sowie Clips von Videoanrufen. In welchen Galerien ein Video erscheint, hängt davon ab, woher es stammt:

- Eine Videonachricht in einem Conversation-Chat erscheint bei den Charakteren, die sie zeigt: beim Charakter, der sie geschickt hat, und bei allen, die sie namentlich nennt. Ein Vorname genügt, wenn ihn niemand sonst im Chat trägt und er großgeschrieben ist. Bittet der Text um ein Gruppenfoto oder Gruppen-Selfie, gehören alle im Chat dazu. Namen in Anführungszeichen zählen nicht.
- Die Galerie deiner Persona listet einen Clip nur, wenn er deine Persona nennt.
- Ältere Videos und Videos aus Roleplay- und Game-Chats erscheinen bei jedem Charakter und bei der Persona ihres Chats.

## Verwandte Anleitungen

- [Charaktere anlegen und bearbeiten](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Eigene Emojis, Sticker und GIFs](../conversation/emoji-stickers-gifs.md)
- [Szenen-Hintergründe und die Gallery](../media/scene-backgrounds.md)
