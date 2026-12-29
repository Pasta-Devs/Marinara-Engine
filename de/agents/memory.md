# Memory recall und Chat-Zusammenfassungen

Jedes KI-Modell kann immer nur eine begrenzte Textmenge auf einmal lesen. Diese Grenze heißt Kontextfenster. In einem langen Chat fallen die ältesten Nachrichten heraus, und die KI vergisst sie. Marinara Engine (im Folgenden nur Marinara) kann diesen Verlauf auf mehreren Wegen zurückholen. In dieser Anleitung erfährst du, wie du jeden davon einschaltest und Probleme behebst, wenn er nicht funktioniert.

## Welche Gedächtnisfunktion brauche ich?

Fang mit **Memory recall** an. Es funktioniert ohne zusätzliche Einrichtung, weil Marinara ein eingebautes Embedding-Modell auf deinem Rechner nutzen kann. Nimm Zusammenfassungen dazu, wenn Chats sehr lang werden.

| Funktion | Was sie tut | Gilt für |
| --- | --- | --- |
| **Memory recall** | Durchsucht ältere Nachrichten, die nicht mehr in den Prompt passen, nach den Stellen, die zu deiner letzten Eingabe passen, und fügt sie in den Prompt ein. | Alle Modi |
| **Chat summary** | Ersetzt alte Nachrichten durch kurze Rückblicke. | Roleplay |
| **Automatic summarization** | Fasst jeden Tag zusammen, dann jede Woche. Immer an. | Conversation |
| [**Erweiterter Erinnerungsabruf**](advanced-memory.md) | Verwaltet Live-Verlauf, Szenenzusammenfassungen und abgerufene Auszüge gemeinsam. Optional. | Roleplay und Game mode |

