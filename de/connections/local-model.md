# Eingebautes Modell einrichten

Das **Built-in model** (eingebautes Modell) ist ein kleines KI-Modell, das Marinara herunterlädt und auf deinem eigenen Rechner ausführt. Es braucht weder einen API-Key noch ein Online-Konto, und nichts verlässt deinen Rechner.

Weil es klein ist, eignet es sich für Hilfsaufgaben im Hintergrund: Tracker-Agenten (Helfer, die Details der Geschichte festhalten), Szeneneffekte im Game Mode, Lorebook-Embeddings und Decision-Prüfungen. Für gutes Roleplay oder Bearbeitungen durch Professor Mari ist es zu schwach. Nimm dafür ein stärkeres Konto. Siehe [Verbindung zu einem KI-Anbieter herstellen](connecting-to-a-provider.md).

Du findest es auf dem Tab **Built-in** im Panel **Verbindungen**, unter **Auf diesem Gerät**, zusammen mit den anderen Modellen, die Marinara dort ausführen kann: dem **Built-in decision model**, dem Modell **Integriertes Modell (Embeddings)**, einer eingebauten Stimme und dem Diktatmodell. Fehlt dort **Integriertes Modell**, hast du eine „Lite“-Installation, eine abgespeckte Version ohne die lokale Runtime.

## Das eingebaute Modell herunterladen

Bevor du anfängst, stell sicher, dass du genug freien Speicherplatz und Arbeitsspeicher (RAM) für das Modell hast. Die Größen stehen in der Tabelle unten.

1. Klick in der oberen Leiste auf **Verbindungen** und dann auf den Tab **Built-in**.
2. Klick auf **Integriertes Modell**. Es zeigt **Nicht heruntergeladen**. Seine Seite öffnet sich.
3. Klick auf **Laufzeit-Einstellungen**. Ein Fenster mit dem Titel **Integriertes Modell** öffnet sich.
4. Wähl unter **Which model?** ein Modell. **Gemma 4 E2B — Q8 (Best Quality)** trägt die Kennzeichnung **Recommended** (empfohlen). Hat dein Rechner wenig Arbeitsspeicher, wähl **Q4_K_M**. Es braucht rund 3,4 GB RAM statt 5,4 GB.
5. Klick unten auf die Schaltfläche **Download**. Sie zeigt die Modellgröße, zum Beispiel **Download 5.0 GB**.
6. Warte. Das Fenster zeigt drei Schritte: **Install runtime**, **Download model** und **Start and test**. Eine Runtime ist das Programm, das das Modell ausführt. Fehlt sie, installiert Marinara sie zuerst.
7. Zeigt das Fenster den Modellnamen mit einem grünen Punkt, klick auf **Test**. Ein Feld mit dem Titel **Local test message** meldet **Succeeded** und zeigt, wie lange die Antwort gedauert hat.
8. Klick auf **Done** (Fertig).

Die Zeile **Integriertes Modell** zeigt jetzt seinen Zustand, etwa **Läuft**, und die Aufgaben, die es übernimmt. Wenn eine Meldung dich dazu auffordert, starte Marinara vollständig neu, bevor du das Modell nutzt.

Für einen schnellen Download ohne das Fenster klick in der Zeile **Integriertes Modell** auf **Herunterladen** oder auf seiner Seite auf **Jetzt herunterladen**. Marinara lädt das kleinere Preset herunter (Q4_K_M oder 4-bit MLX auf Apple Silicon).

Wenn es nicht funktioniert hat:

