# Illustrator-Agent

Der **Illustrator** ist ein herunterladbarer Agent, der während des Chats Bilder zu deinen Szenen zeichnet. In dieser Anleitung erfährst du, wie du ihn aktivierst, einen Kunststil und ein Bildmodell wählst und Clips erzeugst. Ein Agent ist ein kleiner KI-Helfer, der automatisch in einem einzelnen Chat mitläuft.

## Was der Illustrator macht

Der Illustrator ist ein Nachbearbeitungs-Agent und läuft daher, sobald die KI eine Antwort fertig geschrieben hat. Er liest die letzte Antwort und entscheidet, ob der Moment ein Bild verdient. Wenn ja, schreibt er einen Bild-Prompt (den Text, der einem Bildmodell sagt, was es zeichnen soll) und schickt ihn an deinen Bilddienst. Jedes Bild, das er erzeugt, wird in der **Gallery** (Galerie) des Chats gespeichert.

Er zeichnet nicht zu jeder Nachricht. Nach einem Bild wartet er standardmäßig 5 angenommene Nachrichten von dir und der KI ab, bevor er das nächste erzeugen kann. Jeder Roleplay-Chat kann diese Zahl ändern. Swipes oder das Neugenerieren einer Antwort zählen dabei nicht mit. Hält er einen Moment nicht für bildwürdig, überspringt er ihn.

