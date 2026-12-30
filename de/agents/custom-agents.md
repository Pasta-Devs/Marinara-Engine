# Eigene Agenten erstellen

Ein eigener Agent ist ein Helfer, den du selbst schreibst: Du legst seine Anweisungen fest, wann er läuft und was er ändern darf. Bau einen, wenn kein [herunterladbarer Agent](built-in-agents.md) das tut, was du willst. Ist ein installierter Agent nah dran, zeig im Panel **Agents** (Agenten) auf seine Karte und klick auf **Copy agent** (Agent kopieren). So bekommst du eine bearbeitbare Kopie.

Bevor du loslegst: Lies [Agenten: KI-Helfer für deine Chats](agents-overview.md). Ein Agent, den du baust, läuft noch nicht von allein. Du fügst ihn anschließend einem Chat hinzu. Eigene Agenten funktionieren in allen Chat-Modi.

## Einen eigenen Agenten erstellen

1. Öffne das Panel **Agents**.
2. Klick oben auf **Add** (Hinzufügen), das Plus-Symbol. Der ganzseitige Agent-Editor öffnet sich.
3. Trag im Titelfeld einen Namen ein, zum Beispiel `Weather Reporter`.
4. Fülle **Description** (Beschreibung) und **Author** (Autor) aus.
5. Wähle eine **Pipeline phase** (Pipeline-Phase; siehe [Pipeline phase](#pipeline-phase)).
6. Schalte unter **Custom agent abilities** (Fähigkeiten eigener Agenten) die Fähigkeiten ein, die der Agent braucht.
7. Wähle einen **Result type** (Ergebnistyp), der zu dem passt, was der Agent erzeugt. Bist du unsicher, nimm **Context injection**. Dieser Typ braucht keine Fähigkeit und kein festes Ausgabeformat.
8. Schreib die Anweisungen des Agenten unter **Prompt template** (Prompt-Vorlage).
9. Klick oben in der Leiste auf **Save** (Speichern). Ein grünes **Saved**-Badge erscheint.

Der Agent erscheint jetzt im Bereich **Custom agents** (Eigene Agenten) des Panels **Agents**. Zum Einsetzen öffnest du einen Chat, gehst zu **Chat settings** (Chat-Einstellungen), schaltest **Enable agents** (Agenten aktivieren) ein und fügst den Agenten aus **Custom agents** hinzu.

## Pipeline phase

Die **Pipeline phase** legt fest, wann der Agent läuft.

- **Pre-generation**: vor der Antwort. Der Agent kann Kontext ergänzen oder den Prompt verändern.
- **Parallel**: gleichzeitig mit der Antwort. Die fertige Antwort sieht er nicht.
- **Post-processing**: nach der Antwort. Der Agent kann die Antwort lesen und sie bei manchen Ergebnistypen bearbeiten.

Manche Ergebnistypen erzwingen eine Phase. **Text rewrite** stellt auf **Post-processing** um. **Prompt patch** und **Character activity** stellen auf **Pre-generation** um.

Agenten in der Phase **Post-processing** bekommen zusätzlich den Bereich **Turn data access** (Zugriff auf Zugdaten) mit zwei Schaltern: **Pre-generation injections** und **Parallel agent results**. Schalte sie ein, damit der Agent lesen kann, was andere Agenten im selben Zug erzeugt haben.

## Custom agent abilities

Fähigkeiten sind Befugnisse, die du bewusst freischaltest. Jede bleibt gesperrt, bis du ihren Schalter einschaltest.

- **Create lorebooks** (Lorebooks erstellen): ein neues, vom Agenten erzeugtes Lorebook anlegen, wenn seine Lore-Ausgabe kein Ziel hat.
- **Edit lorebooks** (Lorebooks bearbeiten): Lorebook-Einträge schreiben oder Lorebook-Aktualisierungen als Ergebnis liefern.
- **Edit chat messages** (Chat-Nachrichten bearbeiten): den generierten Nachrichtentext ersetzen oder ihm Auswahlmöglichkeiten zum Weitermachen anhängen.
- **Edit trackers** (Tracker bearbeiten): den Zustand von Spiel-, Charakter-, Persona- oder eigenen Trackern aktualisieren.
- **Change frontend styling** (Gestaltung der Oberfläche ändern): während der Generierung einen zeitweiligen visuellen Stil anwenden.
- **Change chat backgrounds** (Chat-Hintergründe ändern): den Hintergrund eines Chats ändern und speichern.
- **Change character sprites** (Charakter-Sprites ändern): die im Chat gezeigten Gesichtsausdrücke von Charakteren und Personas ändern.
- **Control media playback** (Medienwiedergabe steuern): Spotify, YouTube oder lokale Musik steuern.
- **Control haptic devices** (Haptische Geräte steuern): begrenzte Befehle an ein verbundenes haptisches Gerät schicken.
- **Edit about me details** („Über mich“-Details bearbeiten): den chatspezifischen About-Me-Text ändern. Änderungen an der öffentlichen Karte brauchen weiterhin deine Freigabe.
- **Trigger image generation** (Bildgenerierung auslösen): einen Bild-Prompt an die Bildgenerierung schicken.
- **Access vectors and embeddings** (Auf Vektoren und Embeddings zugreifen): Vektor-Kontext nutzen. Mit Vektoren kann Marinara Text nach seiner Bedeutung durchsuchen.
- **Edit the main prompt** (Haupt-Prompt bearbeiten): den Prompt bearbeiten, der an das Hauptmodell geht.
- **Create character cards** (Charakterkarten erstellen): eine neue Charakterkarte vorschlagen. Sie wird erst gespeichert, wenn du sie geprüft und angenommen hast.
- **Choose active chat characters** (Aktive Chat-Charaktere wählen): auswählen, welche angehängten Charaktere für die aktuelle Antwort in Conversation oder Roleplay aktiv sind.

Schaltest du **Edit lorebooks** ein, erscheint der Bereich **Lorebook writer**. Schalte dort **Allow lorebook entry writes** ein und wähle unter **Target lorebook** ein Lorebook aus. Der Agent darf nur in dieses Lorebook schreiben.

## Result type

Der **Result type** sagt Marinara, wie die Antwort des Agenten zu lesen ist. Die meisten Typen erwarten JSON, ein Textformat mit geschweiften Klammern und Anführungszeichen. Ein Typ bleibt ausgegraut, bis du die Fähigkeit einschaltest, die er braucht.

Typen, die keine Fähigkeit brauchen:

- **Context injection**: fügt vor der Generierung Text ein oder hält danach eine Notiz fest. Der einfachste Einstieg.

Typen, die **Edit chat messages** brauchen:

- **Text rewrite**: ersetzt nach der Antwort den Nachrichtentext.
- **Interactive choices**: hängt der Nachricht Auswahlmöglichkeiten zum Weitermachen an.

Typen, die **Edit trackers** brauchen (das genaue Format steht unter [Was ein Tracker-Agent zurückgeben kann](#what-a-tracker-agent-may-return)):

- **Character Tracker**: aktualisiert die anwesenden Charaktere.
- **Persona Stats**: aktualisiert die Statusbalken und die Statuszeile deiner Persona.
- **Custom Tracker**: aktualisiert die Felder deines eigenen Trackers, über einzelne Änderungen oder als ganze neue Liste.
- **Inventory Tracker**: aktualisiert Währungen, angelegte Ausrüstung und mitgeführte Gegenstände.
- **Game state**: aktualisiert Spieldaten nach Art des Weltzustands.

Weitere Typen, jeweils mit eigener Fähigkeit:

- **Lorebook update** (Edit lorebooks oder Create lorebooks): erstellt oder aktualisiert Lorebook-Einträge.
- **Image prompt** (Trigger image generation): lässt die Bildgenerierung eine Szene zeichnen.
- **Prompt patch** (Edit the main prompt): ergänzt Prompt-Abschnitte, stellt sie voran oder ersetzt sie.
- **Frontend style** (Change frontend styling): wendet einen zeitweiligen Stileffekt an.
- **Background change** (Change chat backgrounds): wählt einen verfügbaren Hintergrund aus und speichert ihn.
- **Sprite change** (Change character sprites): ändert die im Chat gezeigten Gesichtsausdrücke.
- **Spotify control**, **YouTube control**, **Local music control** (Control media playback): steuern die Wiedergabe.
- **Haptic command** (Control haptic devices): schickt einen begrenzten Befehl an ein haptisches Gerät.
- **About me update** (Edit about me details): aktualisiert den chatspezifischen About-Me-Text und schlägt öffentliche Änderungen vor.
- **Character card creation** (Create character cards): schlägt eine bearbeitbare Charakterkarte zur Freigabe vor.
- **Character activity** (Choose active chat characters): wählt die Charakterkarten aus, die für die aktuelle Antwort genutzt werden. Dieser Typ läuft vor der Antwort und muss mindestens einen angehängten Charakter auswählen.

<a id="what-a-tracker-agent-may-return"></a>

### Was ein Tracker-Agent zurückgeben kann

Ein Agent, der einen Tracker bearbeitet, kann nur die Änderungen zurückgeben oder eine ganze neue Liste. Änderungen sind kürzer, und der Agent kann kein Feld löschen, indem er es weglässt. Die Beispiele gelten für **Custom Tracker**. Sie gehen von drei Feldern aus: `Coins` ist 12, `Torches` ist 3 und `Reputation` ist neutral.

Für Änderungen kommen geänderte und neue Felder unter `updates` und die Namen der zu löschenden Felder unter `removed`. Das eine geht auch ohne das andere. Diese Antwort ändert `Coins`, fügt `Rations` hinzu, löscht `Torches` und lässt `Reputation`, wie es ist:

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

Die Kurzform lässt `fields` weg und bewirkt dasselbe:

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

Um alle Felder zu ersetzen, gibt der Agent eine Liste zurück. Nach dieser Antwort sind nur noch `Coins` und `Rations` übrig. Eine leere Liste löscht alle Felder:

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

Hat sich nichts geändert, kann der Agent `{}` zurückgeben.

- **Namen**: Marinara findet ein Feld über seinen Namen. Groß- und Kleinschreibung sowie zusätzliche Leerzeichen spielen keine Rolle. Ein Feld ohne Namen wird ignoriert. Eine ganze Liste speichert jeden Namen so, wie der Agent ihn geschrieben hat, außer bei einem Feld mit einer Sperre. Verlange deshalb die genauen Namen.
- **Werte**: Text gehört in Anführungszeichen. Eine Zahl geht mit oder ohne: Marinara speichert `10` als den Text `"10"`.
- **Sperren**: Ein [gesperrter](../roleplay/hud-and-trackers.md#lock-mode) Wert bleibt, wie er ist. Weder `removed` noch eine Liste ohne das Feld löscht ihn. Das gilt für alle Tracker-Ergebnistypen.
- **Phase**: Wähle **Parallel** oder **Post-processing**. Das Tracker-Ergebnis eines Agenten in der Phase **Pre-generation** speichert Marinara nicht, und der Editor zeigt einen Hinweis, wenn du beides kombinierst.
- **Wo es erscheint**: In Roleplay erscheint im [HUD](../roleplay/hud-and-trackers.md#the-hud-widgets), was der Agent speichert, und es geht in den Hauptprompt ein. Den passenden herunterladbaren Tracker brauchst du dafür nicht. Du kannst die Werte dort bearbeiten und sperren. Bei **Persona Stats** bestimmen die Schalter unter **Persona fields** des Agenten selbst, was erscheint, solange der herunterladbare Agent **Persona Stats** ausgeschaltet ist.

Die anderen Typen funktionieren genauso, mit diesen Unterschieden:

- **Character Tracker**: Der Schlüssel ist `presentCharacters`. Marinara findet einen Charakter über `characterId` oder, wenn der Agent keine ID angibt, über `name`. Angaben, die in `updates` fehlen, bleiben erhalten. Eine ganze Liste entfernt die Charaktere, die sie weglässt. Bei den übrigen behält sie nur die genannten Angaben, dazu eigene Felder und Charakterwerte. Eine leere Liste ändert nichts.
- **Persona Stats**: Die Schlüssel sind `stats` für die Statusbalken und `status` für die Statuszeile. Der Agent kann nur den Wert von Balken ändern, die deine Persona hat. Eine Liste wirkt wie `updates`, weggelassene Balken bleiben also erhalten. Neue Balken und `removed` werden ignoriert. Ein Wert über dem Maximum des Balkens wird auf das Maximum gesenkt, ein Wert unter seinem Minimum (0, wenn die Karte der Persona kein anderes festlegt) auf das Minimum angehoben. `pools`, `outfit` und `customFields` funktionieren, wenn ihre Schalter unter **Persona fields** (Persona-Felder) eingeschaltet sind.
- **Inventory Tracker**: Die Schlüssel sind `currencies`, `equipped` und `inventory`. Jeder nimmt Änderungen oder eine ganze Liste an, und ein weggelassener Schlüssel behält seine Einträge. Ein Gegenstand, der zu `equipped` hinzukommt, verschwindet aus `inventory`. Die Kurzform funktioniert nur bei Einträgen, die schon erfasst sind. Schon ein Eintrag ohne Namen oder mit einem `qty` unter 1 führt dazu, dass Marinara die ganze Antwort ablehnt.
- **Game state**: Die Schlüssel sind `date`, `time`, `location`, `weather`, `temperature` und `worldCustomFields`. Ein Schlüssel, der fehlt oder `null` ist, bleibt, wie er ist. In `worldCustomFields` behält eine Liste die Felder, die sie weglässt. Nur `removed` löscht also ein Feld. Die Kurzform bewirkt hier nichts.

### Einen Tracker-Agenten die aktuellen Werte lesen lassen

Ein neuer eigener Agent sieht die Tracker nicht. Stell unter **Context sources** (Kontextquellen) die Einstellung **Tracker data** (Tracker-Daten) auf **All** (Alle), oder stell sie auf **Pick** (Auswählen) und wähle Bereiche wie **Custom fields** (Eigene Felder). Der Agent bekommt dann die Werte von vor der Antwort als JSON in `<current_game_state>`. Wenn **Custom fields** ausgewählt ist, sieht das so aus:

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks` führt die gesperrten Werte auf. Diese Namen kannst du in deiner **Prompt template** verwenden, zum Beispiel: „Aktualisiere die Felder in `customTrackerFields`, die sich geändert haben. Verwende ihre genauen Namen.“

### Steuerelemente für Bildagenten in einem Chat

Ein Agent mit der Fähigkeit **Trigger image generation** erhält unter **Chat settings → Agents → Custom agents** zwei zusätzliche Steuerelemente.

- **Image model** (Bildmodell): überschreibt nur für diesen Agenten in diesem Chat die Bildverbindung. Belass es auf **Agent default** (Agent-Standard), um die eigene Einstellung des Agenten zu behalten. Der **Image style** des Chats gilt auch für Bilder eigener Agenten.
- **Camera button**: erzeugt sofort ein Bild, ohne auf Aktivierungs-Schlüsselwörter zu warten. Lehnt die Vorlage des Agenten es ab, einen Prompt zu schreiben, erhältst du statt eines Bildes eine Fehlermeldung.

## Activation keywords

Standardmäßig läuft ein Agent in seinem normalen Takt (der Takt bestimmt, wie oft er läuft). Mit **Activation keywords** (Aktivierungs-Schlüsselwörter) wird der Agent übersprungen, solange die Szene nicht dazu passt. Das spart Tokens.

1. Trag unter **Activation keywords** ein Schlüsselwort oder eine Wendung pro Zeile ein, etwa `tavern` oder `secret door`.
2. Stell **Scan depth** (Scan-Tiefe) auf die Anzahl der letzten Nachrichten, die durchsucht werden. Der Standard ist 5, das Maximum 200.

Der Agent läuft dann nur, wenn in diesen Nachrichten ein Schlüsselwort vorkommt. Lass das Feld leer, um den Filter auszuschalten. Takt und eine eventuelle Aktivierungsfrage gelten weiterhin.

Herunterladbare Agenten haben denselben Abschnitt. Siehe [Aktivierungs-Schlüsselwörter und Fragen](built-in-agents.md#activation-keywords-and-questions).

## Tools anhängen

Ein Agent kann Tools aufrufen: Funktionen, die die KI ausführt, um etwas abzurufen oder zu ändern, und deren Ergebnis sie anschließend zurückliest. Das nennt sich auch Function calling.

1. Öffne im Agent-Editor **Tools / Function calling** und schalte jedes Tool ein, das du willst. Die Liste enthält mitgelieferte Tools und deine eigenen. Wie du eines baust, steht unter [Eigene Tools](../extending/custom-tools.md).
2. Öffne in den **Chat settings** den Bereich **Function calling** und schalte **Enable tool use** (Tool-Nutzung aktivieren) ein. Ohne diese Einstellung bleiben die Tools des Agenten aus.

Importierte Agenten bekommen nie Tool-Zugriff. Sieh dir einen importierten Agenten an und wähle seine Tools dann selbst aus.

Ein Agent bekommt pro Lauf höchstens 16 Runden mit Tool-Aufrufen (weniger, wenn `MAX_TOOL_ROUNDS` auf dem Server niedriger ist) und antwortet danach mit dem, was er hat. Ein Modell, das jeweils nur ein Tool aufruft, verbraucht für jeden Aufruf eine Runde. Ein Agent, der viele Einträge speichert, sollte deshalb mehrere Aufrufe in einer Antwort absetzen. Ein Backfill-Lauf für Lorebooks bekommt bis zu 64 Runden.

## Named prompt options

Ein Agent kann mehrere Prompt-Varianten haben. So wählt jeder Chat eine davon aus, ohne dass du den Agenten bearbeitest.

1. Suche unter **Prompt template** den Bereich **Named prompt options** (benannte Prompt-Varianten).
2. Klick auf **Add option** (Variante hinzufügen).
3. Gib der Variante einen Namen und eine kurze Beschreibung und schreib dann ihren vollständigen Prompt.

Fügt jemand den Agenten einem Chat hinzu, listet ein Dropdown-Menü **Prompt mode** deine Varianten auf. Fügst du keine Varianten hinzu, ist nur der Standard-Prompt verfügbar.

<a id="other-settings"></a>

## Weitere Einstellungen

- **Model override** (Modell überschreiben): Nutze für diesen Agenten ein anderes Modell, zum Beispiel ein günstigeres. Bleibt das Feld leer, nutzt er das Modell der Aufgabe **Agents** oder, wenn es keines gibt, das Modell des Chats. Der Agent sendet die auf dieser Verbindung gespeicherten Generierungsparameter. Siehe [Parameter für Agenten](../prompts/generation-parameters.md#parameters-for-agents).
- **Agent budget** (Agent-Budget): **Context size** gibt an, wie viele der letzten Nachrichten der Agent liest (Standard 5). Er liest jede Nachricht vollständig. Passen nicht alle in den Kontext des Modells, fallen die ältesten zuerst weg. **Max output tokens** ist die Anzahl der Tokens, die für die Antwort des Agenten reserviert werden (Standard 4.096, von 128 bis 32.768).
- **Add as prompt section** (Als Prompt-Abschnitt hinzufügen): macht die jüngste Ausgabe des Agenten als Abschnitt verfügbar, den du in ein Prompt-Preset einfügen kannst.
- **Context sources** (Kontextquellen): Was der Agent außer seinen Anweisungen liest. **Characters** (Charaktere) und **Persona** bieten jeweils drei Optionen: **Off** (Aus), **Full card** (Ganze Karte) oder **Public face** (Öffentliches Profil). **Public face** sendet nur den Namen und das Feld **Public face** der Karte. Ist das Feld leer, wird nur der Name gesendet. Wie du es ausfüllst, steht unter [Persönlichkeit & Geschichte](../characters/creating-and-editing-characters.md#personality--story). Teilen sich mehrere Agenten eine Anfrage, gilt für jede Quelle die umfangreichste gewählte Option: zuerst **Full card**, dann **Public face**, dann **Off**.
- **Vorherige Ausgabe** (unter **Context sources**): Der Agent liest seine eigene letzte erfolgreiche Ausgabe. Mit **JSON-Kontextausgabe** gibst du `{"text":"main prompt content","agent-context":"private continuation context"}` zurück. Nur `text` geht in den Haupt-Prompt ein. **Ausgabe als Spoiler verbergen** hält gespeicherte Ausgaben eingeklappt. Bei Neugenerierungen wird der ersetzte Zug ausgelassen; gelöschte Nachrichten und inaktive Swipes können keinen Kontext liefern.

Makros wie `{{user}}` und `{{char}}` funktionieren in der **Prompt template**. Siehe [Makros](../prompts/macros.md).

## Ein durchgespieltes Beispiel

Dieser Agent schreibt jede Antwort in britisches Englisch um.

1. Nenn ihn `British English Editor`.
2. Schalte unter **Custom agent abilities** die Fähigkeit **Edit chat messages** ein.
3. Wähle unter **Result type** den Typ **Text rewrite**. Die Phase springt auf **Post-processing**.
4. Füge das hier in die **Prompt template** ein:

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. Klick auf **Save**.
6. Öffne einen Roleplay-Chat, schalte in den **Chat settings** **Enable agents** ein und füge den Agenten aus **Custom agents** hinzu.

Nach jeder Antwort liefert der Agent JSON wie dieses:

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinara ersetzt die Antwort durch `editedText`. Die Notizen aus `changes` erscheinen als kurze Zusammenfassung.

<a id="import-and-export-agents"></a>

## Agenten importieren und exportieren

Um einen Agenten zu exportieren, klickst du im Editor oben in der Leiste auf **Export agent** (Agent exportieren), das Upload-Symbol. Die Datei enthält Prompt und Einstellungen des Agenten, aber nie Definitionen eigener Tools. Für mehrere Agenten nutzt du **Select agents** (Agenten auswählen) im Menü **⋯** des Panels **Agents**, markierst sie und exportierst sie.

Externe Importe sind standardmäßig gesperrt.

1. Öffne **Settings → Advanced → Danger zone** und schalte **Allow custom agent imports** (Import eigener Agenten erlauben) ein. Eine Änderung an der `.env` ist nicht nötig.
2. Klick im Panel **Agents** auf **Import / Export** (Importieren / Exportieren), dann auf **Import** (Importieren), und wähle Agent-Dateien oder einen Ordner. Wie du Agenten stattdessen mit einem Repository synchronisierst, steht unter [Ein eigenes Agenten-Repository hinzufügen](agent-repositories.md#add-a-custom-agent-repository).
3. Prüf die Liste der Berechtigungen, die Marinara anzeigt. Bestätige nur, was der Agent braucht. Nicht angehakte Fähigkeiten bleiben gesperrt.

Diese Sperre betrifft nur Agenten aus Dateien, Ordnern oder eigenen Repositories. Agenten, die du selbst anlegst, und offizielle Agenten aus **Agent organizer** (Agentenverwaltung) funktionieren ganz normal. Jede importierte Datei bekommt eine neue eigene Identität und kann deshalb keinen offiziellen Agenten ersetzen.

Zur Sicherheit ignoriert Marinara mitgelieferte Funktionen, entfernt Tool-Auswahlen, bereinigt temporäres CSS und prüft die freigegebenen Fähigkeiten, bevor ein importierter Agent Nachrichten, Tracker, Lorebooks, Hintergründe, Sprites, Medien, haptische Geräte, About-Me-Daten, Prompts oder Bilder ändern darf. Importiere vertrauenswürdige Funktionen getrennt, sieh sie durch und häng sie dem Agenten selbst an. Schaltest du den Schalter in der **Danger zone** wieder aus, laufen importierte Agenten nicht mehr.

<a id="activation-questions"></a>

## Aktivierungsfragen

Eine Aktivierungsfrage prüft, ob die jüngste Szene deinen Agenten braucht. Sie erkennt Umschreibungen, die Schlüsselwörter übersehen. Dafür braucht sie ein **Decision model** (Entscheidungsmodell), ein kleines Modell, das Ja-Nein-Fragen beantwortet. Wähle es im Panel Connections aus. Siehe [Decision-Modelle](../connections/decision-models.md). Steht **Decision model** auf **None**, dem Standard, bleiben die Fragefelder deaktiviert, und ein Agent mit einer Frage läuft so, als hätte er keine.

1. Öffne den eigenen Agenten.
2. Gib eine **Question** (Frage) mit bis zu 500 Zeichen ein. Die Makros `{{user}}` und `{{char}}` funktionieren darin.
3. Setze **Run when probability is at least** (ab dieser Wahrscheinlichkeit ausführen) auf die Schwelle für diesen Agenten. Der Agent läuft, wenn die Wahrscheinlichkeit für „ja“ die Schwelle erreicht; höhere Werte überspringen also mehr Läufe. Der Editor zeigt einen empfohlenen Wert für dein Modell: 0,5 für lokale Chat-Modelle und Decision-Konten, 0,3 oder 0,5 für die meisten eingebauten Decision-Modelle oder 0,1 für die eingebauten Open-Jev-Modelle. Prüf ihn an deinen eigenen Chats, nachdem du das Modell gewechselt hast. Siehe [Schwellenwerte](../connections/decision-models.md#thresholds).
4. Optional: Wähle unter **Dem Entscheidungsmodell zeigen** **Bilder** (die neuesten 1 bis 3) oder **Clips**, die das Modell bei der Frage ansehen soll, und unter **Nur fragen bei Bild oder Clip in** die Anzahl der neuesten Nachrichten. Dafür brauchst du ein eingebautes Decision-Modell, das sie lesen kann (Liquid d1, Valen oder Winnow, für Clips die vollständige Version von Valen); sonst ist die Einstellung ausgegraut. Ist ein Nachrichtenfenster festgelegt, wird der Agent in Zügen ohne Bild oder Clip darin übersprungen. Jedes Bild und jeder Clip verlangsamt die Abfrage. Siehe [Bilder und Clips](../connections/decision-models.md#pictures-and-clips).
5. Optional: Setze **Bypass the question after this many messages without a successful run** (Frage nach dieser Anzahl Nachrichten ohne erfolgreiche Ausführung umgehen). Nach so vielen Nachrichten wird die Frage übersprungen, damit ein Modell, das immer wieder „nein“ antwortet, nicht dafür sorgen kann, dass der Agent nie wieder läuft. Schlüsselwörter und Takt gelten weiterhin.

Formuliere die Frage als Aussage über die neueste Nachricht, etwa `The latest message moves the scene to a new place.` Ein kleines Modell hat das zuverlässiger beantwortet als `Did the scene change?` Siehe [Aussagen formulieren](../prompts/conditional-prompts.md#writing-statements).

So läuft es ab:

- Schlüsselwörter und Takt werden zuerst geprüft; ein übersprungener Agent kostet daher keine Decision-Anfrage. Fragen mit derselben Scan-Tiefe werden je Phase gebündelt.
- **Scan depth** legt die Nachrichten fest, die Schlüsselwörter und Frage gemeinsam nutzen.
- Agenten vor oder parallel zur Generierung nutzen den Chat vor der Antwort. Agenten in der Nachverarbeitung sehen auch die fertige Antwort.
- Bei Zeitüberschreitung, nicht verfügbarem Modell oder ungültiger Antwort läuft der Agent normal. Das Zeitlimit hängt vom Modelltyp ab und davon, ob das Modell zuerst nachdenken muss. Siehe [Zeitlimits](../connections/decision-models.md#time-limits).
- Importierte Agenten mit einer Aktivierungsfrage oder Decision-Aussagen zeigen einen Hinweis mit Link zur Anleitung für Decision-Modelle. Ohne Decision-Modell läuft der Agent, sobald Schlüsselwörter und **Trigger cadence** (Ausführungstakt) es erlauben, und Decision-Aussagen in Prompts werden als „nein“ behandelt.

Aktivierungsfragen funktionieren bei herunterladbaren Agenten genauso, mit den unter [Aktivierungs-Schlüsselwörter und Fragen](built-in-agents.md#activation-keywords-and-questions) genannten Ausnahmen.

<a id="decision-statements-in-the-agents-prompt"></a>

## Decision-Bedingungen im Agenten-Prompt

Eine Aktivierungsfrage entscheidet, ob der Agent läuft. Eine Decision-Bedingung in der **Prompt template** steuert, welche Anweisungen ein laufender Agent erhält. Die Syntax steht unter [Bedingte Prompts](../prompts/conditional-prompts.md#asking-the-decision-model):

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

Damit schickst du in ruhigen Zügen einen kleineren Prompt. Ein Tracker kann den Ort nur dann aktualisieren, wenn er sich geändert hat. Ein Bildagent kann ein neues Bild nur dann beschreiben, wenn sich die Szene geändert hat. Ein Musikagent kann den Titel nur dann wechseln, wenn die Stimmung umgeschlagen ist. Um einen von mehreren Anweisungssätzen auszuwählen, nimm `{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`, dann `{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}` und so weiter. Siehe [Bedingte Prompts](../prompts/conditional-prompts.md#asking-the-decision-model).

- Agenten vor oder parallel zur Generierung lesen den Chat vor der Antwort und teilen ihre Antworten mit dem Haupt-Prompt. Agenten in der Nachverarbeitung lesen die fertige Antwort; ihre Aussagen werden mit ihr erneut abgefragt.
- Ein erneuter Agentenlauf verwendet erfolgreiche Antworten wieder, die für denselben Zug, dasselbe Modell und dieselben Aussagen noch im Cache liegen. Siehe [Antworten wiederverwenden](../prompts/conditional-prompts.md#answer-reuse).
- In einem Agenten-Prompt wird `{{char}}` durch die Namen aller Charaktere im Chat ersetzt. In einer Gruppe wird aus `{{char}} is angry` daher „Kaelen, Alyssa is angry“. Nenne den Charakter beim Namen oder schreib „a character“.
- Ohne Antwort wird eine Aussage als „nein“ behandelt. Gestalte den `{{else}}`-Zweig sinnvoll, denn viele Nutzer haben kein Decision-Modell.

Agenten, die aus Marinara-Agents installiert wurden, verarbeiten ihre Prompts auf dieselbe Weise.

## Verwandte Anleitungen

- [Agenten: KI-Helfer für deine Chats](agents-overview.md)
- [Agenten-Repositories und externe Erweiterungen](agent-repositories.md)
- [Decision-Modelle](../connections/decision-models.md)
- [Referenz der herunterladbaren Agenten](built-in-agents.md)
- [Eigene Tools](../extending/custom-tools.md)
- [Makros](../prompts/macros.md)
