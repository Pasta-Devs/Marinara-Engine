# Agenten: KI-Helfer für deine Chats

Agenten sind kleine KI-Helfer, die vor, während oder nach der Hauptantwort in deinem Chat laufen. Einer führt Uhrzeit und Wetter mit, ein anderer wählt einen Gesichtsausdruck für den Charakter, wieder ein anderer zeichnet ein Bild für einen wichtigen Moment. In dieser Anleitung erfährst du, wie du Agenten installierst, für einen Chat einschaltest und prüfst, ob sie gelaufen sind.

## Was Agenten sind

Agenten werden pro Chat eingeschaltet, nicht pro Charakter. Zwei Chats mit demselben Charakter können unterschiedliche Agenten nutzen.

Eine frische Installation bringt keine optionalen Agenten mit. Du installierst sie über **Agent organizer** (Agentenverwaltung), den Store für offizielle Pakete zur Installation per Klick. Quellcode und Katalog sind öffentlich unter [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) einsehbar. Installier über **Agent organizer**, damit Marinara Kompatibilität, Berechtigungen und Datei-Hashes prüfen kann. Was jeder Agent macht, steht in der [Referenz der herunterladbaren Agenten](built-in-agents.md). Wie du eigene baust, zeigt [Eigene Agenten erstellen](custom-agents.md).

## Einen Agenten zu einem Chat hinzufügen

