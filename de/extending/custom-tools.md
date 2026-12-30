# Eigene Tools und Function calling

Ein eigenes Tool (auch Function genannt) lässt die KI mitten im Chat eine kleine Aktion ausführen. Die Aktion kann einen festen Text zurückgeben, eine Webadresse aufrufen oder ein kurzes Skript auf dem Server ausführen. Nutze eines, wenn die KI etwas nachschlagen oder berechnen soll, statt zu raten.

Function calling bedeutet, dass die KI die App bittet, eine Aktion auszuführen, und das Ergebnis dann in ihrer Antwort verwendet. Marinara bringt bereits eingebaute Tools mit, etwa Würfelwürfe, die Lorebook-Suche und Änderungen am Spielzustand. Deine eigenen Tools arbeiten daneben. Ein eigenes Tool hängt nicht an einer Charakterkarte. Du schaltest es für einen Chat ein oder hängst es an einen Agenten (einen Helfer, der neben deinem Chat mitläuft).

> **Hinweis:** Tools brauchen eine Verbindung, die sie unterstützt. Abonnement-Verbindungen von Claude und Grok ignorieren Tool-Definitionen, deshalb zeigt **Chat settings** (Chat-Einstellungen) bei ihnen einen Hinweis und deaktiviert die Tool-Bedienelemente. Textbefehle und Würfel-Tags funktionieren weiterhin.

## Ein Tool erstellen

Bevor du anfängst, öffne über die obere Leiste das Panel **Presets**. Tools liegen dort im Tab **Tools** (Werkzeuge). Öffnest du Marinara von einem anderen Gerät aus, speichere zuerst das Admin-Secret unter **Settings → Advanced → Server & updates → Admin access** (Einstellungen → Erweitert → Server und Updates → Admin-Zugriff). Es muss mit `ADMIN_SECRET` auf dem Server übereinstimmen; siehe [Referenz zur Server-Konfiguration](../CONFIGURATION.md).

Für einen ersten Versuch wähle **Static result**: Dieser Typ braucht sonst nichts.

<a id="creating-a-tool"></a>

