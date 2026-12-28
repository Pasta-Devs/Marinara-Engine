# Charakterfarben und Roleplay-Werte

Die Bereiche **Farben** und **Game stats** gibt es sowohl im Charakter-Editor als auch im Persona-Editor. Über die Farben legst du fest, wie ein Charakter oder eine Persona im Chat aussieht. Über die Werte richtest du Größen ein, die du mitverfolgen kannst, etwa Gesundheit oder Hunger.

<a id="the-colors-tab"></a>

## Die Farben eines Charakters festlegen

Der Bereich **Farben** stellt drei Farben ein: die Namensfarbe, die Dialogfarbe und die Farbe der Nachrichtenbox. Lass ein Feld leer, damit für diesen Teil die Farbe des App-Themes gilt.

1. Öffne einen Charakter oder eine Persona im zugehörigen Editor.
2. Öffne den Bereich **Farben**.
3. Eine Live-Karte **Preview** (Vorschau) zeigt einen Beispielnamen und eine Beispiel-Sprechblase, darunter stehen die Farbfelder. Die Vorschau aktualisiert sich bei jeder Farbänderung, noch bevor du speicherst.

### Extract Colors from Avatar

**Extract Colors from Avatar** (Farben aus dem Avatar übernehmen) wählt alle drei Farben aus dem Avatarbild. Solange noch kein Avatar vorhanden ist, ist die Schaltfläche deaktiviert und trägt die Beschriftung **Upload an avatar first**. Danach kannst du jede Farbe trotzdem von Hand ändern.

<a id="the-three-colors"></a>

### Die drei Farben

Stell jede Farbe über das Farbfeld ein oder tippe einen Wert ein:

| Feld | Was es einfärbt | Beispielwert |
| --- | --- | --- |
| **Anzeigefarbe des Namens** | Den Namen. Das Feld akzeptiert auch einen Verlauf, siehe unten. | `#f59e0b` |
| **Dialogue Highlight Color** (Hervorhebung für Dialoge) | Text innerhalb von Dialog-Anführungszeichen. | `#ffd700` |
| **Message Box Color** (Farbe der Nachrichtenbox) | Den Hintergrund der Sprechblase im Roleplay-Chat. | `#123456` |

**Anzeigefarbe des Namens** akzeptiert auch einen CSS-Verlauf, also einen weichen Übergang zwischen Farben:

```text
linear-gradient(90deg, #f59e0b, #ef4444)
```

**Other names** (Weitere Namen) findest du im Bereich **Basics** unter **Name**. Dazu gehören Spitznamen, vollständige Namen oder Titel wie `Clark Kent, Kal-El, Mr. Kent`. In Roleplay-Chats erscheinen sie wie der Hauptname in der Namensfarbe. Schalte das pro Chat ein: **Color Character Names in Text** (Charakternamen im Text einfärben) unter **Chat Settings → Characters** (Chat-Einstellungen → Charaktere) und **Color Persona Name in Text** (Persona-Namen im Text einfärben) unter **Chat Settings → Persona**.

Die Transparenz änderst du unter **Settings → Appearance → Roleplay Presentation → Roleplay Messages Background Opacity** (Einstellungen → Darstellung → Roleplay-Darstellung → Deckkraft des Hintergrunds von Roleplay-Nachrichten).

Der Schieberegler skaliert die Transparenz, die in der Farbe der Nachrichtenbox deines Charakters und deiner Persona gespeichert ist: Hat eine Farbe einen eigenen Alpha-Wert (Transparenz), etwa `rgba(255, 255, 255, 0.25)` oder `#FFFFFF40`, verwendet die Sprechblase diesen Wert multipliziert mit dem Wert des Schiebereglers. Deine gespeicherten Farbwerte bleiben, wie sie sind. Namens- und Dialogfarben sind davon nicht betroffen.

Ist **Preset-Farben anwenden** an, bestimmt die Hintergrundfarbe, die du für das Chat-Widget wählst, die Farbe der Sprechblase, und allein der Schieberegler legt ihre Transparenz fest.