Bevor du loslegst: Installier zuerst den Agenten. Öffne das Panel **Agents** (Agenten) über das Symbol mit den Funkeln in der oberen Leiste, klick auf **Agent organizer**, öffne die Seite des Agenten und klick auf **Get** (Herunterladen). Siehe [Agenten installieren und aktualisieren](#install-and-update-agents).

1. Öffne den Chat.
2. Öffne **Chat settings** (Chat-Einstellungen) und such den Abschnitt **Agents**.
3. Schalte **Enable agents** (Agenten aktivieren) ein. Das ist der Hauptschalter: Steht er aus, läuft in diesem Chat kein Agent.
4. Öffne die Gruppe, zu der der Agent gehört (etwa **Writer agents** oder **Misc agents**), klick auf den Agenten und dann im Fenster, das sich öffnet, auf **Agent hinzufügen**.

Die hinzugefügten Agenten erscheinen als aktiv, jeweils mit einer kleinen Schaltfläche zum Entfernen. Du kannst Agenten jederzeit hinzufügen oder entfernen.

> **Hinweis:** Jeder Chat-Modus zeigt nur die Agenten, die in diesem Modus funktionieren. In Conversation erscheinen installierte Spiele in der Spieleauswahl, und **Calls** ergänzt Bedienelemente in der Werkzeugleiste. Im Game mode wählst du Agenten beim Anlegen des Spiels aus oder fügst sie später hinzu.

Ist ein Agent nicht gelaufen, prüf, ob **Enable agents** an ist, ob der Agent in diesem Chat aktiv ist und ob sein Modus zu deinem Chat passt.

### Weitere Bedienelemente im Abschnitt Agents

Diese Bedienelemente stehen im selben Abschnitt **Agents**.

- **Agent menus** (Agent-Menüs, nur in Roleplay): Ein Klick auf den Namen eines Agenten bringt dich zu seinen Einstellungen.
- **Tracker-Steuerung** (nur in Roleplay): eine zugeklappte Karte mit den unten aufgeführten Tracker-Optionen.
- **Agent suite**: öffnet eine Ansicht, in der du liest und bearbeitest, was die Agenten für diesen Chat gespeichert haben.
- **Review agent outputs** (Agent-Ausgaben prüfen): Änderungen an Lorebook, Zusammenfassung und Charakterkarte warten auf deine Freigabe. In Roleplay steckt die Option in **Trackers control**. Siehe [Agent-Freigaben und die Agent suite](approvals-and-agent-suite.md).

Optionen in **Trackers control**:

- **Attach chat summaries** (Chat-Zusammenfassungen anhängen): standardmäßig aus. Hängt gespeicherte Chat-Zusammenfassungen an Agent-Anfragen an, auch bei Wiederholungen. Aus der Hauptantwort verschwinden die Zusammenfassungen dadurch nicht, und sie werden weiterhin erzeugt. Agenten mit vollem Zugriff auf den Hauptprompt können Zusammenfassungen dort weiterhin lesen.
- **Lorebooks an Tracker anhängen**: Tracker-Agenten bekommen zusätzlich die Lorebook-Einträge, die für die Hauptantwort verwendet wurden. Erscheint, sobald der Chat einen Tracker-Agenten hat.
- **Individual tracker schedule** (Zeitplan pro Tracker): Ein Tracker läuft dann nicht mehr nach jeder Antwort. Du startest ihn von Hand über das HUD (die Statusanzeige auf dem Bildschirm in Roleplay).

### Einem Agenten ein Referenz-Lorebook geben

1. Öffne in **Chat settings** den Abschnitt **Agents** und dann die Einstellungen des Agenten.
2. Schalte **Attach lorebook for the specific agent** (Lorebook für diesen Agenten anhängen) ein. Anfangs ist es aus.
3. Wähl unter **Reference lorebook** (Referenz-Lorebook) ein Buch.

Die Auswahl gehört zu diesem Agenten in diesem Chat. Passende Einträge folgen den normalen Lorebook-Auslöseregeln und gehen an diesen Agenten, auch bei manuellen Wiederholungen. Die Einstellung fügt das Buch weder der Hauptantwort noch unbeteiligten Agenten hinzu, gemeinsam laufende Agenten können dieselben Einträge aber ebenfalls sehen. Gelöschte oder nicht verfügbare Bücher liefern nichts.

<a id="when-agents-run"></a>

## Wann Agenten laufen

Jeder Agent läuft an einem bestimmten Punkt rund um die Antwort, seiner **pipeline phase** (Pipeline-Phase). Jeder mitgelieferte Agent hat dafür einen Standard. Ändern kannst du ihn im Agent-Editor.

| Phase | Wann sie läuft | Beispiele |
| --- | --- | --- |
| **Pre-generation** | Vor der Antwort. Kann dem Prompt Kontext hinzufügen. | Wissen nachschlagen |
| **Parallel** | Gleichzeitig mit der Antwort. Kann die Antwort nicht verändern. | Live-Publikumsreaktionen |
| **Post-processing** | Nach der Antwort. Kann die Antwort lesen; umschreibende Agenten können sie bearbeiten. | Die meisten Tracker, Textbereinigung, Bilder |

Wenn du einen Agenten für eine frühere Antwort erneut ausführst, macht die Engine ausgehend von den gespeicherten [Chatvariablen](../prompts/macros.md#chat-variables) die mit den späteren Antworten aufgezeichneten Änderungen rückgängig. Manuelle Änderungen in den Chat-Einstellungen sind keiner Antwort zugeordnet und können deshalb auch beim erneuten Ausführen sichtbar sein.

<a id="tell-whether-an-agent-ran"></a>

## Erkennen, ob ein Agent gelaufen ist

- Tracker-Agenten schreiben ins HUD und in die Tracker-Panels. Haben sich Zeit, Ort, Stimmung oder Werte geändert, ist ein Tracker gelaufen.
- **Agentenaktivität** in **Chat-Einstellungen** listet kurze Notizen der Agenten auf. Das Symbol **Agentenaktivität** dreht sich, während Agenten arbeiten, und zeigt einen Punkt, wenn ein Agent fehlschlägt. Siehe [Agent activity](../roleplay/getting-started.md#agent-activity).
- **Prose Guardian** und **Continuity Checker** verändern den Antworttext. Wurde der Antworttext bereinigt oder korrigiert, sind sie gelaufen.
- Für eine lückenlose Spur schalte **Debug mode** (Debug-Modus) unter **Settings → Advanced → Debug & support** ein. Er protokolliert Prompt und Antwort jedes Agenten in der Server-Konsole, und Debug-Einträge der Agenten erscheinen zusätzlich in der Browser-Konsole. Zwischengespeicherte Prompt-Injektionen zeigt der Tab **Injections** (Injektionen) von **Agent activity**.

### Lesen, was ein Agent gedacht hat

Manche Modelle denken nach, bevor sie antworten. Ihre Gedanken zeigen, warum sich ein Agent so entschieden hat. Das hilft, wenn du seinen Prompt anpasst oder ein Modell für ihn aussuchst.

1. Schalte **Debug mode** unter **Settings → Advanced → Debug & support** ein.
2. Sende eine Nachricht oder führe den Agenten erneut aus.
3. Öffne den Tab **Injections** von **Agent activity**.
4. Klicke unter **Agent thoughts** (Gedanken der Agenten) auf einen Agenten. Hat er mehrere Aufrufe gemacht, trägt jeder Aufruf eine eigene Beschriftung.

Steht in der Liste, dass ein Agent keine Gedanken gesendet hat, dann hat sein Modell nicht nachgedacht oder seine Gedanken nicht mitgeschickt. Die meisten Agenten denken nur nach, wenn für das Konto, das sie nutzen, ein **Reasoning effort** (Denkaufwand) eingestellt ist. Siehe [Parameter für Agenten](../prompts/generation-parameters.md#parameters-for-agents).

Marinara zeigt die letzten 20.000 Zeichen der Gedanken jedes Aufrufs und speichert sie nicht mit dem Chat. Die Gedanken werden gelöscht, wenn die nächste Antwort beginnt, wenn du **Alle leeren** nutzt, wenn du einen anderen Chat öffnest und wenn du die Seite neu lädst. Auch die Server-Konsole zeigt sie.

## Sehen, welches Modell jeder Agent nutzt

Jeder Agent im Panel **Agents** zeigt das Modell, das seine Durchläufe nutzen. So prüfst du alle Agenten, ohne ihren Editor zu öffnen. Ist ein Chat offen, zeigt die Gruppe **In this chat** (In diesem Chat) die Agenten dieses Chats.

- Die Markierung vor dem Modell sagt, woher das Modell kommt. **Override** ist das Modell im eigenen Feld **Model override** (Modell überschreiben) des Agenten. **Inherited** ist das Modell der Aufgabe **Agents** in **Connections** (Verbindungen) oder das Modell des Chats. **Chat override** ist ein Modell, das in den Einstellungen dieses Chats für diesen Agenten gewählt wurde.
- **If it fails** (falls es fehlschlägt) nennt das Modell, das einspringen soll, wenn das Modell des Agenten fehlschlägt, oder **none**. Es zeigt, was du eingerichtet hast. Das kann ein anderes Modell sein als das, das zuletzt geantwortet hat.
- **Max output** (maximale Ausgabe) ist die Höchstzahl an Tokens (kleinen Textstücken), die der Agent in einer Antwort schreiben kann. Erlaubt das Modell weniger, zeigt die Zeile diese niedrigere Zahl neben der, die du eingestellt hast. **Context** (Kontext) gibt an, wie viele der neuesten Chat-Nachrichten der Agent liest.
- **Model: N/A** kennzeichnet einen Agenten, dessen eigener Workflow oder dessen Paket das Modell wählt, etwa **Gacha Forge**, oder einen, der keine Modellaufrufe macht, etwa **3D Avatars**.
- Eine Warnung **Skipped** bedeutet, dass der Agent nicht läuft, bis du das Problem mit seinem Modell behebst.

Schlägt das Modell eines Agenten fehl und übernimmt sein Modell unter **If it fails**, nennt ein Hinweis die Agenten, das gescheiterte Modell mit seinem Fehlercode und das Modell, das übernommen hat. **Fix** (Beheben) öffnet **Connections**. **Agent settings** (Agenteneinstellungen) öffnet den Agenten. Haben sich mehrere Agenten die Anfrage geteilt, öffnet **Agents panel** (Agenten-Panel) stattdessen die Liste.

## Die Kosten im Blick behalten

Jeder Agent bringt eigene Anweisungen mit und oft auch einen eigenen Modellaufruf. Wo möglich, bündelt Marinara Agenten mit derselben Verbindung in einem Aufruf.

Eine Anzeige über der Agentenliste schätzt die zusätzlichen Tokens und Aufrufe pro Zug. Tipp auf das Hilfesymbol daneben, um Details zu sehen. Ist die Last hoch, färbt sich die Anzeige bernsteinfarben und zeigt ein Warnsymbol. Die tatsächlichen Kosten liegen höher, denn mit jedem Aufruf geht auch der Chatverlauf mit, und mit vielen auch Charakterdetails.

Erscheint die Warnung, entferne Agenten, die du nicht brauchst, oder verschiebe einige auf eine günstigere oder lokale Verbindung. Ein **Reasoning effort** (Denkaufwand), der an einer Verbindung gespeichert ist, gilt auch für die Agenten, die sie nutzen. Siehe [Parameter für Agenten](../prompts/generation-parameters.md#parameters-for-agents).

<a id="install-and-update-agents"></a>

## Agenten installieren und aktualisieren

Öffne das Panel **Agents** über das Symbol mit den Funkeln in der oberen Leiste und klick auf **Agent organizer**. Das funktioniert am Rechner wie am Handy.

Am Computer kann das Panel **Agenten** in einem eigenen Fenster schweben. So bleibt es neben dem Chat offen, während die Seitenleiste weiterhin Chats zeigt. Ein breites Fenster zeigt seine Karten in Spalten. Öffnest du einen Agenten oder **Agenten durchstöbern** aus dem Fenster, wandert das Panel in die Seitenleiste, bis du das Geöffnete schließt, und kehrt dann in sein eigenes Fenster zurück. Siehe [Ein Panel neben deiner Arbeit schweben lassen](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

- **Startseite** zeigt empfohlene Agenten, **Einsteigerpakete** (Agentensammlungen für eine bestimmte Art zu spielen) und eine Reihe für jeden Bereich, etwa **Apps**, **Chat-Spiele**, **Schreibhilfe**, **Erinnerungen & Weltwissen** und **Tracker**.
- **Nicht installiert** listet die Agenten auf, die du noch installieren kannst.
- **Updates** listet installierte Agenten mit einer neueren Version auf. **Installed** (Installiert) listet alles, was du hast, mit Version und Größe.
- Suche und Modusfilter grenzen jede Liste ein.
- Wähl einen Agenten aus, um Beschreibung, Download-Größe, Berechtigungen, Kompatibilität und **Version history** (Versionsverlauf) zu sehen. Klick auf **Get**, um ihn zu installieren. Das Menü **⋯** bietet **Uninstall** (Deinstallieren).
- Das Menü **⋯** neben dem Titel enthält **Alle aktualisieren** (wenn Updates vorhanden sind), **Alle installieren**, **Eigene Quellen** (wenn dein Server sie erlaubt, siehe [Agenten-Repositories und externe Erweiterungen](agent-repositories.md)), **Katalog neu laden** und **Alle deinstallieren**.

Installierte Agenten sind in **Apps**, **Writer agents**, **Tracker agents** und **Misc agents** gruppiert, dazu kommt **Custom agents** für selbst gebaute. **Apps** sind Pakete mit einem eigenen Home-Tab, etwa Noodle und Slurp. Du nutzt sie eigenständig, statt sie einem Chat hinzuzufügen.

Ein mit **Rules** gekennzeichnetes Paket ist kein Agent. Es liefert einen Game-Mode-Regelsatz wie 5e (SRD 5.1), den du beim Anlegen eines Spiels unter **Rules** wählst. Siehe [Mit einem Regelsatz spielen](../game/rulesets.md). Das 5e-Paket ist eine Vorschau, deshalb listet es nur eine Engine aus dem Branch `staging`.

Deinstallierst du ein Paket, verschwinden sein Code und seine Einstellungen, deine Chatnachrichten und dein Verlauf bleiben aber erhalten. Löschst du einen eigenen Agenten, ist er endgültig weg.

### Die Anleitungen eines Agenten lesen

Öffne die Seite des Agenten im **Agent organizer** und klick auf **Read how this agent works** (lesen, wie dieser Agent funktioniert). Seine Übersicht öffnet sich im Dokumentationsfenster. Dasselbe Fenster öffnest du auch über die Schaltfläche mit dem Buch in der Kopfzeile der Seite eines heruntergeladenen Agenten. Wähl in der Liste ein Thema, um mehr zu lesen. Am Handy kommst du mit dem Zurück-Pfeil wieder zur Themenliste. Schließ das Fenster, um zur Seite des Agenten zurückzukehren.

**View source** (Quelle anzeigen) öffnet die Originalanleitung. Manche Agenten haben noch nur eine kurze Zusammenfassung oder einen externen Link, während ihre Autoren Anleitungen zu einzelnen Themen ergänzen. Lädt eine Anleitung nicht, versuch es erneut, sobald du online bist. Bereits geöffnete Anleitungen können bis zu sieben Tage lang verfügbar bleiben; eine gespeicherte Anleitung kann veraltet sein.

**Version history** zeigt die drei neuesten Einträge. Klick auf **Show older versions** (ältere Versionen anzeigen), um ihn aufzuklappen, oder auf **Show fewer versions** (weniger Versionen anzeigen), um ihn wieder zu kürzen. Die neueste Veröffentlichung erscheint außerdem unter **What's new** (Was ist neu).

### Agenten aktualisieren

Gibt es für ein installiertes Paket eine neuere kompatible Version, öffnet sich das Fenster **Agent updates available**. Es listet jedes Update mit seiner Version auf und zeigt, ob es einen Neustart braucht.

1. Entferne das Häkchen bei jedem Update, das du überspringen willst. Anfangs sind alle Updates ausgewählt.
2. Lies **What's new**, falls das Paket Release Notes veröffentlicht hat. **More** (Mehr) zeigt lange Notes vollständig an. Ein Punkt markiert eine Änderung, die dir auffallen wird.
3. Klick auf **Update all** – oder auf **Update 2 of 3** (2 von 3 aktualisieren), wenn du einige Häkchen entfernt hast. Jede Zeile zeigt **Updated** oder **Failed**. Eine fehlgeschlagene Zeile nennt den Grund und zeigt **Retry** (wiederholen).
4. Braucht ein Update einen Neustart, klick auf **Restart now** (Jetzt neu starten) oder starte Marinara später neu.

Klick auf **Not now** (Jetzt nicht), um deine Versionen zu behalten. Zu einer übersprungenen Version fragt Marinara nicht noch einmal nach. Über **Agent organizer** kannst du jederzeit aktualisieren. Installierte Pakete laufen in ihrer aktuellen Version weiter, auch wenn der Katalog nicht erreichbar ist. **See in Agent organizer** (in der Agentenverwaltung ansehen) öffnet die Seite des Agenten.

Updates betreffen nur Pakete, die du installiert hast. Pakete liegen auf dem Marinara-Server, deshalb nutzen Browser-Clients, was der Server installiert hat.

Kommst du von einer Engine-Version, die diese Funktionen noch fest mitbrachte, lädt Marinara die passenden Pakete einmalig herunter und behält deine Chat-Auswahl, deine Einstellungen und deinen Verlauf. Ist der Katalog nicht erreichbar, versucht Marinara es beim nächsten Start erneut.

## Verwandte Anleitungen

- [Referenz der herunterladbaren Agenten](built-in-agents.md)
- [2D- und 3D-Avatare](avatars.md)
- [Eigene Agenten erstellen](custom-agents.md)
- [Agenten-Repositories und externe Erweiterungen](agent-repositories.md)
- [Agent-Freigaben und die Agent suite](approvals-and-agent-suite.md)
- [Roleplay-HUD und Tracker](../roleplay/hud-and-trackers.md)
