# Selfies

Ein Selfie ist ein Bild, das ein Charakter von sich selbst erzeugt und in einen Conversation-Chat sendet, wie ein Foto in einer Messenger-App. Diese Anleitung zeigt, wie du Selfies aktivierst, ihr Aussehen festlegst, von Hand eines anforderst und wie Videonachrichten funktionieren.

Selfies kommen aus dem optionalen Paket **Illustrator** und nutzen die Bildgenerierung. Jedes Selfie ist eine Bildanfrage an den Dienst, den du wählst, deshalb bleiben sie aus, bis du sie einschaltest. Sie unterscheiden sich von den Szenenbildern in Roleplay und Game Mode.

## Selfies aktivieren

Bevor du anfängst: Installiere **Illustrator** unter **Agents → Agent Organizer** und füge ein Bild-Konto hinzu, also ein Konto bei einem Dienst, der Bilder erzeugt (siehe [Anbieter für Bildgenerierung und deren Einrichtung](../media/image-providers.md)).

1. Öffne einen Conversation-Chat und dann die **Chat Settings**.
2. Suche den Bereich **Agents** und öffne **Illustrator Settings**.
3. Schalte **Generated Selfies** an. Darunter erscheinen die Selfie-Einstellungen.
4. Wähle unter **Selfie model** ein Bild-Konto, oder lass das Feld leer, um dein Standard-Bildmodell zu nutzen (**Connections → Jobs**).

Wenn du **Generated Selfies** einschaltest, schaltest du auch den Hauptschalter **Commands** für den Chat ein.

Charaktere senden Selfies erst, wenn es ein Bildmodell gibt: **Selfie model** oder dein Standard-Bildmodell. Fehlen beide, zeigen die Einstellungen „Choose a Selfie Provider to let characters generate selfie images.“

