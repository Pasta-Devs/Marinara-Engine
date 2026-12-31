# Game mode: Erste Schritte

Game mode macht aus Marinara Engine ein Einzelspieler-Rollenspiel, das eine KI als Game Master leitet. In dieser Anleitung erfährst du, wie du ein Spiel startest, den ersten Zug spielst und die Bedienelemente findest.

Game mode ist einer der drei Chat-Modi (Conversation, Roleplay und Game mode). Der Game Master (GM) ist die KI, die die Welt erzählt, jeden Charakter spielt, dem du begegnest, und entscheidet, wie es weitergeht – wie der Dungeon Master am Spieltisch. Marinara führt die Karte, deine Party (deine Abenteuergruppe), Nicht-Spieler-Charaktere (NPCs), Gegenstände, Quests, die Zeit in der Spielwelt und das Wetter mit. Ein langes Spiel lässt sich in mehrere **Sitzungen** aufteilen, wie die Spieleabende einer Kampagne.

Du musst nicht jede Mechanik nutzen. Du kannst Kampf und Würfel weglassen und für die Geschichte spielen.

## Wo welches Thema steht

- [Game mode: Kampf](combat.md): Begegnungen, das Aktionsmenü, die Schadensberechnung und Quick-Time-Events.
- [Game mode: MRPG-Klassen](mrpg-classes.md): Klassenwahl, Werte, Stufen und Beförderungen, den Klassenbogen, geteilte Spiele und die Umstellung eines Legacy-Spiels.
- [Game mode: Erzähleinstellungen](story-settings.md): Altersfreigabe, Erzählstil, Gewalt und inhaltliche Grenzen.
- [Game Mode: Ein Spiel als DM leiten](running-as-dm.md): als DM oder Co-DM die Szenen selbst schreiben, während die KI die Regeln übernimmt.
- [Game mode: Party und NPCs](party-and-npcs.md): Character profiles, Charakterbögen und das Adventure journal.
- [Game mode: Sitzungen und Spielstände](sessions-and-saves.md): Sitzungen beenden und starten, Verlauf und Checkpoints.
- [Game mode: Karte, Zeit und Wetter](map-time-weather.md): Kartenansichten, die Uhr, Wetter und Moral.
- [Game mode: Würfel und Fertigkeitsproben](dice-and-skill-checks.md): das Würfelmenü und die Regeln für Fertigkeitsproben.
- [Mit einem Regelsatz spielen](rulesets.md): einen Regelsatz besorgen, auswählen und erstellen, seine Proben und seinen Bogen nutzen.
- [Game mode: Kämpfe mit einem Regelsatz](fighting-on-a-ruleset.md): Kämpfe, die ein Regelsatz nach seinen eigenen Regeln auflöst.
- [Game mode: HUD-Widgets](hud-widgets.md): die Status-Widgets auf dem Bildschirm.
- [Game-Assets](game-assets.md): die Bibliothek für Musik, Sound, Sprites und Hintergründe.
- [Anleitung zum Storyboard-Agenten](storyboard.md): Storyboards für Game mode und Roleplay.
- [Roleplay mode: Erste Schritte](../roleplay/getting-started.md): Author's notes funktionieren hier genauso.

## Bevor du startest

Du brauchst genau eine Sache: ein KI-Konto für den Game Master. Falls du noch keins hinzugefügt hast, siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

Alles Weitere ist optional und standardmäßig aus. Du kannst es später ergänzen:

- **Bilder.** Der Agent **Illustrator** zeichnet NPC-Porträts, Hintergründe für Orte und Szenenbilder. Lade ihn unter **Agents → Agent organizer** (Agenten → Agentenverwaltung) herunter. Er braucht ein Bildkonto. Ohne ihn bekommst du weiterhin die Geschichte, die Zustandsverfolgung und den Kampf, aber die visuellen Flächen bleiben leer.
- **Szeneneffekte vom eingebauten Modell.** Marinara kann ein kleines Modell auf deinem eigenen Computer laufen lassen, das kostenlos Hintergründe und Musik auswählt. Sobald du es heruntergeladen hast, wird es zum Standard für **Scene effects model** (Modell für Szeneneffekte). Bis dahin ist der Standard **Skip - use inline tags from GM** (überspringen, Inline-Tags des GM nutzen). Siehe [Eingebautes Modell einrichten](../connections/local-model.md).
- **Storyboards.** Lade den Storyboard-Agenten herunter und schalte ihn dann für das Spiel ein. Siehe [Anleitung zum Storyboard-Agenten](storyboard.md).
- **Video.** Ein Videokonto brauchst du nur für Szenenvideos oder animierte Storyboards.
- **Musik.** Der Agent **Music DJ** spielt Musik von Spotify, YouTube oder aus einem lokalen Musikordner.

## Ein Spiel starten