Hintergrundeinstellungen benutzerdefinierter Themes und Card CSS können die app-eigene Gestaltung der Sprechblasen weiterhin überschreiben.

<a id="where-your-colors-show"></a>

### Wo die Farben auftauchen

- Die Namensfarbe färbt den angezeigten Namen in den Chat-Nachrichten. Bei einem Charakter färbt sie zusätzlich den Namen in den Tabs der Seitenleiste. Bei einer Persona färbt sie zusätzlich den Namen in den Persona-Auswahllisten.
- Die Dialogfarbe färbt Text innerhalb von Dialog-Anführungszeichen, bei geraden Anführungszeichen ebenso wie bei anderen Anführungsstilen. Unter **Settings** kannst du diesen Text zusätzlich fett darstellen. Conversation-Chats verwenden sie nicht.
- Die Farbe der Nachrichtenbox bestimmt in Roleplay-Chats den Hintergrund der Sprechblasen dieses Charakters oder dieser Persona. Conversation- und Game-Chats verwenden sie nicht.

<a id="the-stats-tab"></a>

## Werte einrichten

Der Bereich **Game stats** legt Zahlen fest wie HP (Lebenspunkte), STR (Stärke) oder eine Hungeranzeige. Schaltest du die Werte ein, schreibt Marinara sie in den Prompt, damit die KI den aktuellen Stand kennt. Die Werte, die du setzt, sind die Startvorgaben für neue Chats. Während des Spiels können Agenten einige davon ändern (siehe [Wie Agenten die Werte aktualisieren](#how-agents-update-your-stats)).

Der Bereich **Game stats** ist bei Charakteren und Personas unterschiedlich aufgebaut.

### Charakterwerte

Ein Charakter hat einen einzigen Schalter, **Enable Roleplay Stats** (Roleplay-Werte aktivieren). Ist er aus, wird darunter nichts angezeigt und nichts gesendet. Ist er an, erscheinen zwei Bereiche:

- **Pools** sind benannte Balken mit aktuellem Wert, Maximum und Farbe. Neue Charaktere starten mit HP und MP, jeweils bei 100 von 100.
- **Attributes** sind benannte Zahlen. Neue Charaktere starten mit STR, DEX, CON, INT, WIS und CHA, jeweils bei 10.

Klick auf **Add** (Hinzufügen), um einen Pool oder ein Attribut anzulegen, und auf das X in einer Zeile, um sie zu entfernen.

<a id="persona-stats"></a>

### Persona-Werte

Der Bereich **Game stats** einer Persona hat zwei getrennte Blöcke mit jeweils eigenem Schalter.

- **Persona Status Bars** (Statusleisten der Persona), eingeschaltet über **Enable Persona Stats** (Persona-Werte aktivieren), führen körperliche und seelische Bedürfnisse mit. Die Startleisten sind Satiety, Energy, Hygiene und Mood, jeweils bei 100 von 100. Unter **Status Bars** hat jede Leiste eine Farbe, ein Symbol, einen Namen und ein Maximum. Klick auf **Add**, um eine anzulegen, und auf das X, um eine zu entfernen.
- **Enable Roleplay Stats** (Roleplay-Werte aktivieren) funktioniert wie bei einer Charakterkarte. Die Persona bekommt **Pools** (Start: HP und MP mit 100 von 100) und **Attributes** (Start: STR, DEX, CON, INT, WIS und CHA mit 10).

<a id="say-what-a-status-bar-means"></a>

#### Festlegen, was eine Statusleiste bedeutet

Klick unter einer Statusleiste auf **More options** (Weitere Optionen), um festzulegen, wie sie funktioniert. Jede Option ist freiwillig. Eine Leiste, die du nicht anpasst, reicht von 0 bis zu ihrem Maximum, und ein niedriger Wert ist der schlechte.

| Option | Was sie bewirkt |
| --- | --- |
| **Minimum** (Minimum) | Der niedrigste Wert der Leiste. Er darf unter 0 liegen. Lass das Feld für 0 leer. |
| **Bad end** (Schlechtes Ende) | **Low is bad** (Niedrig ist schlecht) passt zu einer Leiste wie Energie. **High is bad** (Hoch ist schlecht) passt zu einer Leiste wie Müdigkeit. **Neither** (Keins) passt zu einer Leiste mit guter Mitte, etwa der Körpertemperatur. Die Einstellung bestimmt, wann eine runde Anzeige ihre Warnfarbe zeigt, und der Agent **Persona Stats** liest sie. |
| **Tracking note** (Tracking-Notiz) | Sagt dem Agenten **Persona Stats**, was die Enden der Leiste bedeuten und wie schnell sie sich ändert. Bis zu 2.000 Zeichen. Nur dieser Agent liest sie, nicht das Modell, das die Geschichte schreibt. |
| **Ranges** (Bereiche) | Namen für Teile der Leiste, etwa Ausgeruht, Müde und Erschöpft. Eine Leiste fasst bis zu 20. |

So fügst du einen Bereich hinzu:

1. Klick unter **Ranges** auf **Add range** (Bereich hinzufügen).
2. Stell **From** (Von) und **To** (Bis) ein. Beide Werte gehören zum Bereich.
3. Gib ein **Label** (Bezeichnung) ein. Es steht neben der Leiste, solange der Wert in diesem Bereich liegt.
4. Optional: Beschreib unter **Effect in the story (macros work)** (Wirkung in der Geschichte), was dieser Zustand mit deiner Persona macht, zum Beispiel `Sluggish; yawns and tires more easily.`
5. Optional: Klick auf **Add a color** (Farbe hinzufügen). Die Leiste hat diese Farbe, solange der Wert im Bereich liegt.
6. Speichere die Persona.

Bezeichnung und Wirkung des aktuellen Bereichs stehen im Prompt der Geschichte neben dem Wert der Leiste. Bereiche ohne Wirkung und Bereiche, in denen der Wert nicht liegt, fügen dem Prompt nichts hinzu. [Makros](../prompts/macros.md) in der Wirkung werden für jede Antwort neu ausgefüllt, `{{random::stumbles::yawns}}` kann also jedes Mal ein anderes Wort wählen.

- Überschneiden sich zwei Bereiche, zählt der erste in der Liste.
- Liegt ein Wert zwischen zwei Bereichen, etwa 49,5 zwischen 0–49 und 50–79, zählt der untere Bereich.

Diese Optionen bleiben auf der Karte der Persona. Eine Änderung gilt sofort in jedem Chat mit dieser Persona.

Wird die Bezeichnung des Bereichs nicht angezeigt, prüf, ob die Leiste im Chat genauso heißt wie die Leiste auf der Karte.

#### Statusleisten als JSON kopieren oder einfügen

JSON ist ein reines Textformat für Daten. Damit kopierst du einen ganzen Satz Statusleisten in eine andere Persona oder fügst einen Satz aus einer Anleitung ein.

1. Schalte im Bereich **Game stats** der Persona **Enable Persona Stats** ein.
2. Klick neben **Status Bars** auf **JSON**. Die Leisten erscheinen als Liste, jede mit `name`, `value`, `max` und `color`. `value` ist der Wert, mit dem die Leiste in einem neuen Chat startet.
   Eine Leiste mit [weiteren Optionen](#say-what-a-status-bar-means) hat außerdem `min`, `direction` (`low_bad`, `high_bad` oder `neutral`), `trackingNote` oder `ranges`. Ein Bereich hat `min`, `max` und `label` und kann `color` und `effect` haben.
3. Kopiere den Text oder ersetze ihn durch die Liste, die du haben willst.
4. Klick in der Kopfzeile auf **Save** (Speichern).

Ist der Text kein gültiges JSON, fehlt einer Leiste `name`, `value`, `max` oder `color` oder lässt sich einer ihrer anderen Werte nicht verwenden, steht über dem Textfeld, was du korrigieren musst. Die Leisten bleiben bis dahin, wie sie waren. Um die Leisten wieder als Zeilen zu sehen, klick auf **Fields** (Felder).

<a id="tracker-custom-fields"></a>

### Eigene Tracker-Felder

**Tracker Custom Fields** (eigene Tracker-Felder) sind Textfelder, die die Tracker aktuell halten, zum Beispiel Verletzungen oder ein Ruf. Jedes Feld hat einen Namen und einen Startwert. Es gibt sie bei Charakteren und Personas, und sie funktionieren auch, wenn die Schalter für die Werte aus sind.

- Die Felder eines Charakters werden in jeden neuen Roleplay-Chat mit diesem Charakter kopiert. Der Agent **Character Tracker** aktualisiert sie.
- Für die Felder einer Persona muss beim Agenten **Persona Stats** unter **Persona fields** (Persona-Felder) die Option **Custom fields** (eigene Felder) eingeschaltet sein. Ein Chat, der noch keine Persona-Felder hat, beginnt mit den Namen aus den Einstellungen des Agenten und denen der Persona. Kommt ein Name an beiden Stellen vor, gilt der Startwert der Persona.

So fügst du einer Persona ein Feld hinzu:

1. Such im Bereich **Game stats** der Persona nach **Tracker Custom Fields** und klick auf **Add**.
2. Gib einen **Field name** (Feldname) und einen **Initial value** (Startwert) ein.
3. Optional: Schreib in das Feld darunter, wie der Agent den Wert führen soll, zum Beispiel wann er ihn ändert. Nur der Agent Persona Stats liest diese Notiz.
4. Klick in der Kopfzeile auf **Save**.

Ein Chat, der schon Persona-Felder hat, behält seine eigene Liste, wenn du die Karte änderst oder zu einer anderen Persona wechselst. Um ihm die neuen Felder hinzuzufügen, nimm [Sync from card](../roleplay/hud-and-trackers.md#bring-card-changes-into-a-chat).

<a id="mrpg-picks-on-a-card"></a>

### MRPG-Auswahl auf einer Karte

Beide **Game stats**-Bereiche haben einen Abschnitt **Game Mode** mit einem Block **MRPG** für Spiele mit MRPG-Klassen (also jedes neue Spiel). Die MRPG-Werte jedes Charakters werden in jedem Spiel neu ausgewürfelt. Deshalb stehen auf der Karte keine Zahlen, sondern nur drei Festlegungen. Ein Assistent fragt sie Schritt für Schritt ab:

1. **Tree** (Baum): der Baum, in dem der Charakter beginnt. **Auto** leitet ihn aus Beschreibung und Persönlichkeit der Karte ab und zeigt den daraus ermittelten Baum an.
2. **Stark in**: bis zu zwei Werte, die bei diesem Charakter schneller steigen. Der Assistent zeigt, was jeder Wert bewirkt.
3. **Schwach in**: ein Wert, der langsamer steigt, oder keiner.
4. **Übersicht**: die Klasse, mit der der Charakter in einem neuen Spiel auf Stufe 1 beginnt, mit seiner Kampfreihe, allen Werten, MP und Stamina.

Jede Festlegung bleibt erhalten, sobald du sie triffst. Mit **Zurück**, **Weiter** und den Schrittnamen wechselst du zwischen den Schritten. Klick im letzten Schritt auf **Fertig**. Danach zeigt der Block die Übersicht: die Startklasse und ihre Werte, wobei die starken und schwachen markiert sind. Mit **Bearbeiten** öffnest du den Assistenten erneut. Speichere die Karte wie gewohnt, um die Änderungen zu behalten.

Die Auswahl unter **Stark in** und **Schwach in** macht es in jedem Spiel wahrscheinlicher oder unwahrscheinlicher, dass bestimmte Werte steigen. Sein Schwesterbaum ergibt sich im Spiel aus seinem Temperament, nicht aus der Karte. Siehe [Game Mode: MRPG-Klassen](../game/mrpg-classes.md#choose-a-characters-trees).

Die **Roleplay Stats** (Roleplay-Werte) unter dem Block sind die oben beschriebenen Pools und Attribute. Roleplay-Chats und Legacy-Spiele verwenden sie. Ein MRPG-Spiel verwendet stattdessen den MRPG-Block und erstellt daraus nie einen Bogen.

<a id="game-mode-icon"></a>

### Symbol für Game Mode

Beide **Game stats**-Bereiche haben einen Block **Game Mode Icon** (Symbol für Game Mode). Er legt das Bild auf dem runden Token dieses Charakters oder dieser Persona fest, das bei einem Kampf in Game Mode auf dem Spielfeld erscheint. Ein kleines Token neben den Optionen zeigt als Vorschau, wie es auf dem Spielfeld aussehen wird.

- **Avatar** ist der Standard. Es verwendet den Avatar oder, wenn keiner vorhanden ist, die Initialen.
- **Custom image** (eigenes Bild) verwendet ein Bild aus der Galerie der Karte. Wähle eines der dort angezeigten Bilder oder lade ein neues hoch, das der Galerie hinzugefügt wird. Speichere die Karte einmal, bevor du diese Option nutzt.
- **Initials** (Initialen) zeigt immer die Initialen, auch wenn ein Avatar vorhanden ist.

Dasselbe Bild erscheint für diesen Charakter auch in den anderen Kampfstilen. Löschst du das ausgewählte Bild aus der Galerie, weist der Block darauf hin. Wähle ein anderes oder wechsle zurück zu **Avatar**.

<a id="ruleset-sheets"></a>

### Regelsatzbögen

Ist ein Game-Mode-Regelsatz installiert, etwa 5e (SRD 5.1), bekommen beide **Game stats**-Bereiche unter den Bereichen oben einen Block **Ruleset sheets** (Regelsatzbögen). Er hat einen aufklappbaren Eintrag je installiertem Regelsatz. Er erscheint auch, wenn eine Karte noch einen Bogen für einen Regelsatz enthält, den du nicht mehr hast.

Ein Bogen ist die Startkonfiguration dieses Charakters für diesen Regelsatz. Ein neues Spiel mit dem Regelsatz übernimmt eine Kopie davon. Änderungen im Spiel bleiben in diesem Spiel und gelangen nie zurück auf die Karte.

1. Klapp den Eintrag auf und klick auf **Bogen hinzufügen**. Du bekommst einen leeren Bogen, in dem jeder Wert auf dem Standard des Regelsatzes steht.
2. Füll ihn aus. Der Aufbau kommt vom Regelsatz: Attributswerte mit ihren Modifikatoren, nach Abschnitten gruppierte Felder, Listen wie Angriffe und Zauber sowie Fertigkeiten und Rettungswürfe mit einer Ausbildungsstufe und einem Zusatzbonus. Berechnete Werte wie ein Übungsbonus oder die passive Wahrnehmung aktualisieren sich beim Tippen und lassen sich nicht bearbeiten.
3. Speichere Charakter oder Persona wie gewohnt.

Du kannst auch Professor Mari bitten, einen Bogen auszufüllen oder zu ändern, etwa: „Gib Rook einen Brawn-Wert von 2 und füge Rooks Ausrüstung ein Brecheisen hinzu.“ Sie schreibt nur den Bogen dieses Regelsatzes, hält jeden Wert innerhalb der Grenzen des Regelsatzes und zeigt die Änderung auf einer Änderungskarte.

Manche Regelsätze bringen fertige Zauber, Angriffe und Merkmale mit. Listen, die sie füllen, haben eine Schaltfläche **Aus dem Katalog hinzufügen**, die eine durchsuchbare Auswahl öffnet. Die Zeilen, die sie hinzufügt, sind Kopien, die du wie jede andere bearbeiten kannst.

- Manche Zellen füllt der Regelsatz aus, etwa eine Anzahl von Anwendungen, die von einem Attributswert abhängt, oder eine Klassenressource, die mit der Stufe wächst. Du kannst diese Zellen sehen, aber nichts darin eingeben. Sie zeigen den Hinweis „Vom Regelsatz festgelegt“ und werden bei jeder Bearbeitung des Bogens neu berechnet.
- Hat sich der Text des Regelsatzes für eine dieser Zeilen geändert, seit du sie ausgewählt hast, nennt eine Zeile unter der Liste, wie viele Zeilen neueren Text haben, zusammen mit der Schaltfläche **Prüfen**. Die Prüfung zeigt jede Zeile mit deinem Text neben dem des Regelsatzes und mit einem Häkchen pro Zeile. **Auswahl aktualisieren** schreibt nur die angehakten Zeilen. Verglichen wird nur Text. Zahlen, Schalter und alles, was du in eine andere Spalte getippt hast, bleiben unberührt.

Ein Bogen für einen Regelsatz, den du nicht installiert hast, bleibt erhalten. Er erscheint als eine Zeile mit der Schaltfläche **Entfernen** und wird nie an die KI geschickt. Sobald du den Regelsatz installierst, kannst du ihn wieder bearbeiten. Beim Export der Karte wird er mit exportiert. Ein Bogen für einen installierten Regelsatz, den diese Version nicht lesen kann, etwa einer, den eine neuere Version gespeichert hat, bleibt ebenfalls unverändert erhalten. Sein Eintrag bietet nur **Diesen Bogen entfernen** an, damit ein neuer Bogen ihn nie versehentlich überschreibt. Jeder Bogen darf höchstens 64 KB groß sein.

Regelsatzbögen sind unabhängig von **Enable Roleplay Stats**. Ein Spiel mit den eigenen Regeln von Marinara ignoriert sie. Ein Spiel mit Regelsatz nutzt für seine Proben den Bogen statt der Attribute oben.

<a id="how-agents-update-your-stats"></a>

## Wie Agenten die Werte aktualisieren

Der Bereich **Game stats** legt den Startzustand des Chats fest. Agenten aktualisieren nur Werte, die zu einem Tracker gehören.

| Wert | Wer ihn ändert |
| --- | --- |
| **Pools** eines Charakters wie HP | Der Agent **Character Tracker**, abhängig von Kämpfen, Heilung und Ereignissen der Geschichte. Die Persona des Spielers verfolgt er nicht. |
| **Persona Status Bars** | Der Agent **Persona Stats**, nach jeder Nachricht. |
| **Pools** der Persona wie HP | Der Agent **Persona Stats**, wenn **RPG pools** (RPG-Ressourcen) unter seinen **Persona fields** (Persona-Felder) eingeschaltet ist. Jeder Chat beginnt mit den hier eingestellten Werten. |
| **Tracker Custom Fields** | Bei Charakteren der Agent **Character Tracker**. Bei deiner Persona der Agent **Persona Stats**, wenn **Custom fields** unter seinen **Persona fields** eingeschaltet ist. |
| **Roleplay-Werte** wie STR und DEX | Kein Agent. Sie werden mit der Karte für Kampf und Game Mode mitgeschickt sowie für optionale Würfe in Roleplay oder Game Mode. |

Schaltest du den passenden Agenten nicht ein, bleiben die Tracker-Werte auf den Standardwerten, die du gesetzt hast. Der Bereich **Game stats** allein aktualisiert während des Spiels nichts. Wie du diese Agenten einschaltest, steht unter [Referenz der herunterladbaren Agenten](../agents/built-in-agents.md).

## Wie die Werte im HUD erscheinen

Eingeschaltete Werte erscheinen während eines Chats im HUD. Das HUD ist das kleine Panel mit deinen aktuellen Werten. Balken erscheinen als farbcodierte Verläufe. Eine Statusleiste zeigt außerdem die Bezeichnung ihres aktuellen [Bereichs](#say-what-a-status-bar-means) und, wenn ihr Minimum nicht 0 ist, beide Enden. Wie du das HUD verschiebst oder ausblendest, steht unter [HUD und Tracker](../roleplay/hud-and-trackers.md).

## Verwandte Anleitungen

- [Charaktere anlegen und bearbeiten](creating-and-editing-characters.md)
- [Personas](personas.md)
- [HUD und Tracker](../roleplay/hud-and-trackers.md)
- [Referenz der herunterladbaren Agenten](../agents/built-in-agents.md)