- **Sidecar runtime install is disabled** (eine Fehlermeldung). Das Installieren der Runtime ist eine geschützte Aktion. Siehe [Runtime-Installationen erlauben](#allow-runtime-installs).
- **Local runtime failed to start.** Siehe [Fehlerbehebung](#troubleshooting).
- **Download failed.** Das Fenster zeigt den Fehler. Prüf deine Internetverbindung und den freien Speicherplatz und klick dann erneut auf die Download-Schaltfläche.

Solange du noch keine Konten hast, fragt das leere Panel **Verbindungen**: **Woher kommen deine Modelle?** Seine Schaltfläche **Integriertes Modell** öffnet dieselbe Seite.

### Kuratierte Presets

Das Fenster bietet zwei fertige Presets von Gemma 4 E2B an, einem kleinen Modell von Google. Rechner mit Apple Silicon bekommen statt GGUF-Dateien MLX-Versionen. GGUF und MLX sind zwei Dateiformate für lokale Modelle. Die Größen unten entsprechen der Anzeige im Fenster (in GB, wobei 1 GB 1024 × 1024 × 1024 Bytes sind).

| Preset | Download | RAM im Betrieb |
| --- | --- | --- |
| Q8 (Best Quality) | 5,0 GB | 5,4 GB |
| Q4_K_M (Smaller, Faster) | 3,0 GB | 3,4 GB |

Auf Apple Silicon erscheinen stattdessen zwei MLX-Presets:

| Preset | Download | RAM im Betrieb |
| --- | --- | --- |
| 8-bit MLX (Best Quality) | 5,5 GB | 7,0 GB |
| 4-bit MLX (Smaller, Faster) | 3,4 GB | 4,5 GB |

Marinara behält immer nur ein eingebautes Modell auf der Festplatte. Wählst du ein anderes Modell, ersetzt es das erste. Um später zu wechseln, öffne die Seite des Modells, klick auf **Laufzeit-Einstellungen** und dann im Fenster **Integriertes Modell** auf **Modell ändern**. Auf der Seite des Modells wechseln die Schaltflächen neben **Modell** (**Q8** und **Q4**, jeweils mit Größenangabe) zwischen den Presets und bitten dich vorher, die Download-Größe zu bestätigen.

### Ein eigenes Modell nutzen

Unter **Your own model** (eigenes Modell) kannst du ein GGUF-Modell von Hugging Face (einer öffentlichen Plattform zum Teilen von Modellen) oder eine Datei auf dem Rechner nutzen, auf dem Marinara läuft.

1. Klick auf **Your own model** und wähl dann einen Tab: **Hugging Face** oder **File on the server** (Datei auf dem Server).
2. Tipp auf **Hugging Face** den Namen des Repositorys im Format `owner/repo` ein und klick dann auf **Find files** (Dateien suchen). Wähl eine Datei aus der Liste.
3. Tipp auf **File on the server** den vollständigen Pfad zur `.gguf`-Datei ein. Marinara nutzt die Datei an ihrem Ort und kopiert sie nicht.
4. Klick unten auf die Schaltfläche: **Download** oder, bei einer Datei auf dem Server, **Use this file** (diese Datei verwenden).

Auf Apple Silicon heißt **Find files** stattdessen **Validate repo**, und das Repository muss MLX-nativ sein. Eine GGUF-Datei auf dem Server funktioniert dort trotzdem und nutzt llama.cpp statt MLX.

## Das eingebaute Modell für Hilfsaufgaben nutzen

Klick auf dem Tab **Built-in** auf **Integriertes Modell**, nachdem das Modell heruntergeladen ist. Seine Seite zeigt den Zustand, den Arbeitsspeicherverbrauch und **Verwendet von** und hat diese Bedienelemente:

| Bedienelement | Funktion |
| --- | --- |
| **Use for tracker agents (roleplay)** | Führt das Modell für Tracker-Agenten aus. Standardmäßig aus. |
| **Use for game scene analysis** | Führt es für Szeneneffekte im Game Mode wie Hintergründe, Musik und Wetter aus. Standardmäßig an. |
| **Use the built-in model for all tracker agents** | Richtet alle eingebauten Tracker-Agenten auf dieses Modell aus. Die Agenten selbst schaltet es nicht ein. |

Sind beide Schalter aus, startet das Modell nicht von selbst. Es startet, sobald du einen davon einschaltest oder ein Chat oder eine Aufgabe es nutzt. Hat es 15 Minuten lang nichts genutzt, entlädt Marinara es, bis es wieder gebraucht wird. **When unused** (Bei Nichtnutzung) auf der Seite ändert diese Zeit. Wie du Agenten aktivierst, steht unter [Memory Recall und Chat-Zusammenfassungen](../agents/memory.md).

In der Game-Einrichtung kann **Scene effects model** (Modell für Szeneneffekte) das eingebaute Modell nutzen. Siehe [Game Mode: Erste Schritte](../game/getting-started.md).

### Lorebook-Embeddings

Embeddings sind Zahlen, mit denen ein Lorebook oder Memory Recall nach Bedeutung suchen kann. Nutze dafür das separate Modell **Integriertes Modell (Embeddings)**. Siehe [Das eingebaute Embedding-Modell nutzen](#use-the-built-in-embedding-model).

Das eingebaute Modell selbst kann ebenfalls Embeddings erzeugen. Wähl im Panel **Semantic search (embeddings)** (Semantische Suche: Embeddings) des Lorebooks **Built-in model** als Quelle. Setze in seinen Runtime-Einstellungen **Embedding endpoint** (Embedding-Endpunkt) auf **Mean** (Mittelwert) und schalte vorher **Use for tracker agents (roleplay)** oder **Use for game scene analysis** ein, sonst schlägt die Anfrage fehl. Dieser Weg braucht die GGUF-Runtime und funktioniert daher nicht auf Apple Silicon mit MLX. Siehe [Semantische Suche für Lorebooks](../lorebooks/semantic-search.md).

### Decision-Modell

Du kannst das eingebaute Modell auch als Decision-Modell wählen. Siehe [Das eingebaute Modell nutzen](decision-models.md#use-the-built-in-model). Ein speziell dafür entwickeltes Decision-Modell, das daneben läuft, findest du unter [Das eingebaute Decision-Modell installieren](#install-the-built-in-decision-model).

### Chat-Modell

So chattest du mit dem eingebauten Modell:

1. Öffne einen Conversation- oder Roleplay-Chat und klick im Eingabebereich des Chats auf die Modell-Schaltfläche (das Link-Symbol).
2. Wähl in **Model for this chat** (Modell für diesen Chat) den Eintrag **Built-in model**. Er steht ganz unten in der Liste. Ist das Modell noch nicht heruntergeladen, öffnet ein Klick darauf seine Einrichtung.
3. Schick eine Nachricht. Das Modell ist klein, deshalb können Antworten langsam, kurz oder von geringer Qualität sein.

<a id="use-the-built-in-embedding-model"></a>

## Das eingebaute Embedding-Modell nutzen

**Integriertes Modell (Embeddings)** ist ein separates Embedding-Modell, das Marinara ohne Konto auf deinem eigenen Rechner ausführt. Es ermöglicht die semantische Suche in Lorebooks und Memory Recall. Es läuft mit dem Programm llama.cpp, das das eingebaute Modell installiert. Lade deshalb zuerst das eingebaute Modell herunter.

1. Klick in der oberen Leiste auf **Verbindungen** und dann auf den Tab **Built-in**.
2. Klick auf **Integriertes Modell** und scrolle dann zu **Integriertes Modell (Embeddings)**.
3. Wähl unter **Modell** ein Modell.
4. Klick auf **Herunterladen** mit dem Namen und der Größe des Modells und bestätige. Das Fenster zeigt die Download-Größe, den Arbeitsspeicherverbrauch und die Lizenz.
5. Klick auf **Für Embeddings verwenden**, um es der Aufgabe **Embeddings** zuzuweisen.

| Modell | Download | Gut geeignet für |
| --- | --- | --- |
| Qwen3-Embedding-0.6B (**Empfohlen**) | 0,64 GB | Beste Textergebnisse, lange Texte |
| EmbeddingGemma-300M | 0,33 GB | Kleinere Rechner, kürzere Texte |
| Nemotron-3.5-Embed-1B | 2,06 GB | Text und Bilder |

Nemotron-3.5-Embed-1B liest auch Bilder. Nutzt du es als Modell für **Embeddings**, findet [Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page) PDF-Seiten anhand ihres Bildinhalts, [Assets nach Bedeutung zuordnen](../game/game-assets.md#match-assets-by-meaning) betrachtet Hintergrundbilder und die [Wiederverwendung von Hintergründen](../media/illustrator-agent.md#check-pictures-with-a-decision-model) betrachtet die Bilder in deiner Bibliothek. Es braucht mehr Arbeitsspeicher (rund 3,6 GB während der Arbeit) und liest ein Bild auf einem Prozessor in etwa 10 bis 15 Sekunden, auf einer Grafikkarte schneller. Beim Download wird auch das neuere Programm llama.cpp heruntergeladen, das die Decision-Modelle nutzen, falls dein Rechner es noch nicht hat. Polnisch wird nicht unterstützt.

Unter **Läuft auf** wählst du **Grafikkarte** (der Standard, der bei Bedarf auf den Prozessor zurückgreift) oder **Nur Prozessor**. **Dateien entfernen** stoppt das Modell und löscht seine Dateien.

Ein Modellwechsel ist sicher: Marinara vermischt nie Vektoren zweier Modelle. Vektorisiere deine Lorebooks und Erinnerungen nach einem Wechsel erneut. Dateiseiten, Asset-Zuordnungen und Hintergrundbilder werden von selbst neu verarbeitet. Einstellungen für Embeddings in Konten findest du unter [Embeddings](providers-reference.md#embeddings).

<a id="install-the-built-in-decision-model"></a>

## Das eingebaute Decision-Modell installieren

Das **Built-in decision model** ist ein speziell für Entscheidungen entwickeltes Modell, das Marinara herunterlädt und neben dem eingebauten Modell auf deinem Rechner ausführt. Nichts verlässt deinen Rechner. Das Decision-Modell braucht zusätzlichen Arbeitsspeicher neben dem, den dein Chat-Modell nutzt. Welches du installieren möchtest, kannst du unter [Welches eingebaute Decision-Modell](decision-models.md#which-built-in-decision-model) entscheiden.

1. Klick in der oberen Leiste auf **Verbindungen** und dann auf den Tab **Built-in**.
2. Klick auf **Integriertes Modell** und scrolle dann zu **Built-in model (decisions)**. In einer Lite-Installation hat das Decision-Modell diese Seite für sich allein.
3. Wähl in der Liste **Modell** ein Modell. Darunter siehst du seine Beschreibung, dann **Antworten** und **Liest** (siehe [Was eine Modellseite auflistet](decision-models.md#what-a-model-page-lists)), seine Sprachen und Lizenzen.
4. Klick auf **Herunterladen** mit dem Namen und der Größe des Modells. Bestätige die Größe, die Hardware-Einschätzung und die Lizenzen. Vorher wird nichts heruntergeladen.
5. Klick auf **Für Entscheidung verwenden** oder auf dem Tab **Aufgaben** auf **Entscheidung** und wähle **Built-in model (decisions)**.

Bevor etwas heruntergeladen wird, prüft Marinara, ob dein Rechner das Modell ausführen kann: das System, die Prozessorfunktionen, die Grafikkarte und ihre Bibliotheken sowie den freien Arbeitsspeicher. Ein Modell, das nicht läuft, bleibt in der Liste, trägt die Kennzeichnung **(hier nicht ausführbar)** und nennt den Grund.

Sobald ein Modell gelaufen ist, zeigt seine Seite unter **Auf diesem Computer** auch, wie lange es dort gebraucht hat: für einige Chat-Züge, ein Bild und bei Modellen, die Clips lesen, einen Clip. Diese Zeiten stammen von deinem eigenen Rechner. So erkennst du, wie viel langsamer die Prüfung einer Aussage wird, wenn sie ein Bild anfordert.

Zum Wechseln wähl ein anderes Modell aus der Liste. Ein bereits heruntergeladenes Modell ist mit **(heruntergeladen)** markiert, und **Dieses Modell verwenden** wechselt ohne erneuten Download dorthin.

Weitere Bedienelemente auf der Seite:

- **Ausschalten** stoppt das Modell und behält seine Dateien. **Einschalten** startet es wieder.
- **Läuft auf** wählt auf einem Rechner mit mehreren NVIDIA-Karten die Karte aus. Wenn du die Karte wechselst, stoppt das Modell und startet anschließend auf der neuen Karte neu.
- **Startet** steht standardmäßig auf **Wenn ein Agent es zum ersten Mal braucht**, alternativ auf **Mit Marinara**.
- **Aus einem Repository installieren** nimmt ein Decision-Modell auf Hugging Face als `owner/model-name` entgegen: einen Open-Jev-Checkpoint, eine GGUF-Datei, die sich als Decision-Modell ausweist, oder ein Valen-GGUF-Paket. Häng `:Q8_0` an den Namen an, um eine bestimmte Größe einer GGUF-Datei zu wählen. Klick auf **Prüfen**. Marinara liest die Angaben der Dateien über sich selbst und zeigt Größe und Lizenzen. Kann Marinara ein Repository nicht überprüfen, lehnt es das Repository ab und nennt den Grund. Klick dann auf **Dieses herunterladen und installieren**.
- **Dateien entfernen** löscht das Modell und seine Runtime.
- **Neu installieren** erscheint, wenn das installierte Modell nicht starten kann, weil seine Dateien oder seine Runtime fehlen oder veraltet sind, meist nach einem Update. Das Modell trägt die Kennzeichnung **Neuinstallation nötig**. Die Neuinstallation behält bereits vollständig heruntergeladene Dateien, sodass meist nur die Runtime erneut heruntergeladen wird.

Die erste Antwort eines Modells nach dem Start dauert länger. Deshalb stellt Marinara während des Ladens eine Frage zum Aufwärmen. Schlägt das fehl, startet das Modell trotzdem, und die erste echte Frage verursacht die Verzögerung. Stoppt das Modell direkt nach dem Start, nennt die Seite den Grund, etwa eine fehlende Prozessorfunktion.

## Runtime-Einstellungen

Um sie zu öffnen, klick auf der Seite des Modells auf **Runtime settings** (Runtime-Einstellungen) oder im Fenster **Built-in model** auf **Settings** (Einstellungen). Sie sind in vier Gruppen aufgeteilt. Dropdown-Menüs und Schalter speichern sofort. Die Zahlenfelder speichern, wenn du auf **Apply settings** (Einstellungen übernehmen) klickst. **Physical batch size** und **Custom GPU layers** haben jeweils ein eigenes **Apply** (Übernehmen).

**Speed** (Geschwindigkeit)

| Einstellung | Standard | Funktion |
| --- | --- | --- |
| **Runtime target** | Auto detect | Für welche Grafikkartenfamilie Marinara installiert. |
| **GPU offload** | Auto offload | Wie viel Arbeit die Grafikkarte übernimmt. Zur Wahl stehen **Auto offload**, **CPU only** und **Custom GPU layers** (1 bis 1024). |

**Memory** (Arbeitsspeicher)

| Einstellung | Standard | Funktion |
| --- | --- | --- |
| **Context window** | 8192 | Wie viel Text das Modell auf einmal liest, in Tokens. 512 oder mehr. |
| **KV cache type** | f16 | Wie das Modell speichert, was es gelesen hat. Zur Wahl stehen f16, q8_0 und q4_0. Die letzten beiden brauchen weniger Arbeitsspeicher und setzen Unterstützung für Flash Attention voraus. |

**Replies** (Antworten)

| Einstellung | Standard | Funktion |
| --- | --- | --- |
| **Max response tokens** | 4096 | Die längste Antwort, die das Modell schreiben darf. 64 oder mehr. |
| **Temperature** | 0.3 | Wie zufällig die Antworten ausfallen. 0 bis 2. |
| **Top P** | 0.95 | Eine Grenze für die Wortwahl. Über 0, bis 1. |
| **Top K** | 64 | Eine Grenze für die Wortwahl. 0 bis 500. |

**Expert** (Experte)

| Einstellung | Standard | Funktion |
| --- | --- | --- |
| **Native tool calls** | On | Erlaubt dem Modell, Tools zu nutzen. Professor Mari und eigene Agenten brauchen die Option eingeschaltet. |
| **Gleichzeitig** | Automatisch | Wie viele Anfragen das Modell gleichzeitig bearbeitet. Jede Anfrage hält eine eigene Kopie des Kontexts im Arbeitsspeicher. **Automatisch** wählt 2, wenn genug Platz für beide ist, sonst 1, und zeigt die Auswahl an, etwa **Automatisch (derzeit 2)**. Du kannst auch 1, 2, 3, 4, 6 oder 8 wählen. |
| **Embedding endpoint** | None | Wie das Modell Text für die Lorebook-Suche in Zahlen umwandelt. Wähl **Mean** für Lorebook-Embeddings. |
| **Physical batch size** | 512 | Textmenge pro Batch für Lorebook-Embeddings. 128 bis 32768. Erhöhe den Wert, wenn lange Einträge scheitern. Gemma funktioniert oft mit 1024. |

Manche Einstellungen unterscheiden sich je nach System:

- **Runtime target** bietet unter Windows und Linux (x64) Auto detect, NVIDIA GPU, AMD GPU, Intel GPU, Vulkan GPU, CPU only und System llama-server. Andere Systeme bieten weniger Optionen.
- Auf Apple Silicon wählt MLX den Beschleuniger selbst. **Runtime target** und **GPU offload** zeigen nur einen Hinweis, und **KV cache type**, **Native tool calls**, **Embedding endpoint** und **Physical batch size** erscheinen dort nicht.
- **Max response tokens** begrenzt die Szenenanalyse im Game Mode nicht; sie hat eine eigene Obergrenze.
- **Diagnostics** (Diagnose) in **Expert** zeigt den Runtime-Build, die erkannte Grafikkarte und den letzten Startbefehl.

<a id="allow-runtime-installs"></a>

### Runtime-Installationen erlauben

Das Installieren oder Neuinstallieren der Runtime ist eine geschützte Aktion. Bei Ein-Klick-Installationen unter Windows ist sie bereits erlaubt. Unter macOS, Linux und Docker erledigst du einen dieser Schritte und versuchst es dann erneut:

- Gib das Admin-Secret unter **Settings → Advanced → Server & Updates → Admin Access** (Einstellungen → Erweitert → Server und Updates → Admin-Zugriff) ein. Das Admin-Secret ist ein zweites Passwort für riskante Aktionen. Du erstellst es unter **Admin Access** auf dem Server-Rechner selbst oder legst es in der `.env`-Datei des Servers als `ADMIN_SECRET` fest. Siehe [Admin Access](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- Ergänze `SIDECAR_RUNTIME_INSTALL_ENABLED=true` in der `.env`-Datei des Servers und starte Marinara dann neu. Die `.env`-Datei ist eine Textdatei im Marinara-Ordner. Siehe [Die Datei .env bearbeiten](../CONFIGURATION.md#edit-the-env-file).

Marinara lädt nur die llama.cpp-, MLX- und uv-Versionen herunter, die für deine Version freigegeben sind, und prüft Größe und SHA-256-Prüfsumme jeder Datei, bevor es etwas ausführt.

## Lokales Sprachmodell

Das **Local speech model** (lokales Sprachmodell; auf dem Tab **Built-in** als **Integriertes Modell (Diktat)**) wandelt für Conversation-Anrufe deine Stimme auf deinem eigenen Rechner in Text um. Es ist ein Whisper-Modell, also ein Speech-to-Text-Modell. Es braucht das Agentenpaket **Calls**, das du unter **Agents → Agent Organizer** installierst.

1. Klick in der oberen Leiste auf **Verbindungen** und dann auf den Tab **Built-in**.
2. Klick auf **Integriertes Modell (Diktat)**.
3. Wähl unter **Modell** ein Modell.
4. Klick auf **Herunterladen** mit dem Namen und der Größe des Modells.
5. Warte, bis der Download abgeschlossen ist. Starte Marinara vollständig neu, bevor du Calls nutzt.

| Modell | Download | RAM im Betrieb |
| --- | --- | --- |
| Whisper Tiny (Multilingual) | rund 180 MB | rund 350 MB |
| Whisper Base (Multilingual) | rund 320 MB | rund 650 MB |

Tiny ist die beste erste Wahl für Handys und ältere Rechner. Base ist bei undeutlicher Sprache genauer, startet aber langsamer. Um das heruntergeladene Modell zu entfernen, klick auf seiner Seite auf **Dateien entfernen**. Dieselbe Auswahl findest du unter **Lokales Sprachmodell** in den Einstellungen der Aufgabe **Diktat** auf dem Tab **Aufgaben**. Deinstallierst du Calls, wird es ebenfalls entfernt.

Dein Audio bleibt auf deinem Rechner. Nur der Text geht an dein Chat-Modell. Um es in einem Anruf zu nutzen, stell die Audioeingabe des Anrufs auf Local Whisper. Siehe [Audio- und Videoanrufe in Conversation](../conversation/calls.md). Trägst du stattdessen in den Einstellungen der Aufgabe **Dictation** (Diktat) einen eigenen Speech-to-Text-Server ein, schicken Anrufe deine Sprache dorthin. Siehe [Einen eigenen Speech-to-Text-Server nutzen](../conversation/calls.md#use-your-own-speech-to-text-server).

<a id="troubleshooting"></a>

## Fehlerbehebung

| Symptom | Lösung |
| --- | --- |
| **Sidecar runtime install is disabled** (eine Fehlermeldung). | Siehe [Runtime-Installationen erlauben](#allow-runtime-installs). |
| **Local runtime failed to start.** Das Fenster zeigt den Fehler und einen Pfad zur Log-Datei. Die Seite des Modells zeigt **Local runtime unavailable**. | Klick auf **Retry startup** (Start wiederholen). Klappt das nicht, klick auf **Reinstall runtime** (Runtime neu installieren) oder wähl ein anderes **Runtime target**. **Continue without local AI** (ohne lokale KI weitermachen) schaltet die Hilfs-Schalter aus, und Marinara funktioniert ohne das Modell weiter. |
| Der Runtime-Download meldet eine abweichende Größe oder SHA-256-Prüfsumme. | Marinara hat die Datei verworfen. Aktualisiere Marinara und versuch es erneut. Scheitert es weiterhin, öffne die Datei nicht selbst. Melde das Runtime Target und den Fehler. |
| Die Lorebook-Suche meldet, das lokale Modell sei nicht aktiviert. | Schalte **Use for tracker agents (roleplay)** oder **Use for game scene analysis** ein und vektorisiere dann erneut. |
| Ein Banner im Game Mode meldet **Local scene helper failed to start**. | Klick im Banner auf **Open Local AI Model**, um es erneut zu versuchen, das Modell zu wechseln oder die lokale Szenenanalyse abzuschalten. |

Weitere Hilfe findest du unter [Fehlerbehebung in Marinara Engine](../TROUBLESHOOTING.md).

## Verwandte Anleitungen

- [Verbindung zu einem KI-Anbieter herstellen](connecting-to-a-provider.md)
- [Decision-Modelle](decision-models.md)
- [Ein lokales oder selbst gehostetes Modell verbinden](local-self-hosted.md)
- [Memory Recall und Chat-Zusammenfassungen](../agents/memory.md)
- [Audio- und Videoanrufe in Conversation](../conversation/calls.md)
- [Game Mode: Erste Schritte](../game/getting-started.md)
- [Semantische Suche für Lorebooks](../lorebooks/semantic-search.md)