Er funktioniert in Roleplay- und Game-Chats. Mit der Installation kommen außerdem Selfies und [Videonachrichten](../conversation/selfies.md#video-messages) in Conversation hinzu. Die Einrichtung in dieser Anleitung gilt für Roleplay. Game mode hat einen eigenen Schalter und eigene Optionen (siehe [Game mode](#game-mode-the-game-illustrator-toggle)).

## Bevor du loslegst

Den Prompt schreibt der Illustrator selbst, das Bild zeichnet aber ein separates Bildmodell. Du brauchst eines. Siehe [Anbieter für Bildgenerierung und Einrichtung](image-providers.md).

Ein Bildmodell gibst du ihm auf einem dieser Wege.

1. Leg im Panel **Connections** (Verbindungen) im Tab **Jobs** (Aufgaben) die Aufgabe **Images** (Bilder) fest.
2. Oder gib dem Illustrator im Fenster **Open setup** (Einrichtung öffnen) ein eigenes Bildmodell.
3. Oder wähle eines nur für diesen Chat in der Liste **Image model** (Bildmodell) auf der Illustrator-Karte in den **Chat settings**.

Findet die App kein Bildmodell, schlägt das Bild fehl, und du wirst aufgefordert, eines auszuwählen.

## Den Illustrator aktivieren

Bevor du loslegst: Installiere **Illustrator** über **Agent organizer** (Agentenverwaltung). Siehe [Agenten im Überblick](../agents/agents-overview.md).

1. Öffne den Roleplay-Chat, den du illustrieren möchtest.
2. Öffne die **Chat settings** (Chat-Einstellungen) und such **Agents**.
3. Schalte **Enable agents** (Agenten aktivieren) ein.
4. Such in der Gruppe **Misc agents** den **Illustrator** und füge ihn über die Plus-Schaltfläche hinzu.

Eine **Illustrator**-Karte mit eigenen Optionen erscheint. Agenten verbrauchen zusätzliche Tokens und können pro Zug weitere Modellaufrufe auslösen. Die Token-Schätzungen beziehen sich nur auf die Agent-Anweisungen.

<a id="game-mode-the-game-illustrator-toggle"></a>

### Game mode: der Schalter Game Illustrator

Im Game mode gibt es keine Auswahl **Prompt mode**. Öffne die **Chat settings** des Spiels, such unter **Agents** (Agenten) den **Illustrator** und schalte **Game Illustrator** ein. Er erstellt beim Spielen Szenenillustrationen, Charakterporträts und Ortshintergründe. Darunter erscheinen dann seine weiteren Optionen, etwa **Automatic visuals** (automatische Bilder) und **Prompt model** (Prompt-Modell).

## Einen Kunststil wählen

Die Auswahl **Prompt mode** (auf der Karte heißt sie **Prompt**) legt den Kunststil für jeden Prompt fest, den der Illustrator schreibt. Ein neuer Illustrator startet mit **Illustration**.

| Stil | Was er zeichnet |
| --- | --- |
| **Illustration** | Ein einzelnes, ausgearbeitetes Szenenbild. Der Allzweck-Stil. |
| **Comic page** | Eine Comicseite mit Bildfeldern, Sprechblasen, Textkästen und Soundeffekten. |
| **Colored manga** | Eine kolorierte Manga-Szene mit stilisierten Sprechblasen und Soundeffekten. |
| **B&W manga** | Eine Schwarz-Weiß-Mangaseite mit getuschten Linien und Rasterton-Schattierung. |
| **Background** | Ein Schauplatz oder eine Establishing-Aufnahme ohne Charaktere. |
| **Selfie** | Ein Selfie in der Rolle oder ein lockeres Porträt. |

Wie das fertige Bild aussieht, hängt außerdem von deinem Stilprofil ab. Siehe [Bild-Stilprofile](style-profiles.md).

Um ein einzelnes Bild in einem anderen Stil zu zeichnen, ohne die Auswahl des Chats zu ändern, tipp `/illustrate template=` und den Namen des Stils ein, etwa `/illustrate template="Comic Page"`. Siehe [Slash-Befehle](../chats/slash-commands.md#illustrate-and-make-artifacts).

## Das Prompt-Modell wählen

Das **Prompt model** ist das Textmodell, das den Bild-Prompt schreibt. Es zeichnet nicht. Wähle es in der Liste **Prompt model** auf der Karte. Standard ist **Agent default** (Agent-Standard): das eigene Modell des Illustrators, falls du ihm eines gegeben hast, sonst dein Agents-Modell, sonst das Modell des Chats. Bilder für Game-Szenen nutzen das Szenenmodell, dann das Modell des Chats, dann dein Agents-Modell. Das Feld nennt das Modell, das es verwenden wird, und Selfies, Videos und Bilder aus dem Eingabefeld nutzen dasselbe. Soll ein anderes Modell die Prompts schreiben, wähle ein anderes Textmodell.

Das Bild selbst zeichnet das Bildmodell, das du unter **Bevor du loslegst** festgelegt hast.

## Charaktere einheitlich halten

Zwei Einstellungen auf der Karte sorgen dafür, dass Charaktere auf allen Bildern gleich aussehen. Beide sind anfangs aus.

**Attach card appearance** (Aussehen der Karte anhängen) hängt den gespeicherten Aussehen-Text jedes sichtbaren Charakters an den Bild-Prompt an. In einem Roleplay-Chat ist es eine Liste mit vier Optionen.

- **Off** (aus)
- **Images only** (nur Bilder), das übliche Verhalten.
- **Videos only** (nur Videos): Ein Clip bekommt den Aussehen-Text der Charaktere, die er zeigt. Das ist vor allem bei einem **Prompt only**-Clip wichtig, der kein Bild hat.
- **Images and videos** (Bilder und Videos): beides.

Ist es eingeschaltet, sendet eine Karte oder Persona, die **Bild-Tags** verwendet, diese Tags statt ihrer Prosa aus **Aussehen**. Nutze sie, wenn die Prosa für den Erzähler geschrieben ist, aber für ein Bildmodell schlecht funktioniert. Lass die vollständige Beschreibung im Tab **Prosa** unter **Aussehen** und trage im Tab **Bild-Tags** eine kürzere Fassung aus Tags ein, mit angehaktem **Für Bild-Prompts verwenden**. Sind die Tags nicht angehakt oder leer, verwenden Bild-Prompts die Prosa. Der Erzähler sieht immer die Prosa. Eine im Chat aktive Alternative für Aussehen verwendet ihre eigenen Tags oder ihre Prosa.

Die **Negative tags** einer Karte oder Persona erreichen das promptschreibende Modell auf demselben Weg. Es kopiert sie bei NovelAI in den eigenen negativen Prompt dieses Charakters oder, wenn der Charakter allein im Bild ist, in den negativen Prompt des Bildes, außer ein Tag widerspricht direkt der Szene. Bei mehreren Charakteren und einem anderen Bildmodell bleiben sie aus dem negativen Prompt heraus, der alle treffen würde. Marinara fügt nichts darüber hinaus hinzu, also werden sie nie doppelt gesendet, auch nicht, wenn **Prompt grammar** (Prompt-Grammatik) auf **Aus** steht (siehe [Bild-Stilprofile](style-profiles.md#prompt-grammar-modes)).

**Send avatar references** (Avatar-Referenzen senden) schickt die Avatare von Charakteren und Personas oder deren Sprites als Referenzbilder an den Bilddienst, damit das Modell ein Gesicht oder Outfit übernehmen kann. Nicht jeder Dienst akzeptiert sie. In einem Roleplay-Chat ist es eine Liste wie **Attach card appearance**. Sind Videos eingeschlossen, beginnt ein Clip, dessen **First frame** (Startbild) auf **Prompt only** steht, mit dem Avatar oder Sprite des Charakters, und die Option heißt dann **Prompt only (avatar from Send avatar references)**.

Ein Charakter oder eine Persona, bei denen unter dem [Charakterbogen](../characters/sprites.md#character-sheet) **Use as reference for illustrations** (als Referenz für Illustrationen verwenden) eingeschaltet ist, sendet diesen Bogen anstelle des Avatars. Der Bogen geht auch dann an Illustrationen, wenn **Send avatar references** aus ist. In diesem Fall werden nur Bögen gesendet, keine Avatare oder Sprites. Eine solche Karte braucht keinen Text unter **Aussehen**, wenn ihr Bogen an einen Bilddienst geht, der einen Charakter von einem Bild übernimmt, wie NovelAI V4.5 und V5, GPT Image oder Gemini: Das promptschreibende Modell überlässt das Aussehen dem Bogen.

**Reference pictures go to** legt fest, wer die Referenzbilder bekommt, Bögen eingeschlossen:

- **Automatic** (Standard): das Bildmodell, wenn seine Verbindung Referenzbilder annimmt oder sie an eine andere weitergibt, die das tut, sonst das promptschreibende Modell.
- **Image model**: nur das Bildmodell. Kann die Verbindung keine Referenzbilder annehmen, werden keine gesendet.
- **Prompt writer**: nur das promptschreibende Modell des Illustrators. Es sieht sie sich an und beschreibt im Bild-Prompt, was es darauf sieht.
- **Both**: das Bildmodell und das promptschreibende Modell.

Nutze die Option mit dem promptschreibenden Modell für Bildverbindungen, die keine Referenzbilder annehmen können, etwa Pollinations oder NovelAI-Modelle vor V4.5. Dafür muss es Bilder lesen können. Lehnt es sie ab, wird seine Anfrage ohne Bilder erneut gesendet, und es bekommt bis zum Neustart des Servers keine mehr. Ist seine Verbindung als nicht bildlesend markiert, bekommt es keine. Bilder an das promptschreibende Modell zu senden kostet bei jedem Lauf Tokens. Es werden bis zu vier Bilder gesendet: die der in `[illustrate: characters="…"]` genannten Karten oder andernfalls die der aktiven Charaktere und der Persona des Chats, dann die Bilder ihrer getragenen [Garderobeneinträge](../characters/wardrobe.md#reference-pictures), dann die Bilder aktiver Lorebook-Einträge. In **What to carry over from the pictures** gibst du an, was das Modell übernehmen soll, etwa nur das Aussehen des Charakters und nicht den Kunststil. Ein Roleplay-Chat kann unter **Send avatar references** seine eigene Einstellung für **Reference pictures go to** festlegen.

Du kannst auch ein Bildmodell behalten, das keine Referenzbilder annimmt, und die Bilder mit Referenzen von einem zweiten zeichnen lassen. Siehe [Ein anderes Modell für Bilder mit Referenzen nutzen](image-providers.md#use-another-model-for-pictures-with-references).

In einem Roleplay-Chat gehen auch die Bilder unter **Reference images** (Referenzbilder) eines Lorebook-Eintrags an das Bildmodell, wenn der Eintrag für die Antwort aktiv ist. Nutze sie für ein Kostüm, einen Gegenstand oder einen Raum, zu dem das Bild passen soll. Du musst dafür nichts einschalten. Nur ein Bilddienst, der Referenzbilder annimmt, bekommt sie. Arli AI, SD Web UI und Draw Things bekommen keine, weil sie das Bild sonst ausgehend vom Bild des Eintrags zeichnen würden. Bei eingeschaltetem **Send avatar references** folgen sie wie die Avatare **Reference pictures go to**: **Prompt writer** sendet sie stattdessen an das promptschreibende Modell, nach den Bildern der Besetzung. Sie kommen nach dem **Location reference image** aus [World Maps](../agents/hierarchical-maps.md) und den Avataren, mit höchstens sechs Bildern insgesamt. Ein Eintrag, dessen **Position** auf **Outlet** steht, sendet seine Bilder nur, wenn sein Outlet verwendet wird, und nie über die Schaltfläche **Illustrate** (Illustrieren) der Gallery.

<a id="control-how-often-it-draws"></a>

## Festlegen, wie oft er zeichnet

Auf der Illustrator-Karte sitzt die Schaltfläche **Open setup** für das vollständige Einrichtungsfenster. Dort legst du das Standard-Laufintervall fest und gibst ihm ein eigenes Bildmodell.

Jeder Roleplay-Chat hat auf der Karte in den **Chat settings** ein eigenes **Image run interval** (Bild-Laufintervall). Sein Hilfetext lautet: „Messages between automatic images in this chat. 0 means only when you ask.“ Ein Chat ohne eigenen Wert nutzt den Wert aus dem Einrichtungsfenster, standardmäßig **5**. Die Karte zeigt **Using agent default** oder **Chat override**. Mit **Use agent default** (Agent-Standard verwenden) kehrst du zum Standard zurück. Fügst du den Illustrator einem Chat hinzu, zeigt das Fenster zum Hinzufügen dasselbe Feld und speichert den Wert nur für diesen Chat.

Setze **Image run interval** auf **0**, um nur noch manuell zu erzeugen. Das stoppt automatische Läufe einschließlich automatischer Szenenhintergründe, lässt den Agenten aber für Aktionen in der Gallery verfügbar. Mit einer positiven Zahl läuft er wieder automatisch.

Um sofort ein Bild zu erzeugen, öffne die **Chat settings**, klapp **Gallery** auf und klick auf **Illustrate**. Der Illustrator läuft sofort einmal durch, und die Schaltfläche zeigt **Generating...**.

## Clips erzeugen

In einem Roleplay-Chat gibt es unter **Chat settings → Agents → Illustrator** die Einstellung **Illustrator makes** (was Illustrator erzeugt).

- **Pictures** (Standard): nur Bilder.
- **Pictures and clips**: Illustrator kann aus einem neuen Bild auch einen kurzen Clip machen, wenn die Bewegung den Moment ausmacht, etwa bei Action, einer Verfolgung oder etwas, das zerbricht. Das gilt auch für Bilder, die der Erzähler mit `[illustrate]` anfordert. Die Beschreibung der Bewegung schreibt Illustrator nach den **Video prompting instructions** (Anweisungen für Video-Prompts) des Videomodells. Das Bild erscheint zuerst, und Marinara fügt den Clip derselben Nachricht hinzu, sobald er fertig ist.
- **Clips only**: Überall, wo Illustrator ein Bild zeigen würde, zeigt er einen kurzen Clip. Das Bild, das er zeichnet, wird zum Startbild des Clips und landet in der Gallery, nicht in der Antwort. Schlägt der Clip fehl, wird das Bild gezeigt.

Clips nutzen das Videomodell unter **Scene videos** (Szenenvideos), und jeder Clip ist eine Video-Anfrage. Ohne funktionierendes Videomodell erzeugt Illustrator Bilder, auch mit **Clips only**. Eigene Agenten, die Bilder erzeugen, folgen derselben Einstellung. Siehe [Szenenvideos generieren](scene-video.md).

**Video run interval** (Video-Laufintervall) erscheint, sobald Illustrator Clips erzeugt. Es legt fest, wie viele Nachrichten von dir und der KI nach einem Clip bis zum nächsten vergehen müssen, und ist vom **Image run interval** unabhängig.

- Mit **Clips only** ist jeder Lauf ein Clip, das **Video run interval** bestimmt, wie oft Illustrator läuft, und das **Image run interval** wird ausgeblendet.
- Ein Chat ohne eigenen Wert nutzt das **Video run interval** aus dem Fenster **Open setup**, sonst 5.
- **0**: Illustrator erstellt nicht automatisch Clips. Das gilt auch für `[illustrate]`-Anfragen, die stattdessen ein Bild bekommen.
- Eine Antwort erhält höchstens **Max. Videos pro Antwort** Clips. Die Einstellung steht unter **Einstellungen → Bilder und Videos → Videogenerierung** (Einstellungen → Generierungen → Videogenerierung).
- Du kannst weiterhin ein Bild aus der Gallery animieren. Mit **Clips only** erzeugt die Schaltfläche **Illustrate** einer Nachricht einen Clip.
- Ein Swipe einer Antwort mit Clip zählt als neue Antwort und kann einen eigenen Clip bekommen. Der frühere Swipe behält seinen Clip.

**First frame** im selben Abschnitt bestimmt, womit jeder Roleplay-Clip beginnt: Illustrators Clips, `/video` und die Schaltfläche **Video** in der Gallery. Zur Auswahl stehen ein neues Illustrator-Bild, der Avatar oder das Sprite des genannten Charakters, das Bild mit dem Avatar als Ersatz oder gar kein Bild. Videonachrichten in Conversation nutzen dieselbe Einstellung.

- **Clips only** mit Avatar oder ohne Bild: Es wird kein Bild gezeichnet. Der Clip entsteht aus Illustrators Szene und Bewegung.
- **Pictures and clips**: Das Bild wird weiterhin gezeigt; nur der Clip beginnt mit dem Avatar oder ohne Bild.
- Kein Startbild gewählt: Ein Clip lässt nie eigens ein Bild zeichnen. **Pictures and clips** animiert das Bild, das Illustrator gerade erzeugt hat. **Clips only**, `/video` und **Video** erzeugen den Clip allein aus der Szene.

Ein Clip ohne eigenes Bild beschreibt alle, die er nennt, einschließlich deiner Persona. Mit dem Avatar als Startbild beginnt er bei der zuerst genannten Person.

Auch ein erneuter Illustrator-Lauf über die Schaltfläche **Illustrate** einer Nachricht folgt **Illustrator makes** und **First frame**.

<a id="backgrounds-and-weather"></a>

## Hintergründe und Wetter

Illustrator zeichnet auch Hintergründe. Auf der Illustrator-Karte unter **Chat-Einstellungen → Agenten**:

- **Szenenhintergründe generieren** zeichnet einen Hintergrund, wenn die Geschichte einen neuen Ort erreicht, sofern du noch kein Bild dafür hast.
- **Wettervarianten für Hintergründe** zeichnet den aktuellen Hintergrund mit dem Wetter der Geschichte neu. Bewegter Regen oder Schnee erscheint dabei nur an den Fenstern des Raums.
- **Tageszeitversionen von Hintergründen** malt den aktuellen Hintergrund bei Morgengrauen, Tag, Sonnenuntergang oder Nacht neu, wenn sich die Tageszeit der Geschichte ändert.
- **Prüfungen durch das Decision-Modell** lässt ein Decision-Modell jede Antwort auf neue Orte, neues Wetter oder eine neue Tageszeit prüfen, damit Hintergründe nicht auf das Ausführungsintervall warten müssen.

Alle sind standardmäßig aus. Siehe [Wetterversionen von Hintergründen](../roleplay/backgrounds.md#weather-versions-of-backgrounds).

<a id="check-pictures-with-a-decision-model"></a>

## Bilder mit einem Decision-Modell prüfen

Mit einem eingebauten [Decision-Modell, das Bilder liest](../connections/decision-models.md#features-that-look-at-pictures) (Liquid d1, Valen oder Winnow), bietet die Illustrator-Karte drei weitere Einstellungen. Alle sind standardmäßig aus und ohne ein solches Modell ausgegraut und mit einem ⓘ versehen.

- **Bildprüfung** sieht sich jedes neue Bild, jede Wetterversion und jedes Selfie an und prüft, ob es das Gewünschte zeigt. Ein Selfie wird auch mit dem Avatar des Charakters verglichen. **Bei Abweichung ein weiteres erstellen** zeichnet das Bild noch einmal, wenn es die Prüfung nicht besteht. **Immer zwei erstellen und das bessere behalten** zeichnet zwei Bilder und behält das bessere. Jedes zusätzliche Bild ist eine weitere Bildgenerierung.
- **Zusätzlich prüfen** (unter **Bildprüfung**) ergänzt deine eigenen Prüfungen, eine pro Zeile, höchstens 6, etwa `Kaelen has short red hair`. Beginne eine Zeile mit `not:`, wenn das Bild etwas nicht zeigen soll, etwa `not: The picture has writing or a watermark`.
- **Bild überspringen, wenn das Motiv schon im neuesten Bild zu sehen ist** vergleicht das neueste Bild im Chat mit dem geplanten Bild und erstellt das neue Bild nicht, wenn es das neueste wiederholen würde. Bilder, um die du bittest, werden immer erstellt.
- **Einen zum Ort passenden Hintergrund aus der Bibliothek wiederverwenden** hilft bei **Szenenhintergründe generieren**: Ist kein Bibliothekshintergrund nach einem neuen Ort benannt, sieht sich das Decision-Modell bis zu 4 Bibliothekshintergründe an, deren Namen ein Wort mit dem Ort teilen. Es zeigt dann einen passenden Bibliothekshintergrund, statt einen neuen zu zeichnen. Wenn dein **Embeddings**-Modell Bilder liest, etwa das integrierte Nemotron-3.5-Embed-1B, prüft das Decision-Modell zuerst die 2 Hintergründe, die dem Ort optisch am ähnlichsten sind, auch wenn ihre Namen kein Wort mit ihm teilen (siehe [Integriertes Embedding-Modell](../connections/providers-reference.md#built-in-embedding-model)).

In einem Conversation-Chat findest du **Bildprüfung** für Selfies auf der Illustrator-Karte.

Eine Prüfung, die nicht ausgeführt werden kann, zählt als bestanden. Das Bild bleibt also erhalten.

## Mehrere Charaktere mit NovelAI

Ist das Bildmodell des Illustrators NovelAI mit einem V4-, V4.5- oder V5-Modell, fügt das promptschreibende Modell für jeden sichtbaren Charakter eine Figurenbeschreibung hinzu, auch wenn nur einer sichtbar ist. Jede Figurenbeschreibung enthält Aussehen, Outfit, Gesichtsausdruck und Pose dieses Charakters. Eine ungefähre Position im Bild bekommt sie nur, wenn die Szene ein klares Layout hat; sonst platziert NovelAI die Charaktere selbst. Marinara gleicht die Figurenbeschreibungen mit der Charakterliste der Szene ab, verwirft alle, die sich nicht zuordnen lassen, und schickt die übrigen als native Figuren-Prompts neben dem Haupt-Prompt an NovelAI. So vermischen sich Haare, Kleidung und andere Merkmale nicht zwischen den Charakteren. Bilder über **Illustrate** und über den Befehl `[illustrate]` eines Charakters bekommen dieselben Figurenbeschreibungen.

V5 akzeptiert bis zu 22 Charaktere. V4 und V4.5 akzeptieren bis zu 6. Sind mehr Charaktere sichtbar, bleiben die wichtigsten erhalten, und die übrigen werden zu namenlosem Hintergrund.

Feste Merkmale stammen aus dem Feld **Appearance**. Enthält es bereits Danbooru-Tags, werden sie unverändert kopiert. Ist es Fließtext, wandelt das promptschreibende Modell ihn in Tags um. Die Kleidung stammt aus dem aktuellen Outfit im Charakter-Tracker, sofern der Tracker läuft, und wird ebenfalls in Tags umgewandelt.

Ist **Attach card appearance** an, bekommt das Modell außerdem den vollständigen Appearance-Text jeder Karte und Persona im Chat, damit der Text langer Karten und von Ensemble-Karten (Karten, die mehrere Charaktere beschreiben) nicht abgeschnitten wird. Ensemble-Karten, die mehrere Charaktere als `[NAME] tags | [NAME] tags` beschreiben, werden nach Charakteren aufgeteilt. Das Modell kopiert feste Merkmale in die passende Figurenbeschreibung, behandelt die Kleidungs-Tags der Karte als Vorgabe, die der Tracker oder die Szene überschreibt, und ignoriert Charaktere, die nicht in der Szene vorkommen. Kommen Figurenbeschreibungen zurück, fügt Marinara dem Haupt-Prompt nur für einen sichtbaren Charakter eine Aussehenszeile hinzu, dem das Modell keine Figurenbeschreibung mitgegeben hat. Lässt das Modell die Figurenbeschreibungen ganz weg, fügt Marinara die Zeile nur für die Charaktere hinzu, die es als sichtbar aufgeführt hat, und lässt einen aus, dessen Tags schon im Haupt-Prompt stehen.

Du musst nichts einstellen. Figurenbeschreibungen gibt es nur bei NovelAI auf dem eigenen Host des Anbieters; ein Proxy oder ein anderer Dienst ist nicht betroffen. Ist **Bild- und Video-Prompts prüfen** (Medien-Prompts vor dem Senden anzeigen) an, listet das Prüffenster die Figurenbeschreibungen schreibgeschützt unter dem Haupt-Prompt auf. Den Haupt-Prompt bearbeitest du wie gewohnt.

## Galeriespeicherung und Prompt-Ansicht

Unter **Settings → Images & video → Overall generations** (Einstellungen → Bilder und Videos → Allgemeine Generierungen) ist **Save generated images to character galleries** (Erzeugte Bilder in Charaktergalerien speichern) standardmäßig an. Schalte es aus, damit Chat-Illustrationen und Selfies nicht mehr in die Galerien der dargestellten Charaktere und Personas aufgenommen werden. Die Bilder erscheinen weiterhin im Gespräch und in der Gallery des Chats, und ausdrückliches Speichern in einer Galerie funktioniert weiterhin. Vorhandene Einträge bleiben unverändert. Galerien teilen sich die Bilddateien; diese Einstellung steuert also, welche Galerien ein Bild aufführen. Sie löscht keine Dateien.

Bei neuen NovelAI-Illustrationen zeigt die Bildansicht den Szenen- und Stil-Prompt und danach die positiven Figurenbeschreibungen, getrennt durch ` | `. Der gespeicherte Galerie-Prompt ist derselbe.

Um eine Illustration mit geändertem Prompt neu zu zeichnen, ohne die Antwort neu zu generieren, öffne sie und nutze **Regenerate image** (Bild neu generieren). Siehe [Ein Bild neu generieren](scene-backgrounds.md#regenerating-an-image).

Um eine frühere Roleplay-Nachricht oder einen Bereich zu illustrieren, nutze `/illustrate range=12` oder `/illustrate range=12-18`. Siehe [Slash-Befehle](../chats/slash-commands.md).

## Verwandte Anleitungen

- [Anbieter für Bildgenerierung und Einrichtung](image-providers.md)
- [Bild-Stilprofile](style-profiles.md)
- [Szenen-Hintergründe und die Gallery](scene-backgrounds.md)
- [Agenten: KI-Helfer für deine Chats](../agents/agents-overview.md)
- [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md)