Wenn es nicht funktioniert hat: **Illustrator Settings** erscheint nur, wenn Illustrator installiert ist. Außerdem muss der Befehl **Selfies** an sein (siehe [Wählen, welche Commands ein Charakter nutzen darf](getting-started.md#choose-which-commands-a-character-can-use)).

## Selfie-Einstellungen

Alle liegen in den **Illustrator Settings** und gelten nur für den aktuellen Chat.

- **Selfie model**: das Bild-Konto, das das Bild zeichnet. Standard ist **Default Images model**: dein Standard-Bildmodell aus **Connections → Jobs**. Das Feld nennt das Modell, das es verwenden wird. Gibt es kein Standard-Bildmodell, steht dort **None (no default Images model)**.
- **Prompt Model**: das Textmodell, das die Bildbeschreibung schreibt. Standard ist **Agent default** (Agent-Standard): das eigene Modell des Illustrators, sonst dein Agents-Modell, sonst das Modell des Chats. Das Feld nennt das Modell, das es verwenden wird.
- **Image Style**: ein gespeicherter Satz von Kunststil-Wörtern, etwa „anime“. Standard ist der Standardstil aus den Style Profiles unter Advanced settings. Siehe [Stilprofile für Bilder](../media/style-profiles.md).
- **Images Per Generation**: wie viele Varianten pro Illustration oder Selfie entstehen.
- **Resolution**: die Bildgröße. Sie erscheint, sobald Selfies ein Bildmodell haben. Standard ist 896x1152.
- **Send Avatar References**: sendet den Avatar oder das Sprite des Charakters als Referenzbild. Standardmäßig aus. Es funktioniert nur, wenn der Bilddienst Referenzbilder akzeptiert.
- **Attach Card Appearance**: fügt dem Prompt den Text **Appearance** der Karte jedes genannten Charakters hinzu. Standardmäßig aus.

Die Optionen für **Resolution** sind 512x512, 512x768, 768x768, 768x1024, 896x1152 und 1024x1024. 896x1152 ist ein hohes Porträtformat, das zu den meisten Selfies passt.

**Send Avatar References** und **Attach Card Appearance** bieten jeweils **Off**, **Images only**, **Videos only** und **Images and videos**.

Wenn eine Karte oder Persona **Bild-Tags** verwendet (im Editor im Tab **Bild-Tags** unter **Aussehen**, mit angehaktem **Für Bild-Prompts verwenden**), sendet Marinara diese statt der Prosa aus **Aussehen**. Eine im Chat aktive Alternative für Aussehen verwendet ihre eigenen Tags oder ihre Prosa. Nutze das, wenn **Aussehen** für die Geschichte und nicht für Bilder geschrieben ist. Ist **Attach Card Appearance** an und zeigt das Selfie nur einen Charakter, kommen dessen **Negative tags** in den negativen Prompt. Ein Gruppen-Selfie lässt sie weg.

Ein Selfie, das ein Charakter in einer Antwort schickt, enthält außerdem die Bilder unter **Referenzbilder** der Lorebook-Einträge, die für diese Antwort aktiv sind, sofern der Bilddienst Referenzbilder annimmt. Dafür gibt es keine Einstellung zum Einschalten. Stability AI, Arli AI, SD Web UI und Draw Things bekommen keine, weil sie das Bild des Eintrags als Ausgangsbild für das Selfie verwenden würden. Ein Selfie, das du von Hand anforderst, sendet keine.

<a id="ask-for-a-selfie-by-hand"></a>

## Ein Selfie von Hand anfordern

Tippe `/selfie` ins Nachrichtenfeld oder klicke in der **Gallery** des Chats auf **Selfie**. Jedes Selfie verwendet **Selfie model** und kostet eine Bildanfrage.

1. Tippe `/selfie`, dann wer zu sehen sein soll und was das Bild zeigen soll.
   - `/selfie at the beach`: der erste Charakter im Chat am Strand.
   - `/selfie Emma at the beach`: der Charakter Emma. Ein Vorname reicht, wenn nur ein Charakter ihn trägt. Gib sonst den vollständigen Namen ein.
   - `/selfie me in the rain`: deine Persona. `myself` und der Name deiner Persona funktionieren ebenfalls.
   - `/selfie Emma with="James, me" at the beach`: ein Gruppen-Selfie. Emma macht es, und James und du seid darauf zu sehen. `with=` steht nach dem Namen und nimmt bis zu 6 Beteiligte auf. Verwende für jede Person einen vollständigen Namen, einen Vornamen, den nur ein Charakter hat, oder `me`.
2. Klicke auf **Send** oder drücke <kbd>Enter</kbd>, wenn **Send on Enter** in deinem Chatmodus aktiv ist. Wenn das Befehlsmenü noch offen ist, drück <kbd>Enter</kbd> erneut zum Senden.
3. Ist **Medien-Prompts vor dem Senden aussetzen** unter **Einstellungen → Bilder und Videos → Allgemeine Generierungen** an, prüfe oder bearbeite den Prompt und klick auf **Generieren**. Beim Abbrechen wird keine Bildanfrage gesendet.

Das Selfie erscheint als neue Nachricht der Person, die darauf zu sehen ist, und wird in der Gallery gespeichert. Dein eigenes Selfie erscheint als deine Nachricht und fordert keine Antwort an. Sende eine Nachricht, wenn die Charaktere antworten sollen. Spätere Antworten erhalten wie bei einem Selfie, das ein Charakter sendet, eine kurze Notiz zum Bildinhalt.

Das Modell, das den Bildprompt schreibt, fügt einen einfachen Satz zum Bildinhalt hinzu. Klicke auf das Bild, um ihn über dem Prompt zu lesen. Spätere Antworten lesen diesen Satz. Ist **Image captioning** aktiv, lesen sie die Beschreibung des Modells für Bildbeschreibungen. Fehlt der Satz, lesen sie den Anfang des Prompts.

Das Modell für die Bildbeschreibung liest so viele der letzten Nachrichten wie Illustrator für ein Bild (**Agenten-Budget**). Was du nach dem Namen tippst, steht am Ende und steuert das Bild. Mit `/selfie me group selfie with everyone` bittest du um ein Gruppen-Selfie mit allen Charakteren. Bei deinem eigenen bist du ebenfalls dabei.

Der Eintrag **Selfie** im Plus-Menü öffnet ein Formular für denselben Befehl. Wähle unter **Wer ist auf dem Bild** beliebig viele Charaktere und **Me**. Wer zuerst ausgewählt ist, sendet das Selfie. Die anderen sind darauf zu sehen. Das Formular zeigt die ausgeführte Zeile als `/selfie "Emma" with="James, me"`. Ein Charakter mit einem Komma oder Anführungszeichen im Namen kann das Selfie senden, wenn du ihn zuerst auswählst, aber nicht als weitere Person dabei sein, weil die Liste `with="..."` diesen Namen nicht enthalten kann. Das Formular weist darauf hin. Den Absender erneut in `with=` zu nennen, hat keine Wirkung.

Ein Gruppen-Selfie wird von der Person gepostet, die es macht. Das Modell erfährt, wer noch dabei ist. Die weiteren Beteiligten zeichnet es anhand ihres eigenen Aussehens und Referenzbilds gemäß **Send Avatar References** und **Attach Card Appearance**. Die **Negative tags** der weiteren Beteiligten werden weggelassen. Spätere Antworten sehen eine Notiz wie `[Emma sent a selfie with James and Fel: …]`.

Ein Name wird nur als ganzes Wort erkannt. In `/selfie a cozy morning` beschreibt der gesamte Text das Bild. Setz den Namen in Anführungszeichen, damit er als Name gelesen wird: `/selfie "Emma Frost" waving`.

So nutzt du die Gallery:

1. Öffne die **Chat Settings** und klappe den Abschnitt **Gallery** auf.
2. Klicke auf **Selfie**. Sind mehrere Charaktere im Chat, wähle in der Liste neben der Schaltfläche den aus, der das Selfie machen soll.
3. Warte, solange die Schaltfläche **Generating...** zeigt.

Du siehst „Selfie generated.“ und das Bild erscheint im Chat.

Wenn es nicht geklappt hat: Kann das erzeugte Bild nicht gepostet werden, bleibt es in der Gallery und du siehst „The selfie was saved to the Gallery.“ Für `/selfie me` muss im Chat eine Persona ausgewählt sein.

## Wie Charaktere Selfies senden

Ein Charakter entscheidet selbst, wann er ein Selfie sendet. Du musst nichts tippen. Marinara erzeugt das Bild und stellt es ein, und spätere Antworten erhalten eine kurze Notiz zum Bildinhalt.

Hat der Chat [eigene Agenten](../agents/custom-agents.md), die vor der Antwort laufen und Text dafür beisteuern, liest das Modell, das die Bildbeschreibung schreibt, auch das, was sie für diese Antwort geschrieben haben. Gemeint sind Agenten mit **Pre-Generation** (vor der Generierung) und **Context Injection**. Ein Agent, der festhält, wo der Charakter ist und was er trägt oder in der Hand hält, prägt also auch das Bild. Widersprechen sich beide, gilt die eigene Beschreibung des Selfies. Ein Selfie, das du von Hand anforderst, liest diese Notizen nicht.

Ist **Austausch zwischen Charakteren** im Gruppen-Chat unter **Chat-Einstellungen → Autonome Nachrichten** an, kann ein Charakter auch ein Selfie mit anderen Charakteren des Chats machen. Das Tag nennt sie, und alle sind auf dem Bild zu sehen. Ist **Austausch zwischen Charakteren** aus oder nennt das Tag jemanden, der nicht zum Chat gehört, zeigt das Selfie nur den Absender. Wenn **Austausch zwischen Charakteren** aus ist, gilt das auch, wenn ein Charakter in seiner eigenen Antwort um ein „group selfie with everyone“ bittet. Wenn du selbst so fragst, umfasst das weiterhin den ganzen Chat.

Wenn es nicht funktioniert hat: Siehst du den Text `[selfie...]` wörtlich in einer Nachricht, prüfe, ob der Chat in Conversation Mode ist, **Commands** und **Selfies** an sind, **Generated Selfies** an ist und **Selfie model** oder dein Standard-Bildmodell gesetzt ist. Beginnt die Generierung und schlägt dann fehl, lies die Fehlermeldung zum Bild-Konto.

## Ein Selfie erneut erstellen

1. Klicke im Chat auf ein Selfie, um es zu öffnen.
2. Klicke auf **Regenerate image** (der Kreispfeil neben der Schaltfläche zum Anheften).
3. Bearbeite die Prompts, wenn du willst, auch die **Character prompts**. Wähle ein **Image model**, oder behalte den **Chat's image provider**.
4. Klicke auf **Generate image**.

Das neue Bild ersetzt das alte in der Nachricht. Das alte bleibt in der Gallery. Lässt du den Prompt unverändert, behält das neue Bild den Satz, der beschreibt, was es zeigt. Nachdem du den Prompt oder die **Charakter-Prompts** bearbeitet oder **Bild mit Inpainting bearbeiten** genutzt hast, hat es keinen solchen Satz. Jeder Versuch ist eine Bildanfrage.

<a id="video-messages"></a>

## Videonachrichten

Ein Charakter kann einen kurzen Videoclip senden. Installiere zuerst Illustrator. Selfies können aus bleiben.

Um selbst einen anzufordern, tippe `/video` oder `/video Aster`, um einen Charakter auszuwählen. Oder klicke in der **Gallery** des Chats auf **Video**, das den dort gewählten Charakter nutzt. Der Clip kommt als neue Nachricht und läuft im Chat. Er zeigt den neuesten Moment des Gesprächs: Das Modell, das ihn schreibt, liest so viele aktuelle Nachrichten, wie Illustrator es für ein Bild tut (sein **Agent Budget**). Du kannst auch ein Bild aus der Gallery animieren. Der Clip führt dieses Bild fort und gesellt sich zur neuesten Antwort.

Lässt sich ein Clip nicht zum Chat hinzufügen, ist er trotzdem unter dem Tab **Videos** der Gallery gespeichert. Die eigene Gallery eines Charakters listet ein Video nur, wenn der Clip diesen Charakter zeigt (siehe [Galerien von Charakteren und Personas](../characters/galleries.md)).

### Video-Einstellungen

Öffne **Chat Settings → Agents → Illustrator Settings**, **Video messages**.

- **Generated Videos**: lässt Charaktere von sich aus Videonachrichten senden. In neuen Chats standardmäßig aus, weil jeder Clip eine Videoanfrage ist. Sie zeigt auch **Videos** in der Liste **Commands**.
- **Video-Ausführungsintervall**: erscheint, sobald **Generierte Videos** an ist. Wie viele Nachrichten zwischen Clips liegen müssen. Mit **0** stoppst du automatische Clips.
- **Video model**: das Video-Konto. **Default video provider** nutzt deinen Standard.
- **First frame**: das Bild, mit dem der Clip beginnt (siehe unten).

`/video` und die Gallery-Schaltfläche **Video** funktionieren in beiden Fällen und ignorieren das Intervall. Wischst du über eine Antwort, die einen Clip gesendet hat, lässt der neue Swipe seinen eigenen Clip senden. In einem Gruppenchat kann jeder Charakter pro Antwort einen Clip senden, bis zu **Videos pro Antwort** (standardmäßig 3) unter **Einstellungen → Bilder und Videos → Videogenerierung**.

Optionen für **First frame**:

- **New selfie, or the avatar if no selfie provider** (Standard): ein neues Selfie, wenn Selfies an sind und ein Bildmodell haben, sonst der Avatar.
- **New selfie, then animate it**: immer ein neues Selfie, auch in der Gallery gespeichert. Es braucht eingeschaltete Selfies und ein Bildmodell.
- **Avatar or sprite**: der Avatar, oder ein Ganzkörper-Sprite, wenn es keinen Avatar gibt.
- **Prompt only (no picture)**: kein Bild. Manche ComfyUI-Workflows schlagen ohne eines fehl. Schließt **Send Avatar References** Videos ein, heißt diese Option **Prompt only (avatar from Send Avatar References)** und beginnt vom Avatar aus.

Ist **Medien-Prompts vor dem Senden aussetzen** an, prüfst du den Selfie-Prompt zusammen mit dem Clip-Prompt.

Bilder in anderen Formaten, etwa WebP, werden für den Videodienst umgewandelt. Eine Videonachricht ist eine Videoanfrage, plus eine Bildanfrage, wenn sie mit einem neuen Selfie beginnt. Dein **Prompt Model** schreibt den Videoprompt, und seine Anweisungen stehen unter **Einstellungen → Bilder und Videos → Prompt-Überschreibungen** bei **Video-Generierungs-Prompt-Überride** (siehe [Prompt-Überschreibungen für Bild und Video](../media/prompt-overrides.md)).

## Wenn ein Charakter ein Foto erwähnt, aber keines schickt

Models schreiben manchmal „hier ist ein Bild“ und lassen das Tag weg. Marinara erkennt gängige Ankündigungen auf Englisch und Deutsch und macht das Selfie trotzdem. Bei nur versprochenen, an Bedingungen geknüpften oder abgelehnten Fotos wird nichts geschickt.

Für andere Formulierungen und Sprachen schaltest du in den **Illustrator Settings** des Chats **Decision model check** (Prüfung durch das Decision Model) ein. Das [Decision model](../connections/decision-models.md) (Entscheidungsmodell) liest dann jede Antwort, die ein Foto erwähnt, aber kein Tag enthält, und entscheidet, ob ein Selfie geschickt wird. Die Prüfung ist standardmäßig aus und braucht ein Decision model.

## Referenz: das Selfie-Tag

Charaktere fordern ein Selfie mit einem Tag in ihrer Antwort an. Du tippst es nie selbst. Es sieht aus wie `[selfie]`, optional mit Kontext:

```text
[selfie: context="standing beside the river at sunset"]
```

`[selfie: "standing beside the river"]` und `[selfie: standing beside the river]` funktionieren ebenfalls, in beliebiger Groß- und Kleinschreibung. Marinara entfernt das Tag und stellt das Bild ein.

Ist **Character Exchanges** an, kann das Tag die anderen Beteiligten nennen. `context` kann davor oder danach stehen.

```text
[selfie: with="Starfire, Raven" context="the three of us on the rooftop"]
```

## Verwandte Anleitungen

- [Conversation Mode: Erste Schritte](getting-started.md)
- [Anbieter für Bildgenerierung und deren Einrichtung](../media/image-providers.md)
- [Stilprofile für Bilder](../media/style-profiles.md)
