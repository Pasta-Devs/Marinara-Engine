# Abo-Verbindungen für Claude, ChatGPT und Grok

Bei drei Diensten chattest du statt mit einem API-Key über einen Tarif, für den du schon bezahlst: **Claude (Subscription)**, **OpenAI (ChatGPT)** und **Grok CLI (Subscription)**. Du installierst ein kleines Kommandozeilen-Programm (CLI) und meldest dich einmal an. Marinara Engine verwendet diese Anmeldung dann weiter. In Marinara fügst du nichts ein.

Welchen Tarif du brauchst:

- **Claude (Subscription)**: Anthropic Pro oder Max oder einen anderen Tarif, den Claude Code akzeptiert.
- **OpenAI (ChatGPT)**: ein ChatGPT-Konto. Die Nutzungsgrenzen hängen vom Tarif ab.
- **Grok CLI (Subscription)**: SuperGrok oder X Premium+.

## Ein Abo-Konto hinzufügen

Bevor du anfängst: Die CLI muss auf dem Rechner installiert und angemeldet sein, auf dem der Marinara-Server läuft. Das ist nicht das Handy oder der Browser, mit dem du Marinara ansiehst. Läuft Marinara auf einem anderen Rechner oder in Docker, erledige die Schritte 1 und 2 dort. In der Desktop-App kannst du beide Schritte für Claude überspringen: Klick stattdessen in Schritt 5 auf **Sign in** (Anmelden). Die `npm`-Befehle brauchen Node.js, das du hast, wenn du Marinara aus dem Quellcode installiert hast. Siehe [Installation](../INSTALLATION.md).

1. Öffne ein Terminal auf dem Rechner, auf dem Marinara läuft. Ein Terminal ist das Fenster, in das du Befehle eintippst. Unter Windows öffnest du PowerShell, unter macOS das Terminal.
2. Führ den Installationsbefehl für deinen Dienst aus und danach seinen Anmeldebefehl. Das Programm zeigt seine eigenen Anmeldeschritte, meist eine Webseite, auf der du dich anmeldest.

| Dienst | Installieren | Anmelden |
| --- | --- | --- |
| Claude | `npm i -g @anthropic-ai/claude-code` | `claude login` |
| ChatGPT | `npm i -g @openai/codex` | `codex login` |
| Grok | siehe unten | `grok login` |

Für Grok zeigt die App diesen Installationsbefehl. Läuft er auf deinem System nicht, folge den Anleitungen von x.ai für die Grok CLI.

```bash
curl -fsSL https://x.ai/cli/install.sh | bash
```