1. Öffne über die obere Leiste **Presets → Tools**.
2. Klick auf **Add** (hinzufügen). Ein leerer Tool-Editor öffnet sich.
3. Gib einen Namen in Kleinbuchstaben und snake_case ein, etwa `check_weather`. Genau unter diesem Namen ruft die KI das Tool auf. Er beginnt mit einem Kleinbuchstaben und besteht danach aus Kleinbuchstaben, Ziffern und Unterstrichen.
4. Fülle **Description** (Beschreibung) aus. Formuliere sie als Anweisung an die KI, denn die KI entscheidet anhand dieses Textes, wann sie das Tool aufruft. Beispiel: `Get the current weather for a city the user names.`
5. Ergänze die Parameter, die das Tool braucht (siehe [Parameter hinzufügen](#add-parameters)).
6. Wähle einen **Execution type** (Ausführungstyp): **Static result**, **Webhook** oder **Script**.
7. Fülle das Feld für diesen Typ aus (siehe [Einen Ausführungstyp wählen](#choose-an-execution-type)).
8. Klick auf **Save** (Speichern). Neben der Schaltfläche blitzt kurz ein grünes **Saved** auf.

Regeln für Namen und Beschreibungen:

- Der Name ist 1 bis 100 Zeichen lang, die Beschreibung 1 bis 500 Zeichen.
- Zwei Tools dürfen nicht denselben Namen tragen, und ein Tool darf keinen eingebauten Namen wie `roll_dice`, `update_game_state`, `set_expression`, `trigger_event`, `search_lorebook`, `web_search`, `web_fetch` oder `update_about_me` verwenden. Bei einer Kollision erscheint eine Meldung wie `"your_name" is a reserved built-in tool name.`
- Verlässt du den Editor mit ungespeicherten Änderungen, bietet ein Banner **Keep editing**, **Discard** oder **Save & close** an.

### Deine Tools verwalten

Oben im Tab **Tools** findest du:

- **Add**, zum Anlegen eines Tools
- **Import / Export** (importieren / exportieren) öffnet das Fenster **Import / Export tools** (Werkzeuge importieren / exportieren)

Unter **Search tools** (Werkzeuge suchen) kannst du nach Tool-Namen und Beschreibungen suchen. **More actions** (weitere Aktionen, **…**) daneben enthält **Select tools** (Werkzeuge auswählen) und **Export tools to ZIP** (Werkzeuge als ZIP exportieren; ausgegraut, wenn du keine Tools hast).

Jedes Tool in der Liste zeigt:

- seinen Namen, seinen Typ, die Anzahl der Parameter und die Beschreibung
- einen Ein-/Aus-Schalter
- **Edit tool** (Werkzeug bearbeiten) und **Delete tool** (Werkzeug löschen)

Zieh ein Tool an seinem Anfasser, um die Liste neu zu ordnen. Die Reihenfolge dient nur der Anzeige. Während einer Suche kannst du Tools nicht verschieben. Solange es keine Tools gibt, steht in der Liste **No tools yet** (Noch keine Werkzeuge).

### Tools in Ordnern organisieren

1. Klick auf **New folder** (Neuer Ordner) und gib dem Ordner einen Namen.
2. Klick in der Zeile eines Tools auf das Ordnersymbol, um **Move to folder** (In Ordner verschieben) zu öffnen.
3. Wähl den Ordner. Um ein Tool aus einem Ordner zu verschieben, wähl **No folder (top level)** (Kein Ordner, oberste Ebene).

Klick auf den Ordnernamen, um den Ordner auf- oder zuzuklappen. Schalte den Ordner aus, um seine Tools zu pausieren. Die KI bekommt sie dann in keinem Chat angeboten, und sie sind in keiner Tool-Liste eines Chats oder Agenten auswählbar. In der Kopfzeile steht **Pausiert**. Jedes Tool behält seine eigene Schalterstellung. Ein eingeschaltetes Tool in einem pausierten Ordner zeigt einen grauen Schalter und den Hinweis **Durch Ordner pausiert**. Schaltest du den Ordner wieder ein, stehen eingeschaltete Tools wieder zur Verfügung und ausgeschaltete bleiben aus. Ein Ordner in einem pausierten Ordner ist ebenfalls pausiert. Löschst du den Ordner, wandern seine Tools in den Ordner darüber oder auf die oberste Ebene und folgen ihren eigenen Schaltern. Ordner können weitere Ordner enthalten: Siehe [Ordner in Ordnern](../characters/library-organization.md#folders-inside-folders).

Mit Ordnern ist die Liste nach Ordnern gruppiert. Klick auf **Manual order** (manuelle Reihenfolge), um die vollständige Liste anzuzeigen und Tools an ihren Griffen zu verschieben.

### Mehrere Tools auf einmal ändern

1. Öffne **More actions** (**…**) und wähl **Select tools**.
2. Hak die gewünschten Tools an oder wähl **Select all** (alle auswählen).
3. Klick auf **Enable** (aktivieren), **Disable** (deaktivieren) oder **Move** (verschieben). Du kannst die Auswahl auch exportieren oder löschen.

**Enable** ändert die einzelnen Schalter. Schalte einen pausierten Ordner wieder ein, damit seine Tools erneut angeboten werden.

<a id="add-parameters"></a>

## Parameter hinzufügen

Parameter sind die Eingaben, die die KI beim Aufruf an dein Tool schickt. Jeder Parameter hat einen Namen, einen Typ, eine Pflicht-Markierung und eine Beschreibung.

1. Klick in der Gruppe **Parameters** (Parameter) auf **Add parameter** (Parameter hinzufügen).
2. Gib einen Namen ein, etwa `city`.
3. Wähle einen Typ: `string`, `number`, `boolean`, `array` oder `object`.
4. Aktiviere **Required** (Pflichtfeld), wenn die KI diesen Wert immer mitschicken muss.
5. Schreib eine Beschreibung, die der KI erklärt, was der Wert bedeutet, etwa `The city name to look up, such as Tokyo.`
6. Optional: Führ bei einem `string`- oder `number`-Parameter unter **Allowed values** (Erlaubte Werte) die Werte auf, die die KI senden darf. Gib sie durch Kommas getrennt ein, etwa `celsius, fahrenheit`, und drück Enter. Lass das Feld leer, um jeden Wert zuzulassen.

Die KI sieht die Liste, wenn sie das Tool aufruft. Sendet sie einen anderen Wert, lehnt Marinara den Aufruf ab und teilt der KI mit, welche Werte erlaubt sind, damit sie es noch einmal versuchen kann. Groß- und Kleinschreibung zählt: `Celsius` ist nicht `celsius`. Um einen Wert zu entfernen, klick auf das **×** daneben. Änderst du den Typ, wird die Liste geleert.

> **Hinweis:** Gemini-Modelle können eine Liste von Zahlen nicht lesen. Schreib die Zahlen auch in die Beschreibung, damit die KI sie schon vor ihrem ersten Aufruf kennt.

Mit **Add parameter** fügst du weitere Zeilen hinzu, mit der Minus-Schaltfläche einer Zeile entfernst du sie. Eine Zeile ohne Namen fällt beim Speichern weg.

Scheint die KI ein importiertes Tool nie aufzurufen, sind seine Parameter womöglich ungültig. Die App überspringt das Tool dann, ohne dir Bescheid zu geben. Lösche die Parameter und leg sie von Hand neu an.

<a id="choose-an-execution-type"></a>

## Einen Ausführungstyp wählen

### Static result

Ein **Static result**-Tool gibt bei jedem Aufruf denselben Text zurück. Es braucht keinen externen Dienst. Auf seiner Karte steht **Returns a fixed string when called.**

Das einzige Feld ist **Static result**, ein mehrzeiliges Textfeld. Lässt du es leer, gibt das Tool `OK` zurück.

Beispiel: ein Tool namens `store_hours` ohne Parameter mit diesem **Static result**:

```text
We are open Monday to Friday, 9am to 5pm. We are closed on weekends.
```

Ruft die KI `store_hours` auf, bekommt sie diesen Text zusammen mit dem Tool-Namen und allen gesendeten Argumenten und kann dem Nutzer deine Öffnungszeiten nennen.

### Webhook

Ein **Webhook**-Tool schickt den Aufruf an eine Webadresse und gibt die Antwort dieses Dienstes an die KI zurück. Ein Webhook ist eine Adresse, die Daten annimmt und Daten zurückschickt. Auf seiner Karte steht **Sends a POST request to an external URL.**

Das einzige Feld ist **Webhook URL**. Die App schickt eine POST-Anfrage, eine Art, Daten an einen Webdienst zu senden. Der Anfragerumpf ist JSON, ein reines Textformat für strukturierte Daten, und sieht so aus:

```json
{ "tool": "your_tool_name", "arguments": { ... } }
```

Schaltest du **Include hidden chat context** (verborgenen Chat-Kontext mitgeben) ein, enthält der Rumpf zusätzlich einen Wert `context`. Der Dienst antwortet mit JSON oder reinem Text, und diese Antwort geht an die KI zurück.

Eine Webhook-Adresse enthält oft ein geheimes Token, deshalb zeigt **Webhook-URL** nach dem Speichern Punkte statt der Adresse. Lass die Punkte stehen, um die gespeicherte Adresse zu behalten, oder ersetze sie durch eine neue.

Beispiel: ein Tool namens `check_weather` mit einem erforderlichen String-Parameter `city` und dieser **Webhook URL**:

```text
https://api.example.com/weather
```

Ruft die KI es mit `city` = Tokyo auf, schlägt dein Dienst das Wetter nach und antwortet, und die KI verwendet die Antwort in ihrer Nachricht.

Grenzen:

- Die Antwort ist auf 512 KB begrenzt.
- Für jeden Aufruf gilt ein Zeitlimit. Der Standard sind 60 Sekunden (`CUSTOM_TOOL_TIMEOUT_MS`).
- Standardmäßig sind nur `https://`-Adressen erlaubt. Private und lokale Adressen wie `localhost` oder eine Adresse im Heimnetzwerk sind blockiert, bis ein Admin des Servers sie freigibt. Siehe [Referenz zur Server-Konfiguration](../CONFIGURATION.md).
- Schlägt der Aufruf fehl oder läuft er ins Zeitlimit, bekommt die KI ein Fehlerergebnis, und der Chat läuft weiter.

Wenn es nicht funktioniert hat: Prüfe, ob die Adresse mit `https://` beginnt und erreichbar ist. Eine lokale Adresse bleibt blockiert, solange der Admin sie nicht freigibt. Ein langsamer Dienst kann das Limit von 60 Sekunden erreichen.

### Script

Ein **Script**-Tool führt ein kurzes Stück JavaScript auf dem Server aus und gibt das Ergebnis zurück. JavaScript ist eine weit verbreitete Programmiersprache. Auf seiner Karte steht **Runs a JavaScript expression server-side.**

Script-Tools sind standardmäßig aus. Hat dein Server sie nicht eingeschaltet, ist die Karte **Script** ausgegraut und darunter steht **Script tools are disabled on this server.** (Script-Tools sind auf diesem Server deaktiviert.) Zum Einschalten trägt der Admin des Servers diese Zeile in die `.env`-Datei des Servers ein. Sie gilt nach einem Moment, ohne Neustart:

```text
CUSTOM_TOOL_SCRIPT_ENABLED=true
```

Wenn die Handy-App Marinara auf dem Handy selbst ausführt, schalte stattdessen **Run custom script tools** (eigene Skript-Tools ausführen) unter **Settings → Advanced → Custom script tools** (Einstellungen → Erweitert → Eigene Skript-Tools) ein. Das gilt sofort.

Das einzige Feld ist **Script body**. Das Skript liest `args` (die Werte, die die KI gesendet hat) und muss mit `return` ein Ergebnis zurückgeben. `JSON`, `Math` und `Date` stehen zur Verfügung.

Beispiel: ein Tool namens `add_numbers` mit zwei erforderlichen Number-Parametern `x` und `y` und diesem **Script body**:

```js
const result = args.x + args.y;
return { sum: result };
```

Ruft die KI es mit `x` = 2 und `y` = 3 auf, gibt das Tool die Summe 5 zurück. Wirft das Skript einen Fehler, bekommt die KI ein Fehlerergebnis.

Um zu verfolgen, was ein Skript tut, schreib mit `console.log`, `console.info`, `console.debug`, `console.warn` oder `console.error` in seine Konsole:

```js
console.log("Adding", args);
```

Die KI sieht diese Ausgabe nie. Du findest sie an zwei Stellen:

- Im Server-Log, zusammen mit dem Namen des Tools. `console.warn` und `console.error` erzeugen eine Warnung, die das Log standardmäßig zeigt. Die anderen drei erscheinen nur auf der Stufe `debug`. Siehe [Log-Stufen](../CONFIGURATION.md#logging-levels).
- Beim Fehler in der Liste **Recent failures** (Letzte Fehler) des Tools, falls der Aufruf fehlgeschlagen ist. Siehe [So schlägt sich ein Tool in deinen Chats](#see-how-a-tool-does-in-your-chats).

Marinara behält die ersten 20 Einträge jedes Aufrufs und bis zu 512 Zeichen pro Eintrag, auch wenn das Skript einen Fehler wirft oder sein Zeitlimit erreicht. `args` und `context` können Text aus deinem Chat enthalten. Sieh dir das Log deshalb an, bevor du es weitergibst.

Ein Skript führt echten Code auf deinem Server aus, und zwar in einer Sandbox (einem abgeschotteten Bereich, der begrenzt, was Code darf):

- Kein Netzwerkzugriff und kein Dateizugriff.
- Kein Zugriff auf Umgebungsvariablen oder Server-Geheimnisse.
- Ein Zeitlimit. Der Standard sind 60 Sekunden.

Die Sandbox ist keine vollständige Abschottung auf Betriebssystemebene. Wer Tools anlegen darf, kann trotzdem ein Skript schreiben, das CPU oder Arbeitsspeicher verschwendet. Schalte Script-Tools nur auf Servern ein, denen du vertraust, und sei vorsichtig mit Skripten, die andere geschrieben haben.

Wenn es nicht funktioniert hat: Ist die Karte **Script** ausgegraut, bitte den Admin, `CUSTOM_TOOL_SCRIPT_ENABLED=true` zu setzen. Wenn Marinara auf deinem Handy läuft, schalte stattdessen **Run custom script tools** ein.

### Verborgenen Chat-Kontext mitgeben

**Webhook**- und **Script**-Tools können zusätzliche Chat-Daten empfangen, die die KI nicht als Tool-Eingaben sieht. Schalte im Tool-Editor **Include hidden chat context** ein (standardmäßig aus). Dein Tool bekommt dann einen Wert `context`, der Folgendes enthalten kann:

- den Chat-Modus
- den Namen der aktiven Persona und die Charakternamen
- gespeicherte Chat-Variablen
- im Game mode den Spielzustand

So kann ein Tool sein Ergebnis anpassen, ohne dass die KI all diese Daten übergeben muss.

## Tools für einen Chat einschalten

Ein Tool zu erstellen bringt die KI noch nicht dazu, es zu nutzen. Du schaltest die Tool-Nutzung außerdem für den Chat ein.

1. Öffne einen Chat und dann **Chat settings**.
2. Öffne den Bereich **Function calling** (Funktionsaufrufe) mit dem Schraubenschlüssel-Symbol.
3. Schalte **Enable tool use** (Tool-Nutzung aktivieren) ein. Die Beschreibung dazu lautet **Allow AI to call functions (dice rolls, game state, etc.)**. In einem neuen Chat ist die Option aus.
4. Prüfe, ob es funktioniert: Frag die KI etwas, das dein Tool beantwortet, beim Beispiel `store_hours` etwa „Wie sind eure Öffnungszeiten?“. Die Antwort sollte den Text des Tools verwenden.

Ist **Enable tool use** eingeschaltet und darunter nichts hinzugefügt, kann der Chat jedes global aktivierte Tool verwenden, das er unterstützt: die eingebauten Tools und jedes eigene Tool, dessen Schalter im Tab **Tools** eingeschaltet ist und dessen Ordner nicht pausiert ist. Game-Chats brauchen für `search_lorebook` zusätzlich **Let the GM search lore** (GM im Weltwissen suchen lassen).

> **Hinweis:** Manche eingebauten Tools bleiben auch bei eingeschaltetem **Enable tool use** aus, bis du sie auswählst. Dazu gehört `web_fetch`, weil die KI damit selbst eine Webadresse zum Lesen auswählen kann. Das gilt auch für die Spotify-Tools.

So begrenzt du einen Chat auf eine Auswahl:

1. Klick auf **Add functions** (Funktionen hinzufügen). Eine Auswahl öffnet sich, mit einem Suchfeld, das nur Tool-Namen durchsucht.
2. Hake die gewünschten Tools an. Die Liste mischt eingebaute und eigene Tools. Jedes Häkchen gilt sofort.

Sobald du Tools hinzugefügt hast, funktionieren in diesem Chat nur noch diese. **New custom function** (neue eigene Funktion) neben **Add functions** öffnet den Tool-Editor.

Game-Chats können eine separate Verbindung für die Tool-Planung verwenden. Kosten und Verhalten erklärt [Optionale Tool-Planung und Lorebook-Suche](../game/getting-started.md#optional-tool-planning-and-lore-searches).

Wenn es nicht funktioniert hat: Prüfe, ob **Enable tool use** eingeschaltet ist, ob das Tool in der Liste des Chats steht, falls du bestimmte Tools hinzugefügt hast, und ob der Schalter des Tools im Tab **Tools** eingeschaltet ist und sein Ordner nicht pausiert ist. Eine klarere **Description** und klarere Parameterbeschreibungen helfen der KI zu entscheiden, wann sie das Tool aufruft.

## Tools an einen Agenten hängen

Du kannst ein Tool auch einem Agenten statt einem Chat geben.

1. Öffne das Panel **Agents** und darin einen Agenten.
2. Öffne seine Gruppe **Tools / Function calling**.
3. Schalte die Tools ein, die dieser Agent nutzen darf.

**Enable tool use** im Bereich **Function calling** des Chats musst du trotzdem einschalten. Die Fußzeile des Agenten-Editors erinnert dich daran. Mehr zu Agenten allgemein findest du unter [Eigene Agenten erstellen](../agents/custom-agents.md).

<a id="see-how-a-tool-does-in-your-chats"></a>

## So schlägt sich ein Tool in deinen Chats

Marinara kann zählen, wie oft die KI jedes eigene Tool aufruft und wie oft ein Aufruf fehlschlägt. So findest du heraus, ob die KI falsche Werte sendet oder ob das Tool selbst nicht funktioniert.

1. Geh zu **Settings → Advanced → Features** (Einstellungen → Erweitert → Funktionen) und schalte **Lorebook and tool stats** (Lorebook- und Tool-Statistik) ein. Der Schalter ist standardmäßig aus, und gezählt werden nur Aufrufe, die erfolgen, während er an ist.
2. Nutze das Tool in einem Chat oder über einen Agenten.
3. Öffne **Presets → Tools** und klick auf das Tool. Die Gruppe **Usage** (Nutzung) unten im Editor zeigt **Calls** (Aufrufe), **Failed calls** (Fehlgeschlagene Aufrufe) und **Last call** (Letzter Aufruf).

**Recent failures** führt die letzten fünf Fehler auf, den neuesten zuerst. Bei jedem stehen der Zeitpunkt und die Argumente, also die Werte, die die KI gesendet hat. Lange Argumente werden gekürzt. Hat ein Skript vor dem Fehler etwas in seine Konsole geschrieben, klick auf **Console output** (Konsolenausgabe), um es zu lesen. In der Tool-Liste erscheint neben jedem Tool mit fehlgeschlagenen Aufrufen eine rote Markierung.

Beginnt ein Fehler mit `Invalid arguments`, hat die KI falsche Werte gesendet, und das Tool wurde deshalb nicht ausgeführt. Beschreib die Parameter klarer oder schalte **Required** bei einem Wert aus, auf den das Tool verzichten kann. Klick dann auf **Clear stats** (Statistik löschen), um neu zu zählen.

Löschst du ein Tool, wird auch seine Statistik gelöscht. Ein exportiertes Tool enthält sie nicht.

Im Server-Log erscheint außerdem für jeden fehlgeschlagenen Aufruf eine Warnung, selbst wenn der Schalter aus ist. Die Warnung nennt das Tool, seinen Typ und den Fehler, aber nie die Adresse eines Webhooks. Die Argumente erscheinen nur auf der Stufe `debug` im Log. Siehe [Log-Stufen](../CONFIGURATION.md#logging-levels).

## Tools exportieren und importieren

- Um ein einzelnes Tool zu exportieren, öffne es und klick auf **Export tool** (Werkzeug exportieren). Das speichert eine `.json`-Datei.
- Um einige Tools zu exportieren, klick auf **Import / Export**, dann auf **Export** (exportieren), und hak die Tools an. Um alle Tools zu exportieren, öffne **More actions** (**…**) und wähl **Export tools to ZIP**.
- Zum Importieren klick auf **Import / Export**, dann auf **Import** (importieren), und wähle eine `.json`- oder `.zip`-Datei. Eine Meldung nennt die Anzahl der importierten Tools.

Ein Export lässt jede gespeicherte **Webhook URL** weg. Gib nach dem Import eines Webhook-Tools seine Adresse erneut ein.

Importierte Webhook- und Script-Tools werden immer ausgeschaltet gespeichert, mit ausgeschaltetem **Include hidden chat context**, selbst wenn die Datei eines davon verlangt. Marinara zeigt dann den Typ, die Webhook-Adresse und die Berechtigungen, die die Datei angefordert hat. Öffne jedes importierte Tool, prüfe es und schalte es nur ein, wenn du ihm vertraust. Static-Tools behalten ihren importierten Ein-/Aus-Zustand.

Ein Import überspringt jedes Tool, dessen Name mit einem vorhandenen oder eingebauten Tool kollidiert. Agenten-Pakete enthalten keine eigenen Tools: Exportiere und prüfe sie separat und hänge sie an, nachdem du den Agenten importiert hast.

## Verwandte Anleitungen

- [Eigene Agenten erstellen](../agents/custom-agents.md)
- [Home-Assistant-Integration](../integrations/home-assistant.md)
- [Referenz zur Server-Konfiguration](../CONFIGURATION.md)