Memory recall und Zusammenfassungen erledigen unterschiedliche Aufgaben und können gleichzeitig laufen. Game mode hat Memory recall und auf Wunsch Advanced memory recall (siehe [In Game mode](advanced-memory.md#in-game-mode)). Eine eigene Zusammenfassungsfunktion hat er nicht.

Die herunterladbaren Agenten [Long-Term Memory](built-in-agents.md#long-term-memory) und [Memory Nag](built-in-agents.md#memory-nag) sind separate Pakete mit eigenen Erinnerungsspeichern.

## Memory recall

Memory recall arbeitet mit Embeddings. Ein Embedding ist ein numerischer Fingerabdruck der Bedeutung einer Nachricht. Marinara speichert frühere Nachrichten in kleinen Gruppen, den sogenannten Chunks. Es vergleicht den Fingerabdruck deiner neuen Nachricht mit den gespeicherten Fingerabdrücken und fügt die ähnlichsten Chunks in den Prompt ein.

### Memory recall aktivieren

1. Öffne einen Chat und klick auf **Chat settings** (Chat-Einstellungen).
2. Such den Abschnitt **Memory recall**.
3. Schalte **Enable memory recall** ein.

Die Einstellung gilt pro Chat. In Conversation-Chats ist sie standardmäßig an, ebenso in Roleplay- oder Game-Chats mit aktiver Szene. In allen anderen Chats ist sie standardmäßig aus.

Solange Memory recall aus ist, erstellt Marinara für den Chat keine neuen Chunks, außer einer seiner eigenen Agenten liest sie. Die vorhandenen Chunks bleiben erhalten. Schaltest du es ein, holt Marinara im Hintergrund auf und erstellt Chunks aus den Nachrichten, die in der Zwischenzeit dazugekommen sind. Du kannst weiterchatten. Bei einem langen Chat dauert das einen Moment. Nutzt du für Embeddings ein Konto, werden diese älteren Nachrichten dabei an den Dienst geschickt.

Wenn es nicht funktioniert hat: Memory recall braucht eine Embedding-Quelle (nächster Abschnitt). Legst du keine fest, nutzt Marinara sein eingebautes Modell, die meisten können diesen Abschnitt also überspringen. Prüf, ob **Memory recall** überhaupt erscheint. Einige Container-Builds, bekannt als Marinara Lite, schalten es vollständig ab.

<a id="set-the-embedding-source-optional"></a>

### Die Embedding-Quelle festlegen (optional)

Memory recall braucht ein Modell, das die Fingerabdrücke erzeugt. Legst du nichts fest, nutzt Marinara das eingebaute Embedding-Modell (siehe unten). Für die meisten ist das die einfachste Lösung. Willst du stattdessen einen Dienst nutzen, legst du ihn an einem Konto fest, nicht in den Chat-Einstellungen.

Bevor du anfängst: Du brauchst ein Konto, das Embeddings anbietet. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

1. Öffne **Connections** (Verbindungen) und klick auf das Modell, um **Edit model** (Modell bearbeiten) zu öffnen.
2. Klick auf **More** (Mehr) und such den Abschnitt **Semantic search (embeddings)**.
3. Trag den Namen eines Embedding-Modells ein, zum Beispiel `text-embedding-3-small`.
4. Optional: Leg unter **Embedding endpoint URL** eine andere Adresse fest.
5. Optional: Leih dir über **Embedding provider** (Embedding-Anbieter) Key und Adresse eines anderen Kontos. **Same as this provider** (wie dieser Anbieter) behält die eigenen dieses Kontos.

Manche Dienste bieten keine Embeddings an. Marinara bittet dich dann, ein eigenes Embedding-Konto zu wählen, etwa ein OpenAI-kompatibles, Google oder das eingebaute Modell.

Willst du überall dieselbe Quelle nutzen, wähl sie für die Aufgabe **Embeddings** auf dem Tab **Aufgaben** in **Verbindungen**. Konten ohne eigenes Embedding-Modell verwenden sie dann. Die Einstellung eines Kontos hat weiterhin Vorrang.

Gibt es weder ein Embedding-Konto noch einen **Embeddings**-Standard, greift Marinara auf ein eingebautes Embedding-Modell zurück. Es wird einmal heruntergeladen und läuft ohne API-Key auf deinem Rechner. Siehe [Eingebautes Modell einrichten](../connections/local-model.md).

Dieselbe Einstellung treibt auch die semantische Suche in Lorebooks an, du richtest sie also einmal für beides ein.

### Gespeicherte Erinnerungen ansehen und verwalten

1. Öffne **Chat settings → Memory recall**.
2. Klick auf **Access memories for this chat**. Das Fenster **Memories for this chat** öffnet sich. Ist Advanced memory an, bleibt die Ansicht in der Seitenleiste **Chat settings**.

Das Fenster zeigt die Anzahl gespeicherter Chunks und eine grobe Schätzung in Tokens. Jede Chunk-Karte zeigt ihren Zeitraum, die Anzahl der Nachrichten, den Erstellungszeitpunkt und einen Status.

| Status | Bedeutung |
| --- | --- |
| **Vectorized** | Der Fingerabdruck steht und ist durchsuchbar. |
| **Waiting for vector** | Der Fingerabdruck entsteht gerade noch. |
| **Embedding unavailable** | Keine Embedding-Quelle konnte ihn erzeugen. |

Die Symbolleiste hat Schaltflächen zum Exportieren, Importieren, Neuvektorisieren und Leeren der Erinnerungen.

- Das Papierkorb-Symbol eines Chunks öffnet **Forget memory**. Bestätige mit **Forget**.
- Das Symbol zum Leeren aller Erinnerungen öffnet **Clear memories**. Bestätige mit **Clear**. Das entfernt die Erinnerungen für den Abruf, nicht deine Chat-Nachrichten.
- **Re-vectorize all** (Alle neu vektorisieren) baut jeden Chunk aus den aktuellen Nachrichten neu auf. Nutze es, nachdem du das Embedding-Modell gewechselt hast.
- Der Export speichert eine `.marinara.json`-Datei. Der Import akzeptiert `.json`- oder `.marinara`-Dateien und führt sie mit den vorhandenen Erinnerungen zusammen.

<a id="what-memory-recall-adds"></a>

### Was Memory recall hinzufügt

Memory recall holt nur Nachrichten zurück, die nicht mehr im Prompt stehen. Solange der ganze Chat ins Kontextfenster passt, fügt es nichts hinzu, weil die KI bereits jede Nachricht liest. Sobald ältere Nachrichten weggelassen werden, damit der Prompt hineinpasst, durchsucht der Erinnerungsabruf diese Nachrichten.

- Ein Chunk wird nur abgerufen, wenn keine seiner Nachrichten im Prompt steht.
- Auch abgerufene Erinnerungen brauchen Platz. Werden sie hinzugefügt, können dafür die ältesten Nachrichten wegfallen, die sonst noch hineinpassen würden. Der Erinnerungsabruf kann auch diese zurückholen.
- Nachrichten, die wegen **Limit für Kontextnachrichten** wegfallen, gelten als außerhalb des Prompts.
- Aus einem anderen Chat importierte Erinnerungen können jederzeit abgerufen werden.

Damit der Erinnerungsabruf jede frühere Nachricht auswählen kann, schalte **Erinnerungen aus dem ganzen Chat abrufen** unter **Memory recall aktivieren** ein. Erinnerungen wiederholen dann oft Nachrichten, die bereits im Prompt stehen. Die Wiederholungen kosten Tokens. Weil die Erinnerungen vor dem Chatverlauf stehen und sich bei jedem Zug ändern, kann der Prompt-Cache des Dienstes den Verlauf nicht wiederverwenden.

Abgerufene Erinnerungen stehen direkt vor dem Chatverlauf. Um ihre Position selbst festzulegen, füge dem Preset des Chats einen **Memory recall**-Marker hinzu. Siehe [Abschnitte für Prompt-Caching anordnen](../prompts/presets.md#order-sections-for-prompt-caching). In einem Conversation-Prompt legt das Makro `{{memories}}` ihre Position fest.

Die Live-Vorschau in [Prompt ansehen](../chats/peek-prompt.md) führt Memory recall nicht aus. Bei eingeschaltetem Erinnerungsabruf kann sie mehr Verlauf anzeigen, als eine Antwort erhält.

### Wie sich Memory recall verhält

- Marinara erstellt Chunks im Hintergrund nach jeder Antwort, solange **Enable memory recall** an ist. Ist es aus, geschieht das nur, wenn der Chat einen [eigenen Agenten](custom-agents.md) nutzt, der **Access vectors and embeddings** (Auf Vektoren und Embeddings zugreifen) und die Quelle **Recalled memories** (abgerufene Erinnerungen) hat.
- Ein Chunk entsteht erst, wenn mindestens 5 neue Nachrichten vorliegen.
- Schwache Treffer werden übersprungen, der Abruf kann also leer ausgehen, obwohl Erinnerungen vorhanden sind. Für abgerufene Erinnerungen wird nur ein kleiner Teil des Prompts genutzt.
- Nachdem du das Embedding-Modell gewechselt hast, passen alte Chunks nicht mehr. Bau sie neu auf.
- Löschst du die Nachrichten eines Chats, werden auch dessen Chunks gelöscht.

<a id="chat-summary-roleplay"></a>

## Chat summary (Roleplay)

Chat summary presst ältere Nachrichten zu kurzen Rückblicken zusammen, den sogenannten Summary Entries. Jeder Eintrag kann von der KI oder von dir geschrieben werden, und jeder lässt sich an- und abschalten. Die Funktion gibt es nur in Roleplay-Chats.

Öffne **Chat settings** und klapp **Chat summary** unter **Lorebooks** auf. Am Computer kannst du den Abschnitt in einem eigenen Fenster öffnen. Siehe [Einen Abschnitt in einem eigenen Fenster öffnen](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Einen Summary Entry anlegen

1. Wähl unter **Summary scope** entweder **Last** für die neuesten Nachrichten oder **Range** für einen Nachrichtenbereich.
2. Klick auf **Generate**, damit die KI einen Eintrag schreibt, oder auf **Write**, um selbst einen zu tippen.

Jeder Eintrag zeigt einen Titel, seinen Quellbereich oder die Anzahl der Nachrichten, seinen Zeitraum, falls vorhanden, und eine Token-Schätzung. Der Zeitraum gibt an, wann in der Geschichte der Eintrag spielt, etwa „Tag 3, Abend“. Die KI trägt ihn ein, wenn ihr Zusammenfassungs-Prompt danach fragt; der eingebaute Prompt tut das. Du kannst ihn auch unter **Edit** festlegen. Du kannst ihn an- oder abschalten, ausklappen, mit **Edit** bearbeiten oder mit **Delete** (Löschen) entfernen. **Show inactive** und **Hide inactive** ändern, was die Liste zeigt. **Activate all** und **Deactivate all** schalten alle Einträge auf einmal um.

Um mehrere Einträge zu ändern, hak sie an (am Computer wählst du mit Shift-Klick einen Bereich aus) und nutze dann **Enable selected** oder **Disable selected**.

Ist **Review agent outputs** an, warten KI-Zusammenfassungen auf deine Freigabe. Siehe [Agent-Freigaben und die Agent suite](approvals-and-agent-suite.md).

### Automatic summaries

Das Panel **Automatic summaries** hält die Zusammenfassungen aktuell, während du chattest.

1. Schalte **Enabled** ein.
2. Leg unter **Every** fest, wie viele Nachrichten von dir und der KI zwischen zwei Zusammenfassungen liegen. Der Standard ist 5, möglich sind 1 bis 200.
3. Leg unter **Read behind** fest, wie viele der neuesten KI-Antworten eine Zusammenfassung abwartet. Der Standard ist 1: Die neueste Antwort wird erst zusammengefasst, sobald die nächste eintrifft. So ändert ein Swipe nie eine Antwort, die bereits von einer Zusammenfassung abgedeckt ist. 0 bezieht die neueste Antwort ein. Möglich sind 0 bis 20.
4. Optional: Klick auf **Backfill summary**, um einen älteren Chat zusammenzufassen, der nie Zusammenfassungen hatte. Ein Fortschrittsbalken erscheint. Mit **Stop** brichst du vorzeitig ab.

Jede automatische Zusammenfassung deckt nur Nachrichten ab, die noch keine Zusammenfassung abdeckt. Die Zählung beginnt nach der neuesten bereits abgedeckten Nachricht. Nach **Backfill** oder einer selbst erstellten Zusammenfassung wartet die nächste automatische Zusammenfassung also auf die unter **Every** festgelegte Anzahl neuer Nachrichten. In einem Chat ohne Zusammenfassungen deckt die erste automatische Zusammenfassung nur die neuesten Nachrichten ab. Nutze **Backfill summary** für den Rest.

### Summary prompt, Summary provider und Ausgabegröße

- **Summary prompt**: Wähl in der Liste einen gespeicherten Prompt. **Edit** öffnet die Prompts: Dort änderst du die Anweisungen, die die KI verwendet, legst mit **New template** einen neuen an oder duplizierst, bearbeitest und löschst gespeicherte. Vorlagen gelten global: Wählst du in einem Roleplay-Chat eine aus, ändert sich der Prompt für jeden Roleplay-Chat.
- **Summary provider**: das Konto, das die Zusammenfassungen schreibt. Es nimmt zuerst dein Standard-Agent-Konto und danach das Konto des Chats selbst.
- **Maximum output size**: wie lang eine Zusammenfassung sein darf. Der Standard sind 4096 Tokens, möglich sind 1 bis 32768.

### Kontextquellen

Was das Zusammenfassungsmodell außer dem Prompt und den Nachrichten bekommt, die es zusammenfasst. Du wählst es wie die Kontextquellen eines Agenten. Jede Zusammenfassungsanfrage listet außerdem alle Charaktere des Chats mit Namen auf, auch Charaktere, die nicht in der aktuellen Szene sind, damit die Zusammenfassung die richtigen Namen nutzt. Das gilt für **Generate**, **Range**, **Backfill** und Automatic summaries; **Combine** bekommt nichts davon.

- **Charaktere**: die Karten aller Charaktere im Chat. **Public face** sendet nur den Namen und das Public face jedes Charakters. Standardmäßig an und auf **Public face** eingestellt.
- **Persona**: die Karte deiner Persona, als **Public face** oder **Vollständige Karte**. Standardmäßig an und auf **Public face** eingestellt.
- **Tracker data**: der Tracker-Stand zur letzten zusammengefassten Nachricht oder nur die Abschnitte, die du auswählst, dazu Datum, Uhrzeit und Ort überall dort, wo sie sich innerhalb dieser Nachrichten geändert haben. Standardmäßig aus.
- **Lorebook entries**: immer aktive Einträge und die Einträge, deren Schlüsselwörter irgendwo in den zusammengefassten Nachrichten vorkommen, unabhängig von der Scan-Tiefe des Lorebooks. Standardmäßig aus.
- **Author notes** (Autorennotizen): die aktuellen Autorennotizen des Chats. Standardmäßig aus.

Wie die Anzeigeoptionen unten gelten sie für jeden Roleplay-Chat, bis du sie in einem Chat änderst. Dann macht **Save as default** (als Standard speichern) die Auswahl dieses Chats zum Standard, und **Reset** (Zurücksetzen) kehrt zu diesem zurück.

### Anzeigeoptionen

- **Summary headers & present range**: kennzeichnet jeden Eintrag im Antwort-Prompt mit seinen Nachrichten, seinem Zeitraum und seinem Titel, zum Beispiel `Messages #40–#55 · Day 3 — The harbor`, und gibt an, welche Nachrichten der Prompt vollständig sendet. Diese Zeile steht im Block `<context>` direkt vor der neuesten Nachricht, bei den Tracker-Daten, weil sie sich mit jeder Nachricht ändert. Standardmäßig aus. Die Einstellung gilt für jeden Roleplay-Chat, sofern du sie nicht in einem Chat änderst. Dann macht **Save as default** die Auswahl dieses Chats zum Standard, und **Reset** kehrt zu diesem zurück.
- **Private notes**: lässt Zusammenfassungen Fakten behalten, die nur manche Charaktere kennen. Standardmäßig aus, mit **Save as default** und **Reset** wie oben. Siehe [Private Notizen](#private-notes).
- **Hide summarised messages**: blendet die Originalnachrichten aus, sobald eine Zusammenfassung sie abdeckt. Standardmäßig aus.
- **Recent message tail**: hält so viele der neuesten Nachrichten sichtbar, auch wenn das Ausblenden an ist. Der Standard ist 10. Jede ganze Zahl ab 0 ist möglich. Bei 0 wird der ganze zusammengefasste Block ausgeblendet. Höhere Werte machen Prompts größer und teurer.
- **Collapse hidden messages**: ändert, wie ausgeblendete Nachrichten im Verlauf aussehen.

**Recent message tail** begrenzt zusammengefasste Nachrichten. Eine zusammengefasste Nachricht, die älter ist als diese neuesten Nachrichten, bleibt sofort aus dem Prompt heraus, noch bevor die nächste Zusammenfassung sie ausblendet. Eine ältere Nachricht, die noch keine Zusammenfassung abdeckt, wird weiterhin gesendet, weil sie sonst verloren ginge. Gibt es solche Nachrichten, zeigt Chat summary unter dieser Einstellung an, wie viele es sind. Klick auf **Backfill summary**, um sie zusammenzufassen.

Ist **Alte Nachrichten schrittweise entfernen** an (Chat-Einstellungen → Erweiterte Parameter), zählt die Anzahl der neuesten Nachrichten von der letzten durch eine Zusammenfassung abgedeckten Nachricht zurück statt von der neuesten Nachricht. Zusammengefasste Nachrichten verlassen den Prompt dann nur in dem Zug, in dem eine neue Zusammenfassung gespeichert wird. So bleibt der Anfang des Chatverlaufs zwischen den Zusammenfassungen gleich, und das Prompt-Caching kann ihn weiter wiederverwenden. Siehe [Alte Nachrichten schrittweise entfernen](../prompts/generation-parameters.md#drop-old-messages-in-steps).

<a id="private-notes"></a>

### Private Notizen

Manche Fakten gehören nur manchen Charakteren: ein Geheimnis, eine Lüge, die nur der Lügner kennt, eine Szene, die ein anderer Charakter verpasst hat. Ist **Private notes** an, darf das Zusammenfassungsmodell solche Fakten als private Notizen zu einem Eintrag hinzufügen, jeweils mit den Charakteren, die sie kennen. Eine Notiz nennt Charaktere beim Namen; ein Name, der zu keinem Charakter im Chat passt, wird verworfen, und eine Notiz ohne bekannten Namen wird mit ihm verworfen.

Im Antwort-Prompt sieht jeder Charakter nur die Notizen, die ihn nennen, nach dem gemeinsamen Zusammenfassungstext, als ein Block pro Charaktergruppe, zum Beispiel `[Known only to Kaito: Kaito took the key from the desk.]`. In einem Gruppenchat mit zusammengeführten Antworten teilen sich die gemeinsam antwortenden Charaktere einen Prompt: Jeder Block erscheint einmal, gekennzeichnet mit den Charakteren, die er nennt, und das Modell erfährt, wer ihn kennt, statt dass der Block nur diesen Charakteren gezeigt wird. Notizen werden anhand des Charakternamens zugeordnet, deshalb teilen sich zwei Charaktere mit demselben Namen ihre Notizen. Agenten, die die Chat-Zusammenfassung erhalten, Advanced memory und die Embeddings der Zusammenfassung sehen private Notizen nie. Ein Agent, der den Antwort-Prompt bearbeitet, liest diesen Prompt so, wie er ist, Notizen eingeschlossen.

Solange **Private notes** an ist, bekommt die Karte **Summary prompt** einen Tab **Private notes**. Sein Prompt sagt dem Zusammenfassungsmodell, was als privat gilt und wie es jede Notiz schreibt. Der eingebaute Prompt verlangt Fakten in der dritten Person, mit einer kurzen Zeile, die der Charakter tatsächlich gesagt hat, wenn sie zeigt, wie er spricht, damit sich seine Stimme später treffen lässt. Wähl **Edit**, um den Prompt an Ort und Stelle zu ändern, etwa damit jeder Charakter eine Erinnerung in der Ich-Form behält; das funktioniert auch in einem Chat mit nur einem Charakter. **Reset to default** (auf Standard zurücksetzen) stellt den eingebauten Prompt wieder her. Die App hängt das Antwortformat hinter deinen Prompt, deshalb kann eine Bearbeitung nicht kaputtmachen, wie Notizen gelesen werden. Der Prompt gilt für jeden Chat, und der Import-Prompt von Long-Term Memory bekommt ihn nie.

Klapp einen Eintrag auf, um seine Notizen zu lesen. Unter **Bearbeiten** änderst du den Text einer Notiz, wählst, wer sie kennt, fügst mit **Add private note** eine Notiz hinzu oder löschst eine. Ein Eintrag kann Notizen enthalten und keinen Zusammenfassungstext.

Werden Einträge zusammengeführt, wird nur der Zusammenfassungstext gekürzt. Ihre Notizen werden unverändert übernommen, jeweils mit dem Eintrag gekennzeichnet, aus dem sie stammen, etwa `Messages #12–#20 — The harbor`. Einträge, die zusammen mehr als 50 Notizen enthalten, lassen sich nicht zusammenführen. Lösch zuerst einige Notizen.

Schaltest du **Private notes** aus, entstehen keine neuen Notizen. Bereits gespeicherte Notizen bleiben in ihren Einträgen und erreichen weiterhin ihre Charaktere; lösch sie unter **Bearbeiten**, um sie zu entfernen. Ist Advanced memory an, bekommen Antworten die Zusammenfassungen über Advanced memory, das nur ihren gemeinsamen Text verwendet, deshalb erhält kein Charakter die privaten Notizen.

### Semantic retrieval

Lange Chats sammeln viele Zusammenfassungen. Ist **Semantic retrieval** an, behält eine Antwort die neuesten Zusammenfassungen und ruft von den älteren nur die ab, die zu dem passen, was gerade geschieht, statt alle zu senden. Es braucht eine Embedding-Quelle, dieselbe, die Memory recall nutzt (siehe [Die Embedding-Quelle festlegen](#set-the-embedding-source-optional)). Ist Advanced memory an, übernimmt Advanced memory den Abruf der Zusammenfassungen, und diese Einstellung wird nicht verwendet.

- **Recent summaries** werden immer behalten.
- **Older summaries** legt fest, wie viele der älteren eine Antwort abrufen darf.
- **Relevance threshold** verwirft abgerufene Zusammenfassungen, die zu schwach passen.

Eine Antwort bekommt beide Arten im Abschnitt **Chat summary** des Presets, die abgerufenen zuerst. Um die abgerufenen woandershin zu schicken, etwa hinter den Chatverlauf, füge dem Preset einen Marker **Older summaries** hinzu. Siehe [Abgerufene Zusammenfassungen mit Older summaries verschieben](../prompts/presets.md#move-recalled-summaries-with-older-summaries).

Um Zusammenfassungen mit dem Gespräch zu vergleichen, wandelt Marinara jede in einen Vektor um (ein Embedding) und speichert ihn mit dem Chat. Solange Semantic retrieval an ist, bekommt jede Zusammenfassung kurz nach dem Speichern oder Bearbeiten ihren Vektor, egal ob du sie geschrieben hast, Automatic summaries sie erzeugt hat oder ein Backfill oder Combine sie erstellt hat. Unter den Schiebereglern zeigt Chat summary, wie viele Zusammenfassungen einen haben, zum Beispiel `12/15 summaries vectorized`, und welches Embedding-Modell sie erzeugt:

- **Vectorize N missing** erzeugt die fehlenden Vektoren jetzt. Nutze es, nachdem du Semantic retrieval in einem Chat eingeschaltet hast, der schon Zusammenfassungen hat.
- **Re-vectorize all** (alle neu vektorisieren) erzeugt jeden Vektor neu. Nutze es, nachdem sich das Embedding-Modell geändert hat.

<a id="see-which-summaries-a-reply-used"></a>

### Sehen, welche Zusammenfassungen eine Antwort verwendet hat

**Active context** (aktiver Kontext) in **Chat settings** listet unter **Chat summary** die Zusammenfassungen auf, die die letzte Antwort bekommen hat, so wie er Lorebook-Einträge auflistet. Die Zählzeile sagt, wie viele es sind und wie viele Tokens sie ungefähr belegen. **Chat summary** in der Liste ganz oben öffnet das Panel Chat summary.

- **RECALLED** (abgerufen): eine ältere Zusammenfassung, die Semantic retrieval zurückgeholt hat, mit ihrem Trefferwert, zum Beispiel `Vector 0.312`.
- **RECENT** (neueste): eine der neuesten Zusammenfassungen, die Semantic retrieval immer behält.
- **ALWAYS** (immer): gesendet, weil Semantic retrieval aus ist oder an ist, aber nichts auswählen konnte (zum Beispiel ohne Embedding-Quelle).

Abgerufene Zusammenfassungen stehen zuerst, danach die neuesten. Jede Zeile zeigt die Nachrichten, die sie abdeckt, etwa `#12–#40`, und für jede Charaktergruppe, die ihre privaten Notizen nennen, eine Zeile `Known only to …`. Wähl eine Zeile, um ihren Text und ihre Notizen zu lesen. **Open** (öffnen) springt zu diesem Eintrag im Panel Chat summary.

Eine Antwort, die eine ältere Version von Marinara geschrieben hat, hat keine solche Aufzeichnung. Bis zur nächsten Antwort zeigt Active context die Zusammenfassungen, die jede Antwort bekommt, und kennzeichnet die Liste als Schätzung; abgerufene Zusammenfassungen erscheinen nach dieser Antwort. Ist Advanced memory an, zeigt Active context statt mehrerer Zeilen eine einzelne Zeile, weil Advanced memory entscheidet, was jede Antwort bekommt.

<a id="when-messages-change"></a>

### Wenn sich Nachrichten ändern

Jeder Eintrag merkt sich den Text der Nachrichten, die er abdeckt. Bearbeitest du eine dieser Nachrichten, wechselst per Swipe zu einer anderen Version davon oder löschst sie, zeigt der Eintrag **Messages changed** (Nachrichten geändert). Das Ausblenden oder Einblenden einer Nachricht zählt nicht. Einträge, die vor dieser Funktion geschrieben wurden, werden erst erfasst, wenn Chat summary sie zum ersten Mal prüft; frühere Änderungen werden deshalb nicht angezeigt.

Ein markierter Eintrag bietet zwei Schaltflächen, und nichts ändert sich, bis du eine wählst:

- **Re-summarize** (neu zusammenfassen) schreibt den Eintrag aus seinen Nachrichten neu, auch aus denen, die er ausgeblendet hat, mit dem aktuellen **Summary prompt** und den aktuellen Kontextquellen. Eine Nachricht, die du selbst vor der KI verborgen hast, bleibt außen vor, und der Eintrag deckt sie nicht mehr ab. Der Eintrag behält seinen Platz in der Liste, bleibt an oder aus und behält die Nachrichten, die er ausgeblendet hat. Hast du den Eintrag von Hand bearbeitet, fragt Chat summary vorher nach, weil deine Änderungen ersetzt werden. Auch bei Einträgen, die vor Beginn der Erfassung geschrieben wurden, fragt es nach, weil es nicht erkennen kann, ob sie bearbeitet wurden. Ist **Private notes** an, ersetzen die neuen Notizen die alten; ist es aus, behält der Eintrag seine Notizen. Ein Eintrag, der mehr als 500 Nachrichten abdeckt, lässt sich nicht neu zusammenfassen.
- **Keep as is** (unverändert lassen) lässt den Text unverändert und entfernt die Markierung, bis sich die Nachrichten erneut ändern.

Wird ein markierter Eintrag zusammengeführt, ist der zusammengeführte Eintrag ebenfalls markiert. Ist Advanced memory an, werden Einträge nie markiert: Advanced memory hält seine eigenen Zusammenfassungen aktuell.

<a id="deleting-messages"></a>

### Nachrichten löschen

Das Löschen von Nachrichten aktualisiert auch die Zusammenfassungseinträge, unabhängig davon, ob die Nachrichten im Tab **Trash** (Papierkorb) landen oder nicht:

- Ein Eintrag, dessen Nachrichten alle gelöscht werden, wird mit ihnen zusammen gelöscht.
- Werden die letzten Nachrichten des Chats gelöscht, verschwindet auch jeder Eintrag, der eine davon abdeckt – genau wie **Branch from here** (ab hier verzweigen) solche Einträge weglässt. Ein Eintrag, den du mit **Write** unter **Last** selbst geschrieben hast, deckt keine Nachrichten ab und bleibt daher erhalten.
- Ein Eintrag, der einen Teil seiner Nachrichten verliert, während andere bleiben, bleibt unverändert und zeigt **Messages changed**. Siehe [Wenn sich Nachrichten ändern](#when-messages-change).

Verbleibende Nachrichten, die ein gelöschter Eintrag ausgeblendet hatte, werden wieder sichtbar – genau wie wenn du den Eintrag selbst löschst. Nachrichten aus dem Tab **Trash** wiederherzustellen bringt ihre Einträge nicht zurück.

### Gruppenchats mit zusammengeführten Antworten

In einem Gruppenchat mit zusammengeführten Antworten spricht eine einzige Antwort für alle Charaktere. Ein Teil eines Eintrags, der für bestimmte Charaktere geschrieben ist, etwa `{{#if char == "Kaito"}}…{{/if}}`, bleibt für jeden Charakter erhalten, für den er gilt, und wird mit den Charakteren gekennzeichnet, die ihn kennen, etwa „known only to Kaito“ (nur Kaito bekannt). Teile, die nur der **Narrator** (Erzähler) von Advanced memory erhält, bleiben außen vor. In Gruppenchats, in denen die Charaktere einzeln nacheinander antworten, und in Chats mit nur einem Charakter liest jeder Charakter die Einträge wie bisher, und der Narrator liest jeden Teil.

## Automatic summarization (Conversation)

Conversation-Chats fassen jeden Kalendertag zusammen und bündeln abgeschlossene Wochen dann zu einer Wochenzusammenfassung. Der Prompt enthält danach nur noch die Wochenzusammenfassungen, die Tageszusammenfassungen der laufenden Woche und die heutigen Nachrichten. Das läuft von allein und lässt sich nicht abschalten.

### Zusammenfassungen bearbeiten

1. Öffne einen Conversation-Chat und klick auf **Chat settings**.
2. Such **Automatic summarization**.
3. Klick auf **Edit summaries**.

Das Fenster listet zuerst die Wochen auf, danach die Tage, die noch nicht zu einer Woche zusammengefasst wurden. Klapp einen Eintrag auf, um den Text unter **Zusammenfassung** und die Zeilen unter **Wichtige Details** zu bearbeiten.

### Festlegen, wann ein Tag endet

- **Day rollover hour**: die Stunde, ab der für Zusammenfassungen ein neuer Tag beginnt. Der Standard ist 4 AM. Du kannst jede Stunde von 12 AM (Mitternacht) bis 11 AM wählen. Nachrichten vor dieser Uhrzeit zählen zum Vortag. Wähl eine Zeit, zu der du nicht chattest. Änderst du sie, obwohl schon Zusammenfassungen existieren, warnt dich Marinara, dass ältere Zusammenfassungen die vorherige Stunde verwendet haben.
- **Recent message tail**: wie viele der neuesten Nachrichten von heute wortgetreu erhalten bleiben, nachdem sie zusammengefasst wurden. Der Standard ist 10. Höhere Werte machen Prompts größer und teurer.

### Fehlende Tage nachtragen

Ein Tag kann ohne Zusammenfassung bleiben, etwa nachdem du einen alten Chat importiert hast. Im Fenster hat das Panel **Fehlende Zusammenfassungen** eine Schaltfläche **Nachholen**. Sie versucht es für bis zu 14 zurückliegende Tage auf einmal erneut. Wechselst du das Modell für die Zusammenfassungen, werden vorhandene Tages- oder Wocheneinträge nicht neu geschrieben.

<a id="advanced-memory-recall-roleplay-and-game-mode"></a>

## Advanced memory recall (Roleplay und Game mode)

<a id="fixing-memory-problems"></a>
<a id="optional-decision-model"></a>
<a id="deciding-who-sees-new-messages"></a>
<a id="turn-it-on"></a>
<a id="settings"></a>
<a id="prepare-existing-history"></a>
<a id="re-scan-scenes"></a>
<a id="character-recollections"></a>
<a id="in-game-mode"></a>
<a id="advanced-memory-reference"></a>
<a id="how-scenes-are-detected-and-summarized"></a>
<a id="the-live-window-and-the-budget"></a>
<a id="what-recall-returns"></a>
<a id="access-memories-for-this-chat"></a>
<a id="who-can-read-a-scene"></a>
<a id="how-decision-recall-works"></a>
<a id="preset-placement"></a>
<a id="limits"></a>

Advanced memory recall ist ein optionaler Modus, der das Live-Verlaufsfenster, Kontinuitätszusammenfassungen und alte Auszüge gemeinsam verwaltet. Er teilt den Chat in Szenen auf, fasst jede abgeschlossene Szene zusammen und ruft für jede Antwort die Szenen und genauen Nachrichten ab, auf die es ankommt. Er läuft ohne den Schalter Agents und braucht keinen herunterladbaren Agenten. Einrichtung, Einstellungen und Referenz stehen in einer eigenen Anleitung: siehe [Advanced memory recall](advanced-memory.md). Du kannst auch direkt zu [Gedächtnisprobleme beheben](advanced-memory.md#fixing-memory-problems), [Optionales Decision-Modell](advanced-memory.md#optional-decision-model) oder [Entscheiden, wer neue Nachrichten sieht](advanced-memory.md#deciding-who-sees-new-messages) springen. Wie das funktioniert, erfährst du in der [Advanced-Memory-Referenz](advanced-memory.md#advanced-memory-reference).

<a id="troubleshooting"></a>

## Fehlerbehebung

| Problem | Lösung |
| --- | --- |
| Memory recall ruft nichts ab | Prüf, ob eine Embedding-Quelle eingerichtet ist. Zeigen die Chunks **Embedding unavailable**, leg ein Modell unter **Semantic search (embeddings)** fest oder nutze das eingebaute Modell. Siehe [Eingebautes Modell einrichten](../connections/local-model.md). |
| Chunks zeigen **Waiting for vector** | Gib ihnen etwas Zeit. Die Fingerabdrücke entstehen nach den Antworten, solange **Enable memory recall** an ist. |
| Nichts scheint zu passen | Der Abruf ergänzt nur eng passende Erinnerungen. Dass nichts dazukommt, ist normal. |
| Memory recall fügt nichts hinzu, solange der Chat kurz ist | Das ist zu erwarten. Der Erinnerungsabruf fügt nur Nachrichten hinzu, die nicht mehr ins Kontextfenster passen. Siehe [Was Memory recall hinzufügt](#what-memory-recall-adds). |
| Der Abruf ist nach einem Wechsel des Embedding-Modells schlechter geworden | Klick in **Memories for this chat** auf **Re-vectorize all**. |
| Es entstehen keine Zusammenfassungen | Der Chat braucht ein funktionierendes Textkonto. Chat summary nutzt den **Summary provider**. Funktioniert keins, entfällt die Generierung. |
| KI-Zusammenfassungen erscheinen nie | **Review agent outputs** wartet vielleicht auf deine Freigabe. |
| Eine Zusammenfassung hängt fest | Fehlgeschlagene Zusammenfassungen werden nach einer Weile erneut versucht. Starte **Backfill summary** (Roleplay) oder **Backfill** (Conversation). |

Für andere Probleme siehe [Fehlerbehebung in Marinara Engine](../TROUBLESHOOTING.md).

## Verwandte Anleitungen

- [Advanced memory recall](advanced-memory.md)
- [Eingebautes Modell einrichten](../connections/local-model.md)
- [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md)
- [Conversation mode: Erste Schritte](../conversation/getting-started.md)
- [Roleplay mode: Erste Schritte](../roleplay/getting-started.md)
- [Fehlerbehebung in Marinara Engine](../TROUBLESHOOTING.md)