1. Klick in der oberen Leiste auf **Chats**, öffne den Tab **GM** und klick auf **Hinzufügen** (die Schaltfläche **+**). Oder klick auf dem Home-Bildschirm auf **Game**. Der Einrichtungsassistent öffnet sich. Siehe [Die Chatliste verwalten](../chats/managing-chats.md).
2. Wähle im ersten Schritt das **Model** (Modell), auf dem der GM läuft. Nimm ein Konto, das du schon hinzugefügt hast. Ist die Liste leer, füge zuerst eines hinzu. Wähle für die Weltgenerierung ein starkes kostenpflichtiges Modell (siehe [Ein Modell auswählen](#choosing-a-model)).
3. Klick bei jedem Schritt auf **Next** (Weiter). Alle anderen Felder haben einen Standardwert, du kannst also einfach durchklicken.
4. Klick im letzten Schritt auf **Create world** (Welt erstellen). Die Schaltfläche zeigt **Generating world…**, während Marinara deine Welt baut. Das ist eine einzige große Anfrage an dein Modell, warte also, bis sie fertig ist.
5. Ist die Welt fertig, zeigt der Spielbildschirm **Start game** (Spiel starten). Klick darauf. Danach schreibt der GM die erste Nachricht.

Sind eigene HUD-Widgets eingeschaltet (der Standard), sitzt unter **Start game** eine Schaltfläche **Review starting widgets** (Start-Widgets prüfen). Du kannst sie überspringen oder damit zuerst die Start-Widgets ändern. Siehe [Game mode: HUD-Widgets](hud-widgets.md).

> **Tipp:** Bist du neu in Game mode, lass **Game Master mode** (Game-Master-Modus) auf **Standalone GM**. Marinara baut dir einen schnippischen Erzähler.

Wenn es nicht funktioniert hat, siehe [Die Weltgenerierung scheitert mit einem JSON- oder 422-Fehler](#world-generation-fails-with-a-json-or-422-error).

### Der Einrichtungsassistent

| Schritt | Was du festlegst |
| --- | --- |
| **Connection** | **Game name** (Spielname), das **Model**, auf dem der GM läuft, und optional ein **Scene effects model**. Jedes neue Spiel ist ein **VN**-Spiel. |
| **World** | Genre, Schauplatz, Ton, Schwierigkeit, Inhaltsfreigabe, Erzählstil, Gewalt, inhaltliche Grenzen und Sprache. **Combat preference** (bevorzugte Kampfart) ist **Turn-based**, **Tactical**, **Choose Your Action** oder **Narrated** (siehe [Kampf](combat.md)). Jedes neue Spiel nutzt **MRPG**-Klassen (Marinara RPG; siehe [MRPG-Klassen](mrpg-classes.md)). Ist ein Regelsatz installiert, erscheint eine Auswahl **Rules** (Regeln). Siehe [Regeln auswählen](#choose-rules). |
| **Party** | Deine Persona (der Charakter, den du spielst), **Game Master mode**, Partymitglieder und **GM intro message** (Intro-Nachricht des GM). Siehe [Die Intro-Nachricht des GM](#the-gm-intro-message). Der MRPG-Startbaum jedes Mitglieds stammt aus dem Abschnitt **Game mode** seiner Karte (siehe [Die Bäume eines Charakters wählen](mrpg-classes.md#choose-a-characters-trees)). |
| **Goals** | Was du dir vom Abenteuer wünschst. |
| **Lorebooks** | Lorebooks, die der GM als verbindlich behandelt. Ein Lorebook ist eine Sammlung von Hintergrundfakten zur Welt. Siehe [Lorebooks](../lorebooks/overview.md). |
| **Features** | **Enable agents** (Agenten aktivieren), dann eine Karte für jeden heruntergeladenen Agenten (**Illustrator**, **Music DJ**, **Lorebook Keeper**), dazu **Custom HUD widgets** (eigene HUD-Widgets), **Quick time events** und **Start muted** (stumm starten). |
| **GM** | Der Präsentationsstil und der **GM prompt**. |

Die Ideen, die unter dem Schauplatz und den Zielen angeboten werden, wechseln bei jedem Öffnen des Assistenten. In einem Tactical-Spiel schreibt der GM für jeden Kampf eine kurze Vorgabe, aus der Marinara ein Spielfeld baut. Siehe [Kampf](combat.md#tactical-battles-and-terrain).

Der Schritt **World** hat außerdem Kampfoptionen. Siehe [Kampf](combat.md).

| Option | Standard | Was sie bewirkt |
| --- | --- | --- |
| **GM lenkt Bosse** | An | Der GM entscheidet die Züge der Bosse über deine GM-Verbindung, was einen Moment dauern kann. Das Spiel steuert gewöhnliche Gegner, außer der Regelsatz des Spiels überlässt die Gegenseite dem Game Master (siehe [Text für den Game Master](../extending/ruleset-sheets.md#game-master-text)). |
| **Spielleiter lenkt auch benannte und hochintelligente Gegner** | An | Wird angezeigt, solange **GM lenkt Bosse** an ist. Der GM steuert auch benannte Charaktere und sehr kluge Gegner. |
| **Gefährten kämpfen selbstständig** | An | Schalte es aus, um die ganze Party selbst zu spielen. |
| **Grausame Gegner dürfen Gefallene angreifen** | Aus | Als grausam markierte Gegner wie Ghule oder Teufel dürfen einen Charakter angreifen, der bereits am Boden liegt und im Sterben liegt. |
| **Dauerhafter Tod** | Aus | Nur in neuen Spielen. Fällt ein Partymitglied in einem Kampf und wird nicht vor dessen Ende gerettet, ist es dauerhaft tot. Siehe [Der Charakterbogen](mrpg-classes.md#the-character-sheet). |

Ist der Agent [World Maps](../agents/hierarchical-maps.md) heruntergeladen und **Enable agents** an, kann der Schritt **Features** außerdem eine **Hierarchical world map** entwerfen, eine gespeicherte Kartenvorlage nutzen oder eine geteilte Welt verknüpfen.

<a id="defaults-worth-knowing"></a>

### Standardwerte, die du kennen solltest

| Einstellung | Standard | Hinweise |
| --- | --- | --- |
| Genre | Fantasy | Mehrfachauswahl, eigene Einträge möglich. |
| Tone | Heroic | Mehrfachauswahl. |
| Difficulty | Normal | **Casual**, **Normal**, **Hard** oder **Brutal**. Höhere Stufen machen Kämpfe schwieriger: In einem MRPG-Spiel gibt es mehr und stärkere Gegner (siehe [Kämpfe in einem MRPG-Spiel](combat.md#battles-in-an-mrpg-game)), in einem Legacy-Spiel treffen Gegner härter (siehe [Skalierung nach Schwierigkeit](combat.md#difficulty-scaling)). |
| Altersfreigabe (sexuelle Inhalte) | Jugendfrei | **Jugendfrei** oder **Nicht jugendfrei**. Gilt nur für sexuelle Inhalte. Die Freigabe „Nicht jugendfrei“ erlaubt sexuelle Inhalte, erzwingt sie aber nicht. |
| Story style (Erzählstil) | Standard | **Gentle** (Behutsam) lässt den GM weniger belastend erzählen. Siehe [Game mode: Erzähleinstellungen](story-settings.md). |
| Gewalt | Ernst (Jugendfrei) oder Drastisch (Nicht jugendfrei) | **Mild**, **Ernst** oder **Drastisch**. Wird unabhängig von der Altersfreigabe eingestellt. |
| Content boundaries (Inhaltliche Grenzen) | Keine | Themen, die der GM aus der Geschichte heraushält. |
| Language | English | Der gesamte Text im Spiel wird in dieser Sprache geschrieben. |
| Game Master mode | Standalone GM | **Character GM** nutzt eine deiner Charakterkarten als GM. |
| Scene effects model | Built-in model | Erst, wenn du es heruntergeladen hast. Bis dahin ist der Standard **Skip - use inline tags from GM**. |
| Enable agents | Off | Einschalten, um die Agentenkarten zu sehen. |
| Illustrator | Off | Braucht den Agenten Illustrator und ein Bildkonto. |
| Music DJ | Off | Braucht Spotify, einen API-Key für YouTube oder einen lokalen Musikordner. |
| Custom HUD widgets | On | Das Modell entwirft Status-Widgets für die neue Welt. |
| Quick time events | On | Für Screenreader oder Spiel ohne Zeitdruck ausschalten. |
| Start muted | Off | Startet das Spiel mit stummgeschaltetem Audio. |
| Game presentation | Standard | Siehe unten. |

<a id="the-gentle-story-style"></a><a id="change-them-during-a-game"></a>
<a id="content-boundaries"></a>
<a id="edit-the-rating-guidelines"></a>

<a id="story-style-violence-and-content-boundaries"></a>

### Erzählstil, Gewalt und inhaltliche Grenzen

Im Schritt **Welt** gibt es vier Einstellungen, die festlegen, was in der Geschichte vorkommen darf und wie belastend es wird: **Altersfreigabe (sexuelle Inhalte)**, **Erzählstil** (**Standard** oder das weniger belastende **Behutsam**), **Gewalt** und **Inhaltliche Grenzen** (Themen, die der GM aus der Geschichte heraushält). Nach dem Spielstart kannst du alle außer der Altersfreigabe unter **Chat-Einstellungen → Prompt-Preset** ändern. Siehe [Game mode: Erzähleinstellungen](story-settings.md), darunter [Inhaltliche Grenzen](story-settings.md#content-boundaries) und [Die Richtlinien für die Altersfreigabe bearbeiten](story-settings.md#edit-the-rating-guidelines).

<a id="choose-rules"></a>

### Regeln auswählen

**Regeln** erscheint nur bei einem neuen Spiel und nur, wenn mindestens ein Regelsatz installiert ist. **Eigene Regeln von Marinara** ist der Standard: die eingebauten d20-Proben und der Bogen mit sechs Attributen. Ein Regelsatz wie **5e (SRD 5.1)** ersetzt sie durch die eigenen Proben und den eigenen Charakterbogen eines Tischrollenspielsystems und kann auch Kämpfe nach seinen eigenen Regeln austragen. Der Assistent zeigt, was jeder Regelsatz abdeckt. Sobald das Spiel erstellt ist, steht die Wahl fest. Siehe [Mit einem Regelsatz spielen](rulesets.md).

<a id="the-gm-intro-message"></a>

### Die Intro-Nachricht des GM

**GM intro message** (im Schritt **Party**) entscheidet, wie das Spiel beginnt:

- **None** (keine, der Standard): Der GM eröffnet das Spiel so, wie er es für richtig hält.
- **Defined** (festgelegt): Tipp die erste Nachricht genau so ein, wie sie lauten soll. Das Spiel beginnt mit diesem Text, und eine Neugenerierung liefert denselben Text.
- **Guided** (geführt): Beschreib, wie der Anfang verlaufen soll, etwa wo er beginnt und wer da ist. Der GM schreibt die Eröffnung danach.

Der Text darf bis zu 8.000 Zeichen lang sein. Er darf keine doppelten geschweiften Klammern enthalten, ein **Guided**-Text auch keine eckigen Klammern. Das Feld sagt dir, wenn sich der Text nicht verwenden lässt. Manche Spiele bringen ein vom Ersteller festgelegtes Intro mit. Das Feld zeigt es dann als gesperrt an, und du kannst es nicht ändern.

### Storyboard optimized

Im Schritt **GM** kann **Game presentation** (Spielpräsentation) **Standard** oder **Storyboard optimized** sein. **Storyboard optimized** nutzt den Storyboard Game prompt, der GM-Züge zu verfilmbaren visuellen Momenten formt. Den Storyboard-Agenten lädt es weder herunter noch schaltet es ihn ein, es schaltet keine Bild- oder Videogenerierung ein und ändert deine Konten nicht. Richte das nach dem Anlegen des Spiels unter **Chat settings → Agents → Storyboards** (Chat-Einstellungen → Agenten → Storyboards) ein.

Der Editor **GM prompt** zeigt eine Vorschau des Prompts für die gewählte Präsentation. Lässt du den Text unverändert, bleibt das eingebaute Preset ausgewählt. Bearbeitest du ihn, überschreibt dein Text das Preset.

Eine alternative Anime-Kombination aus einem Guss bleibt nach der Einrichtung verfügbar: Wähle **Anime episode director** für den **Animation planner** (Animationsplaner) und **Anime Game video** für den Storyboard video prompt.

## Deinen ersten Zug spielen

Tipp ein, was dein Charakter tut oder sagt, und schick es ab. Der GM antwortet, aktualisiert die Welt und verlangt vielleicht einen Würfelwurf oder beginnt einen Kampf.

Die Sprechblasen-Schaltfläche neben der Schaltfläche für Dateianhänge legt fest, an wen deine Nachricht geht. Ihr Tooltip lautet **Choose who to address** (wähle, wen du ansprichst).

| Modus | Was er macht |
| --- | --- |
| Standard | Deine Nachricht geht als Handlung oder Dialogzeile in die Szene. Der GM und deine Party reagieren innerhalb der Geschichte. |
| **Talk to party** (mit der Party sprechen) | Ergänzt die Markierung `[To the party]` und spricht deine Begleiter an. Erscheint nur, wenn deine Party nicht leer ist. |
| **Talk to GM** (mit dem GM sprechen) | Ergänzt die Markierung `[To the GM]` und fragt den GM außerhalb der Rolle, etwa „Weiß mein Charakter etwas über den Tempel?“ |

Der aktive Modus trägt im Menü die Markierung **On**. Klick denselben Eintrag noch einmal an, um ihn auszuschalten.

<a id="interrupt-the-gm"></a>

### Den GM unterbrechen

Während der GM schreibt, kannst du ihm mit der Schaltfläche **Unterbrechen** ins Wort fallen. Was du eingibst, wird erst gesendet, wenn du es abschickst.

1. Klick auf **Unterbrechen**. Ein Fenster mit dem Titel **Unterbrechung versuchen?** öffnet sich.
2. Wähle eine Option:
   - **Abbrechen** lässt den GM weiterschreiben.
   - **Unterbrechung erzwingen** stoppt die Erzählung sofort. Der GM erfährt nicht, dass du ihn unterbrochen hast. Dein Eingabefeld bekommt einen grünen Rahmen.
   - **Unterbrechung versuchen** startet eine Unterbrechung innerhalb der Geschichte, der sich der GM widersetzen kann. Dein Eingabefeld wird rot, und die App zeigt den Hinweis „Würfeln empfohlen“, während die Würfelschaltfläche pulsiert. Würfeln kann helfen.
3. Schreib deine Nachricht und sende sie.

Wenn du es dir anders überlegst, drück **Fortsetzen**. Damit verwirfst du die vorgemerkte Unterbrechung, und die Erzählung geht weiter.

<a id="the-games-controls"></a>

## Die Bedienelemente des Spiels

Am Computer öffnen sich die Bedienelemente über Schaltflächen nahe der oberen rechten Ecke des Chats. Am Handy findest du sie im verschiebbaren Drei-Punkte-Menü **Chat tools** (Chat-Tools).

| Bedienelement | Was es enthält |
| --- | --- |
| **Game controls** (Spielsteuerung, der Gamecontroller) | **Retry turn**, **Retry scene analysis**, **Retry Music DJ** (wenn Music DJ die Musik spielt) und **Retry assets image generation**. Bei einem Storyboard-Hintergrund außerdem Wiederholung, Wiedergabe/Pause und Stummschaltung. **Edit game data** (Spieldaten bearbeiten) korrigiert gespeicherte Daten von Hand (siehe [Spieldaten von Hand bearbeiten](sessions-and-saves.md#editing-game-data-by-hand)). **Checkpoints** kehrt zu einem früheren Moment zurück (siehe [Wie das Spiel speichert](sessions-and-saves.md#how-your-game-saves)). |
| **Session** (Sitzung, die Feder) | Sitzungsverlauf, Journal und Sitzungssteuerung. Siehe [Game mode: Sitzungen und Spielstände](sessions-and-saves.md). |
| **Volume** (Lautstärke, der Lautsprecher) | Lautstärke für **Master**, **Music**, **Sound effects**, **TTS** und **Ambient**. |
| **Game assets** (Spielressourcen, der Ordner) | Szenenmedien und der Asset browser. Siehe [Game-Assets](game-assets.md). |
| **Connected chat** (verknüpfter Chat) | Erscheint, wenn das Spiel mit einer Conversation verknüpft ist. Siehe [Verknüpfte Chats](../chats/connected-chats.md#switching-between-connected-chats). |

Wähl ein Tool, um es am Computer in einem verschiebbaren Fenster oder am Handy in einem Panel über die ganze Breite zu öffnen. Am Computer ziehst du die Schaltfläche eines Tools, um sie zu verschieben. Am Handy verschiebst du das Drei-Punkte-Menü oder entsperrst es, um die Tools darin neu anzuordnen. Siehe [Steuerungsfenster und ihre Schaltflächen](../chats/windows-and-layouts.md#control-windows-and-their-buttons).

Du kannst ein Bedienelement auch in **Chat settings** behalten. Öffne sein Fenster und wähle **Put back in Chat settings** (zurück in die Chat-Einstellungen). Es erscheint dann dort als aufklappbarer Abschnitt, und über seine Schaltfläche zum Herauslösen wird es wieder ein Fenster. Jedes Spiel speichert deine Auswahl. **Reset view** (Ansicht zurücksetzen) stellt die ursprüngliche Anordnung wieder her.

**Character profiles** (Charakterprofile) bleibt am Computer wie am Handy außerhalb von Chat tools. Zieh seine Porträt-Schaltfläche, wohin du willst, und öffne es dann, um ein Partymitglied zu wählen und seinen Charakterbogen anzusehen oder zu bearbeiten. Am Handy hat auch **Map** (Karte) eine eigene verschiebbare Schaltfläche. Beide folgen deinem Chat-Widget-Stil, speichern ihre Position für dieses Spiel und lassen sich aus ihrem geöffneten Fenster heraus sperren.

<a id="choosing-a-model"></a>

## Ein Modell auswählen

Die Weltgenerierung ist der schwierigste Teil von Game mode. Sie verlangt vom Modell ein einziges langes, striktes JSON-Dokument (ein Textformat, das exakt stimmen muss, sonst kann das Spiel es nicht lesen), in dem kein Feld fehlen darf. Ein Modell, das gut chattet, kann an diesem Schritt trotzdem scheitern.

- Nimm für die Weltgenerierung ein leistungsfähiges, aktuelles Spitzenmodell über ein kostenpflichtiges Konto. Stand 2026 berichten Spielende von guten Ergebnissen mit den Flaggschiff-Stufen der großen Anbieter, etwa Anthropic Claude, OpenAI GPT und Google Gemini. Modellnamen ändern sich häufig – versteh sie also als Beispiele, nicht als feste Liste.
- Die günstigsten Modelle, die wir empfehlen, sind DeepSeek V4 Flash und Claude Haiku 5.5; beide wurden mit Stand vom 31. Oktober 2026 im Spiel getestet.
- Für spätere Züge reicht manchmal ein günstigeres Modell, denn Züge brauchen Erzählung, kein striktes JSON. Vergisst der GM NPCs oder widerspricht er früheren Details, wechsle wieder auf ein stärkeres Modell.
- Meide kostenlose oder automatisch weiterleitende Modelle für die Weltgenerierung. Sie können an ein kleines Modell weiterleiten, das kein gültiges JSON liefern kann. Kleine Open-Weight-Modelle scheitern meist ebenfalls.

Die vollständige Referenz zu den Parametern findest du unter [Generierungsparameter](../prompts/generation-parameters.md).

## Was ein Zug kostet

Game mode stellt drei Arten von KI-Anfragen:

1. **Weltgenerierung.** Einmal, wenn du auf **Welt erstellen** klickst. Eine große Anfrage, die den Weltüberblick, die Startkarte, NPCs, Gruppenbögen und Widgets zurückliefert.
2. **Spielzüge.** Jede Nachricht baut einen frischen Prompt mit dem aktuellen Zustand. Der GM erzählt und aktualisiert die Welt. Die Berechnungen der Kampfrunden übernimmt die Engine, nicht das Modell, so bleiben die Ergebnisse fair.
3. **Sitzungszusammenfassungen.** Beendest du eine Sitzung, schreibt der GM eine Rückschau und Notizen zur Kontinuität. Startest du die nächste, schreibt er eine kurze Überleitung. Ältere Sitzungen werden zu Zusammenfassungen verdichtet, damit lange Kampagnen ins Modell passen.

<a id="optional-tool-planning-and-lore-searches"></a>

## Optionale Tool-Planung und Lorebook-Suche

Öffne während des Spiels **Chat settings → Function calling** (Chat-Einstellungen → Funktionsaufrufe).

- **Let the GM search lore** (GM im Weltwissen suchen lassen) lässt den GM Lorebook-Fakten nach ihrer Bedeutung nachschlagen. Schalte zuerst die Vektorisierung für die Lorebooks ein und vektorisiere ihre Einträge. Die Suche berücksichtigt aktivierte Bücher, Ordner und die Eintragsschalter des jeweiligen Chats. Sie nutzt dein Embedding-Konto und kann eine Modellanfrage hinzufügen. Game-Chats brauchen diesen Schalter für Lorebook-Abfragen, auch wenn **Enable tool use** an ist. Solange er aus ist, ist `search_lorebook` in der Tool-Auswahl nicht verfügbar.
- **Game tool provider** (Anbieter für Game-Tools) steht standardmäßig auf **Same as narrator** (wie der Erzähler), wodurch die normale Tool-Schleife (bis zu vier Tool-Runden pro Zug) erhalten bleibt. Wählst du ein anderes Konto, läuft vor der Erzählung eine separate Planungsanfrage. Dieses Modell wählt die Tools, und der Erzähler erhält ihre Ergebnisse als Text. Das kostet pro Zug eine zusätzliche Anfrage über dieses Konto. Ein günstigeres Modell kann die Kosten senken, wählt aber womöglich andere Tools. Ein einzelner Planungsdurchgang kann keine zweite Abfrage anschließen.
- **Finish rolled turns in one request** (gewürfelte Züge mit einer Anfrage abschließen) ist standardmäßig an und spart bei Zügen mit Würfelwürfen eine Anfrage. Siehe [Game mode: Würfel und Fertigkeitsproben](dice-and-skill-checks.md#finishing-a-rolled-turn-in-one-request).

Claude- und Grok-Abonnementkonten unterstützen keine nativen Tool-Aufrufe. Die Bedienelemente erklären das und bleiben deaktiviert, solange kein unterstützter **Game tool provider** ausgewählt ist. Textbefehle und Würfel-Tags funktionieren weiterhin. Fehlt ein separates Konto oder schlägt seine Anfrage fehl, meldet der Zug den Fehler, statt ohne die Tool-Arbeit zu erzählen.

Teilen sich lokale Modelle begrenzten GPU-Speicher, öffne **Chat settings → Agents** und schalte **Run Game tasks one at a time** (Game-Aufgaben nacheinander ausführen) ein. Erzählung, Agenten und Szenenmedien warten dann innerhalb dieses Game-Chats aufeinander. Die Option ist standardmäßig aus und reserviert die GPU nicht gegenüber anderen Chats oder Anwendungen.

## Agenten aktivieren

Agenten sind optionale KI-Helfer, die neben dem GM mitlaufen. Sie stellen zusätzliche Anfragen und kosten deshalb extra. Um sie zu nutzen, öffne während des Spiels **Chat settings → Agents** und schalte **Enable agents** ein. Zwei sind für Game mode nützlich:

- **Game session keeper** hilft, die Kontinuität über Sitzungen hinweg zu wahren.
- **Music DJ** sucht die Hintergrundmusik aus.

Mit **Review agent outputs** (Agent-Ausgaben prüfen) kannst du prüfen, was ein Agent produziert hat. Siehe [Agenten: KI-Helfer für deine Chats](../agents/agents-overview.md).

## Fehlerbehebung

<a id="world-generation-fails-with-a-json-or-422-error"></a>

### Die Weltgenerierung scheitert mit einem JSON- oder 422-Fehler

Meistens konnte das Modell das vollständige JSON nicht liefern. Probier der Reihe nach Folgendes.

1. Prüf, welches Modell der GM benutzt. Ist es ein kostenloses oder automatisch weiterleitendes Modell, wechsle auf ein leistungsfähiges kostenpflichtiges.
2. Versuch es erneut. Manche Fehlschläge passieren nur einmal.
3. Kürze ein langes Feld für Schauplatz oder Vorlieben. Lange Eingaben lassen weniger Platz für das JSON.

Hat ein Aufruf fast geklappt, bietet Marinara das Fenster **Repair game setup JSON** (JSON der Spieleinrichtung reparieren) mit der Rohausgabe des Modells in einem Editor mit Zeilennummern an. Eine Statuszeile sagt dir, ob das JSON gültig ist, oder zeigt den Parse-Fehler. Klick auf **Format**, um gültiges JSON aufzuräumen, und dann auf **Apply repaired JSON**, um deine Korrektur zu übernehmen, ohne für einen neuen Versuch zu bezahlen. Bei Sitzungszusammenfassungen und anderen strukturierten Aufrufen erscheint ein ähnliches Fenster, etwa **Repair session 2 summary JSON**. Weitere Lösungen findest du unter [Fehlerbehebung in Marinara Engine](../TROUBLESHOOTING.md).

### Der GM erzählt fröhlich, obwohl du einen düsteren Ton gewählt hast

Prüfe, ob **Story style** für das Spiel auf **Standard** steht: **Gentle** hält Rückschläge absichtlich leicht (siehe [Der Erzählstil Gentle](story-settings.md#the-gentle-story-style)). Manche Modelle bleiben gut gelaunt. Trag im Vorlieben-Feld des Assistenten eine klare Anweisung ein, etwa „keep narration grim, do not soften failures“. Oder wechsle auf ein Modell, dessen Grundton zum Ton passt.

<a id="the-model-declines-a-turn"></a>

### Das Modell lehnt einen Zug ab

Die Toast-Meldung **The model declined this request** erscheint, wenn das Modell den Zug nicht schreiben wollte. Manche Modelle lehnen bestimmte Formulierungen in den Richtlinien zur Altersfreigabe eines Spiels, einem Preset oder einer Charakterkarte ab. Versuch der Reihe nach Folgendes:

1. Versuch den Zug erneut. Manche Ablehnungen treten nur einmal auf.
2. Falls du die Richtlinien zur Altersfreigabe bearbeitet hast, öffne **Chat settings → Prompt preset** und setze **Rating guidelines** auf den eingebauten Text zurück.
3. Probier für dieses Spiel ein anderes Modell.