3. Klick in Marinara in der oberen Leiste auf **Connections** (Verbindungen) und dann auf **Add** (Hinzufügen).
4. Klick auf deinen Dienst. Gib seinen Namen unter **Anbieter suchen** ein oder klick auf die Filter-Schaltfläche **Text**. Diese Dienste tragen die Markierung **Sign in**.
5. Das Fenster zeigt **Sign in first** und nennt den Befehl. Ein Key-Feld gibt es nicht. Klick auf **Connect** (Verbinden). Marinara testet die Anmeldung. **Connected** bedeutet, dass sie funktioniert.
6. Hak unter **Found in … — use it for:** **Main** an, damit das gefundene Modell deine Chat-Antworten schreibt, und klick dann auf **Done** (Fertig). Oder klick auf **Skip** (Überspringen), um das Konto ohne Aufgabe zu behalten. Um ein weiteres Modell hinzuzufügen, klick am Konto auf **⋯** und wähl **Add model** (Modell hinzufügen). Bei der Grok CLI beginnt die Liste dort mit **Default** (Standard); das nutzt das eigene Standardmodell der CLI (siehe [Grok CLI (Subscription)](#grok-cli-subscription)).

Schick zur Kontrolle eine Nachricht in einem Chat. Kommt eine Antwort, funktioniert es.

Wenn es nicht funktioniert hat:

- **Marinara could not use the login on this computer.** Die CLI ist auf dem Marinara-Rechner nicht installiert oder nicht angemeldet. Führ dort den Anmeldebefehl aus und klick dann auf **Try again** (erneut versuchen).

## Claude (Subscription)

Dieser Dienst nutzt deinen Claude-Tarif über Claude Code. Marinara verwendet das Claude Code auf deinem Rechner, wenn es mindestens so neu ist wie die Version, die Marinara braucht, außer `CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI` steht auf `false`. Sonst verwendet Marinara eine eigene Kopie von Claude Code.

Marinara startet Claude Code so, dass dessen Nutzungsstatistiken, Fehlerberichte und Suche nach Updates ausgeschaltet sind. Um sie wieder einzuschalten, füge der [`.env`-Datei](../CONFIGURATION.md#edit-the-env-file) auf dem Rechner, auf dem Marinara läuft, die Zeile `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=` hinzu. Hinter dem `=` steht nichts.

Im Modell-Editor **Edit model** (Modell bearbeiten) hat dieser Dienst drei zusätzliche Bedienelemente: Prompt-Caching, **Fast mode** und **Diagnose model routing** (Modell-Routing prüfen). Sie werden weiter unten beschrieben. Zum Chatten brauchst du sie nicht.

<a id="when-marinara-downloads-claude-code"></a>

### Wann Marinara Claude Code herunterlädt

Wenn du Marinara aus dem Quellcode auf einem Rechner oder in Docker installierst, ist eine eigene Kopie von Claude Code dabei. Die Desktop-App hat keine, deshalb ist sie etwa 400 MB kleiner. Findet die Desktop-App auf deinem Rechner kein ausreichend neues Claude Code, lädt sie ihre Kopie herunter, sobald du das Konto zum ersten Mal testest oder damit eine Nachricht sendest. Unter Android gibt es keine Kopie zum Herunterladen, dort verwendet Marinara das in Termux installierte Claude Code.

- Der Download ist etwa 190 MB groß und belegt etwa 400 MB Speicherplatz im Datenordner.
- Er kommt aus der npm-Registry, über deinen [ausgehenden Proxy](../CONFIGURATION.md#outbound-http-proxy), falls du einen eingerichtet hast. Marinara prüft die Datei vor der Verwendung.
- Bis dahin steht im Fenster, in dem du das Konto hinzufügst, und unter **Provider tests** (Verbindungstests) im Modell-Editor, dass Marinara Claude Code herunterladen wird und wie groß es ist. Während des Downloads zeigen sie den Fortschritt. Eine Nachricht, die du sendest, wartet, bis der Download fertig ist.
- Anmelden musst du dich trotzdem einmal: mit der Schaltfläche **Sign in** in dem Fenster, in dem du das Konto hinzufügst, oder mit `claude login`, wie in Schritt 2 beim Hinzufügen des Kontos. Die Schaltfläche erscheint nur im eigenen Fenster der Desktop-App, nicht in einem Browser.

Schlägt der Download fehl, zeigt der Modell-Editor, was schiefgegangen ist. Klick auf **Try again** (Erneut versuchen) oder installier Claude Code selbst mit `npm i -g @anthropic-ai/claude-code` und teste das Konto noch einmal. Marinara verwendet diese Installation, außer `CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI` steht auf `false`. Um den Download abzuschalten, setz `CLAUDE_SUBSCRIPTION_DOWNLOAD_CLI=false` (siehe [Integrationen und Extras](../CONFIGURATION.md#integrations-and-extras)).

### Erweitertes Token-Caching

Mit Prompt-Caching kann Claude den Anfang deines Prompts wiederverwenden, sodass wiederholte Anfragen weniger von deinem Limit verbrauchen. **Prompt caching → Extended token caching (1 hour)** fordert einen Cache für eine Stunde an. Das hilft, wenn du zwischen Nachrichten Pausen machst. Dafür brauchst du Claude Code 2.1.242 oder neuer. Marinara schickt die Einstellung mit der Anfrage mit und ändert deine gespeicherten Claude-Einstellungen nicht.

Ist die Einstellung aus, nutzt Claude seinen eigenen Standard für dein Konto. Siehe [Prompt-Caching in Claude Code](https://code.claude.com/docs/en/prompt-caching).

### Fast mode

**Fast mode → Use Claude Code fast-mode routing** ist standardmäßig aus. Lass es aus. Die Option bittet Claude Code um schnellere Antworten desselben Modells. Nicht jedes Modell hat einen Schnellmodus, und er kann zusätzlich zu deinem Abo Geld kosten. Besser werden die Antworten nicht. Versuchst du, sie einzuschalten, erscheint ein Dialogfenster mit dem Titel **Turn on fast mode?**. Klick auf **Keep it off** (ausgeschaltet lassen).

### Modell-Routing prüfen

Nutze **Diagnose model routing**, wenn du ein großes Modell wie Opus angefragt hast, aber vermutest, dass du ein kleineres bekommen hast.

1. Wähl ein Modell. Die Schaltfläche bleibt gesperrt, bis ein Modell gesetzt ist.
2. Klick auf **Diagnose model routing**. Marinara speichert zuerst ungespeicherte Änderungen.
3. Lies das Ergebnis. Marinara schickt einen echten Prompt über deine Claude-Code-Anmeldung und meldet, welches Modell deinem Konto berechnet wurde.

## OpenAI (ChatGPT)

Dieser Dienst nutzt dein ChatGPT-Konto über die Codex CLI. Marinara liest die lokale Codex-Anmeldedatei und erneuert die Sitzung, wenn möglich. Jede Anfrage in einem Chat trägt denselben Cache-Schlüssel, damit der Dienst den unveränderten Anfang deines Prompts wiederverwenden kann. So verbrauchst du weniger von deinem Abo-Kontingent.

Wie lange Codex vor der Antwort nachdenkt, stellst du so ein: Öffne **Edit model**, schalte **Use custom defaults for this model** (eigene Standardwerte für dieses Modell verwenden) ein und wähl bei **Reasoning effort** (Denkaufwand) eine Stufe. Anfangs steht dort **Default**; damit bleibt die Stufe, die Codex selbst für das Modell nutzt. Ein Chat kann unter **Advanced parameters** (Erweiterte Parameter) eine eigene Stufe wählen. Die Stufe in einem Preset ändert daran nichts. Ein als Fallback genutztes Codex-Modell richtet sich nur nach seiner eigenen Stufe, und Agenten auf dem Modell verwenden die Stufe des Modells. Die angezeigten Stufen entsprechen denen, die für das gewählte Modell verfügbar sind.

## Grok CLI (Subscription)

Dieser Dienst führt die Grok CLI auf dem Marinara-Rechner aus. Zwei Dinge sind anders als bei anderen Diensten:

- Er beherrscht kein Streaming. Eine Antwort erscheint am Stück statt Wort für Wort.
- Sein Kontextfenster liegt standardmäßig bei 32.000 Tokens. Tokens sind kleine Textstücke, die Modelle zählen. Große Prompts können an das eigene Zug-Limit der CLI stoßen, deshalb bleibt der Standard niedrig. Am Modell kannst du ein größeres **Max context window** (maximales Kontextfenster) einstellen.

Im Modell-Editor lässt **Use the Grok CLI default** (Standard der Grok CLI verwenden) das Modell leer, sodass die CLI ihr eigenes wählt. Der Editor nennt `grok-composer-2.5-fast` als meist sicherstes Modell für Roleplay, weil Marinara die CLI im Headless-Modus ausführt und Groks eigene Tools, Gedächtnis, Websuche, Pläne und Subagents dabei abgeschaltet sind.

Marinara verhindert außerdem, dass die CLI Dateien und Einstellungen für die Programmierarbeit aus deinem Home-Ordner lädt: Claude-Code- und Cursor-Regeln, `CLAUDE.md`-Dateien, Skills, Hooks und MCP-Server. Deine Chat-Anfragen an xAI enthalten sie nicht, und jede Anfrage wird kleiner. Die Token-Zahlen für Grok-Antworten stammen von der CLI selbst, einschließlich der Tokens, die xAI aus seinem Cache gelesen hat.

## Tarifnutzung

Konten für Claude (Subscription) und OpenAI (ChatGPT) können anzeigen, wie viel von den Limits deines Tarifs du schon verbraucht hast.

1. Klick in der Zeile des Kontos auf **⋯**, wähl **Edit account** (Konto bearbeiten) und öffne **Usage and balance** (Nutzung und Guthaben).
2. Sind externe Abfragen ausgeschaltet, klick auf **Turn on** (einschalten).
3. Schalte **Show the usage meter on the card** (Nutzungsanzeige auf der Karte zeigen) ein und speichere dann.

Jedes Limit-Zeitfenster bekommt einen Balken mit dem verbrauchten Prozentsatz und dem Zeitpunkt des Zurücksetzens, zum Beispiel `58% · resets in 2h`. Dieselben Balken erscheinen in der Verbindungsauswahl eines Chats und in den Einstellungen unter **Connection** (Verbindung) des Chats, solange dieses Konto aktiv ist. Bei **Shuffle** (Zufallsauswahl) erscheinen sie nicht.

- Die Balken zählen alles in deinem Tarif, nicht nur Marinara. Bei Claude gehören Claude Code und claude.ai dazu. Bei ChatGPT gehört jede Codex-Nutzung dazu, etwa die Codex CLI. Chats auf chatgpt.com haben eigene Limits und zählen nicht mit.
- Die Dienste melden für jedes Zeitfenster einen Prozentwert und keine Token-Zahlen.
- Eine Abfrage holt von der CLI auf dem Marinara-Rechner dieselben Daten, die ihr eigener Nutzungsbefehl anzeigt. Sie schickt keine Nachricht an ein Modell und verbraucht nichts von deinem Tarif. Die Aktualisieren-Schaltfläche fragt die Daten erneut ab.
- Ein Tarif mit nur einem Zeitfenster zeigt einen Balken.
- Claude Code kennzeichnet seine Nutzungsdaten als experimentell. Ändert eine neue Version sie, zeigen die Balken einen Fehler und eine Schaltfläche zum erneuten Versuchen statt einer falschen Zahl.

## Grenzen dieser Dienste

- Diese Dienste brauchen einen kostenpflichtigen Tarif (oder einen berechtigten ChatGPT-Tarif) und die angemeldete CLI auf dem Marinara-Rechner.
- Keiner von ihnen bietet Embeddings. Die semantische Lorebook-Suche und Memory recall brauchen dafür ein eigenes Konto.
- **Send test message** (Testnachricht senden) braucht ein zuvor gewähltes Modell, außer bei der Grok CLI.

## Verwandte Anleitungen

- [Verbindung zu einem KI-Anbieter herstellen](connecting-to-a-provider.md)
- [Unterstützte KI-Anbieter](providers-reference.md)
