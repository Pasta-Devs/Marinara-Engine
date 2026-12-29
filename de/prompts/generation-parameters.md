# Generierungsparameter

Generierungsparameter sind die Einstellungen, die steuern, wie das Modell jede Antwort schreibt, etwa **Temperature** und **Max output tokens**. Presets und Modelle liefern Standardwerte, und der Bereich **Advanced parameters** (erweiterte Parameter) in **Chat settings** (Chat-Einstellungen) überschreibt sie für einen einzelnen Chat. Die Standardwerte funktionieren für normales Chatten und Roleplay gut; ändere diese Einstellungen also nur, um ein konkretes Problem zu beheben.

## Wo du sie findest

| Was | Wo |
| --- | --- |
| Startwerte für ein Preset | **Presets**, ein Preset öffnen, Tab **Parameters** (Parameter) |
| Werte, die bei einem Modell gespeichert sind | **Connections** (Verbindungen), das Modell öffnen, Bereich **Standard-Chatparameter** |
| Überschreibungen für einen Chat | **Chat settings**, Bereich **Advanced parameters** |

Presets legen keine Kontext- oder Ausgabe-Token-Limits fest. Das Kontextfenster stellst du unter **Connections** ein, Ausgabelimits unter **Connections** oder **Advanced parameters**. Ältere Preset-Dateien werden weiterhin geladen, ihre gespeicherten Token-Limits aber ignoriert. Das integrierte **Marinara's Universal Preset** steuert keine Generierungsparameter bei.

So überschreibst du Parameter für einen einzelnen Chat:

1. Öffne den Chat.
2. Öffne **Chat settings**.
3. Such **Advanced parameters** und klick darauf, um den Bereich aufzuklappen.
4. Such den Parameter, zum Beispiel **Temperature**, und gib einen neuen Wert ein.
5. Prüf den kleinen Schalter neben seinem Namen. Ist er aus, schalte ihn ein. Ein Parameter mit ausgeschaltetem Schalter wird nicht gesendet, deine Änderung bewirkt dann also nichts. Bei **Temperature** ist der Schalter anfangs aus (siehe [Der Send-Schalter](#the-send-switch)).

Dort steht ein Hinweis: „Change generation settings for this chat only. Leave these alone unless you know what they do.“ **Advanced parameters** gibt es in Conversation-, Roleplay- und Game-Chats.

## Jeder Parameter in einfachen Worten

Jeder numerische Parameter hat ein Eingabefeld und, außer **Min P**, einen Send-Schalter (siehe unten).

| Parameter | Was er bewirkt | Bereich |
| --- | --- | --- |
| **Temperature** | Zufälligkeit. Niedrigere Werte sind fokussierter und vorhersehbarer. Höhere Werte sind kreativer. Ein Wert um 1 ist ein üblicher Mittelweg. | 0 bis 2 |
| **Max output tokens** | Die längste Antwort, die das Modell in einem Zug schreiben darf. Tokens sind kleine Textstücke. Erhöhe den Wert, wenn Antworten abbrechen. | Keine feste Obergrenze |
| **Top P** | Das Modell wählt nur aus den wahrscheinlichsten Wörtern, deren Wahrscheinlichkeiten zusammen diesen Wert erreichen. Bei 1 zieht es alles in Betracht. | 0 bis 1 |
| **Top K** | Beschränkt das Modell bei jedem Schritt auf die wenigen wahrscheinlichsten Wörter. 0 schaltet die Grenze ab. Viele Dienste ignorieren diese Einstellung. | 0 bis 500 |
| **Min P** | Lässt Wörter weg, deren Wahrscheinlichkeit unter diesem Anteil der Wahrscheinlichkeit des wahrscheinlichsten Wortes liegt. 0 schaltet es aus. Wird nur an das eingebaute Modell und an OpenAI-kompatible eigene Server wie llama.cpp und KoboldCpp gesendet. | 0 bis 1 |
| **Frequency** | Bestraft Wörter umso stärker, je öfter sie schon vorkamen. Positive Werte reduzieren Wortwiederholungen. | -2 bis 2 |
| **Presence** | Bestraft Wörter, die überhaupt schon vorkamen. Positive Werte schieben das Modell zu neuen Themen. | -2 bis 2 |

**Frequency** und **Presence** sind die Wiederholungsstrafen.

**Reasoning effort** sagt einem Modell mit Denkmodus – einem Modell, das ein Problem zuerst in verborgenen Schritten durcharbeitet –, wie viel es vor der Antwort nachdenken soll. Zur Wahl stehen **Off** (aus), **Low**, **Medium**, **High**, **Extra high** und **Maximum**. Gemini Helium hat außerdem **Minimal**. Nimmt das Modell deine Stufe nicht an, sendet Marinara die nächstgelegene, die es annimmt. Sobald du ein Modell gewählt hast, tragen die Schaltflächen den Namen der Stufe, die dieses Modell bekommt; **Maximum** kann also als **Max**, **Extra high** oder **High** erscheinen. OpenRouter, NanoGPT und Mistral geben in ihrer Modellliste die Stufen jedes Modells an, und die Schaltflächen richten sich nach dieser Liste.

- Ist der Send-Schalter an, fordert **Off** den Dienst auf, das Nachdenken abzuschalten, sofern das Modell das bekanntermaßen unterstützt. Manche Modelle können das Nachdenken nicht abschalten und liefern womöglich trotzdem Reasoning zurück. Soll gar nicht nachgedacht werden, nimm ein Modell ohne Denkmodus.
- Ist der Send-Schalter aus, geht keine Reasoning-Vorgabe raus, und der Dienst nutzt seinen eigenen Standard.

Manche Modelle denken immer nach, etwa Mistral 5, Kimi K3 und MiniMax M4. Bei ihnen fehlt die Schaltfläche **Off**, und für ein früher gespeichertes **Off** sendet Marinara **Low**. **Temperature** und **Top P** sind bei ihnen fest vorgegeben, deshalb lässt das Panel beide weg. Erhält MiniMax M4 keine Stufe, denkt es mit **Max** nach.

**Verbosity** legt fest, wie lang und detailliert Antworten ausfallen sollen: **None**, **Low**, **Medium** oder **High**. Nur manche Modelle werten die Einstellung aus.

## Tuning-Tipps

Ändere immer nur eine Einstellung auf einmal, damit du erkennst, was geholfen hat. Das sind Faustregeln, und Modelle verhalten sich unterschiedlich.

| Problem | Versuch |
| --- | --- |
| Antworten wirken steif oder wiederholen sich | **Temperature** leicht anheben, auf einen Wert zwischen 1,1 und 1,3. |
| Antworten wirken chaotisch oder gehen am Thema vorbei | **Temperature** senken, auf einen Wert zwischen 0,7 und 0,9. |
| Antworten brechen ab | **Max output tokens** anheben. |
| Ein Charakter wiederholt dieselben Formulierungen | **Frequency** oder **Presence** leicht anheben, auf einen Wert zwischen 0,3 und 0,6. |

Welche Parameter für eine Nachricht gesendet wurden, zeigt **Peek prompt**. Dort siehst du den zusammengebauten Prompt sowie Modell, Temperature, Max Tokens, Reasoning effort und mehr.

<a id="the-send-switch"></a>

## Der Send-Schalter

Jeder numerische Parameter außer **Min P** hat neben seinem Namen einen kleinen Schalter, ebenso **Reasoning effort** und **Verbosity**. Er hat keine Textbeschriftung. Zeig mit der Maus darauf, dann erscheint „This parameter is sent to the model“ oder „This parameter is not sent to the model.“

- An: Marinara nimmt den Parameter in die Anfrage auf.
- Aus: Marinara lässt ihn weg, und der Dienst nutzt seinen eigenen Standard. Das ist etwas anderes als ein Wert wie 0 oder 1, der dem Dienst immer noch vorgibt, was er nutzen soll. **Min P** hat keinen Schalter: Bei 0 wird nichts gesendet, jeder höhere Wert geht an die Dienste, die ihn unterstützen (siehe Tabelle oben).

Nutz ihn, wenn ein Dienst meldet, dass sich zwei Einstellungen nicht zusammen verwenden lassen (schalte eine ab), oder wenn eine Fehlermeldung sagt, dass ein Parameter nicht akzeptiert wird (schalte ihn ab) oder zwingend nötig ist (schalte ihn ein).

In den **Advanced parameters** eines Chats werden standardmäßig nur **Max output tokens** und **Reasoning effort** gesendet.

## Standardwerte

Das sind die Werte, die der Editor anzeigt, nicht immer die, die gesendet werden. Ohne Preset beginnt die Generierung mit 4.096 Ausgabe-Tokens, bevor Modell- und Chat-Überschreibungen greifen. Die Zeile **Effective** (wirksamer Wert) zeigt den aufgelösten Wert.

| Parameter | Startwert | Standardmäßig gesendet |
| --- | --- | --- |
| Temperature | 1 | Nein |
| Max output tokens | 4.096 in Conversation, 8.192 in Roleplay; keine Überschreibung durch Game | Ja |
| Top P | 1 | Nein |
| Top K | 0 (aus) | Nein |
| Min P | 0 (aus) | Nein; ein Wert über 0 wird gesendet, wo Min P unterstützt wird |
| Frequency | 0 | Nein |
| Presence | 0 | Nein |
| Reasoning effort | Maximum | Ja |
| Verbosity | High | Nein |

Ein Wert bleibt im Feld sichtbar, auch wenn sein Send-Schalter aus ist. Gesendet wird er erst, wenn du den Schalter einschaltest.

## Prefills und Thinking tags

**Assistant prefill** (vorgegebener Antwortanfang) ist optionaler Text, der an den Anfang der KI-Antwort gesetzt wird. Lass das Feld leer, solange ein Modell es nicht unterstützt.

- Es ist das Letzte, was gesendet wird – nach deiner Nachricht und nach jeder Anweisung, die darauf folgt.
- Endet der Chat mit einer KI-Antwort und steht **Post-processing messages** auf **Apply**, wird das Prefill ans Ende dieser Antwort angehängt.
- Manche Modelle lehnen einen Prompt ab, der mit den eigenen Worten der KI endet, darunter **Claude (Subscription)** mit jedem Modell. Bei ihnen setzt Marinara das Prefill stattdessen an den Anfang der letzten KI-Antwort, sodass die neue Antwort nicht damit beginnt.
- In einem Chat ohne bisherige KI-Antwort wird das Prefill am Ende als deine Nachricht gesendet.

**Assistant reasoning prefill** (vorgegebener Anfang des Denkprozesses) ist optionaler verborgener Text, der an den Anfang des Reasonings der KI gesetzt wird, vor der sichtbaren Antwort. Nutz es nur bei Modellen, die ein separates Reasoning-Prefill unterstützen, etwa Kimi K3. Du kannst es zusammen mit **Assistant prefill** verwenden.

**Thinking tags** (Denk-Tags) sagen Marinara, wie ein Modell sein verborgenes Reasoning im normalen Text markiert, damit Marinara dieses Reasoning hinter **View model thoughts** verstecken kann. Trag pro Zeile eine Klammerung ein, mit einer Lücke in der Mitte für den verborgenen Text. Gängige Klammerungen wie think, thinking, thought, Pipe, Channel und Klammerpaare erkennt Marinara bereits. Das Feld brauchst du nur für eine ungewöhnliche Klammerung.

## Custom parameters

Über **Custom parameters** (eigene Parameter) fügst du rohe Einstellungen hinzu, für die Marinara kein eigenes Feld hat. Tipp ein JSON-Objekt ein, und Marinara mischt es in die Anfrage.

- Als Standardwerte eines Modells gespeichert, gehen sie bei jeder Textgenerierung mit diesem Modell mit: Conversation, Roleplay, Game, Noodle, Zusammenfassungen, Agenten und installierte Agentenpakete. Das gilt auch für eigene Endpunkte auf deinem eigenen Rechner.
- Custom parameters pro Chat kommen für diesen Chat hinzu und überschreiben gleichnamige Schlüssel, die beim Modell gespeichert sind.
- Ein falscher Schlüssel kann dazu führen, dass der Dienst die Anfrage ablehnt. Schreib `true`, `false` und `null` klein. Lass das Feld leer, solange dich nicht die Anleitung eines Dienstes auffordert, einen Schlüssel hinzuzufügen.

## Service tier

**Service tier** erscheint nur, wenn das Konto des Chats OpenRouter oder NanoGPT nutzt. Damit legst du fest, wie der Dienst deine Anfrage weiterleitet. **Default** schickt keine Stufe mit. **Flex** kann günstiger und langsamer sein. **Priority** kann schneller sein und mehr kosten.

## Save as connection default

Ganz unten in **Erweiterte Parameter** speichert **Als Verbindungsstandard speichern** deine aktuellen Werte beim Modell. Neue Chats mit diesem Modell starten danach mit diesen Werten. Die Schaltfläche erscheint nur bei einem gespeicherten, normalen Modell. Beim Zufallspool und beim eingebauten Modell bleibt sie ausgeblendet.

**Reset to defaults** (auf Standard zurücksetzen) verwirft jede Änderung dieses Chats und stellt seine geerbten Einstellungen wieder her. Geerbte Send-Schalter folgen dem gewählten Modell. Ein Send-Schalter, den du selbst geändert hast, bleibt bis zum Zurücksetzen eine Chat-Überschreibung.

## Wie Standards sich schichten und überschreiben

Marinara löst jeden Parameter über diese Liste auf. Spätere Punkte überschreiben frühere.

1. Die **Parameters** des Presets oder die eingebauten Standardwerte, wenn kein Preset genutzt wird. Die Ausgabe beginnt bei 4.096 Tokens, weil Presets keine Ausgabelimits setzen können. In Roleplay hat **Prompt preset override** (Prompt-Preset überschreiben) eines Modells Vorrang vor dem im Chat gewählten Preset.
2. Die **Standard-Chatparameter** des Modells.
3. Die **Advanced parameters** dieses Chats.
4. Ausgabelimits. Game wendet das bekannte Ausgabelimit des Modells an, und das beim Modell gespeicherte **Max output tokens override** begrenzt Anfragen in jedem Modus. Der verfügbare Kontext kann das Budget weiter verringern.

Die Zeile **Wirksam** neben einem Parameter zeigt den verwendeten Wert und die Ebene, aus der er stammt, zum Beispiel **Wirksam: 16384 · dieser Chat** oder **Wirksam: 4096 · Obergrenze für Ausgabe-Tokens**, wenn die beim Modell gespeicherte Obergrenze greift. Ein ausgeschalteter Send-Schalter erscheint als **nicht gesendet**. Dienste können trotzdem Parameter verlangen oder nicht unterstützte Werte anpassen. Custom parameters und die Anpassung an den Kontext können die endgültige Anfrage verändern. Das Zurücksetzen der Chat-Parameter entfernt nur die Überschreibung dieses Chats (Punkt 3). Der Wert kommt dann aus den **Standard-Chatparameter** des Modells, falls gesetzt, sonst aus dem Preset. Ausgabelimits (Punkt 4) gelten danach weiterhin.

Kein Modus setzt eigene Werte obendrauf. Eine [Szene](../roleplay/scenes.md) folgt diesen Schichten wie jeder Roleplay-Chat. Game nutzt die gespeicherten Modell- und Chat-Parameter, ohne Sampling, Reasoning oder eine Mindestgröße für die Ausgabe zu erzwingen.

## Manche Modelle ignorieren manche Parameter

Nicht jedes Modell akzeptiert jeden Parameter. Weiß Marinara, dass ein Modell eine Einstellung ignoriert oder ablehnt, lässt es sie aus der Anfrage heraus und blendet ihr Bedienelement aus. Häufig ist das bei Reasoning-Modellen, die Sampling-Einstellungen wie Temperature verweigern. Beispielsweise akzeptieren Modelle von Gemini 3 und Gemini 4 weder **Temperature** noch **Top P**, **Top K**, **Frequency** oder **Presence**.

Manche Dienste blockieren eine Einstellung auch dann, wenn das Modell selbst sie akzeptiert. OpenRouter listet auf, was jedes Modell annimmt, und Marinara blendet den Rest aus. Andere Dienste teilen das erst mit, indem sie eine Anfrage ablehnen. Nennt die Ablehnung eine dieser Einstellungen, sendet Marinara die Nachricht noch einmal ohne sie, damit die Antwort trotzdem ankommt. Für diesen Dienst und dieses Modell lässt Marinara die Einstellung ab dann weg. Ihr Bedienelement wird wie die anderen ausgeblendet. Marinara merkt sich das 30 Tage lang. Eine Einstellung, die du selbst unter Custom parameters hinzufügst, wird immer so gesendet, wie du sie eingetragen hast.

Bei einem Auto-Routing-Modell, bei dem jedes Mal ein anderes Modell antworten kann, verhalten sich Parameter womöglich von Zug zu Zug unterschiedlich. Leg dich auf ein Modell fest, damit das Verhalten stabil bleibt.

<a id="parameters-for-agents"></a>

## Parameter für Agenten

Agentenaufrufe nutzen die **Standard-Chatparameter**, die bei dem Modell gespeichert sind, mit dem sie laufen: zuerst das eigene Modell des Agenten, dann das Modell mit der Aufgabe **Agents** (Agenten), dann das Modell des Chats. Send-Schalter und Modellgrenzen gelten wie bei einer Chat-Antwort. Die Regeln unten erklären, wann Agenten die **Advanced parameters** eines Chats übernehmen.

In Roleplay gelten **Reasoning effort** des Chats und der zugehörige Send-Schalter auch für das **Prompt model** des Illustrators. Automatische Illustrationen, Erzählerbefehle und manuelle Illustrationen übernehmen die Einstellung des Chats, wenn du sie festgelegt hast. Das Ersatzmodell nutzt seinen eigenen gespeicherten Denkaufwand, falls einer gesetzt ist.

- **An Agenten gesendet:** Temperature, Top P, Top K, Frequency, Presence, Reasoning effort, Verbosity, Service tier, Custom parameters, eigene Header und die zusätzlichen Parameter, die du unter **Settings** (Einstellungen), dann **Advanced** (Erweitert), dann **Parameters** hinzufügst, etwa Top A oder einen Seed. Ein Parameter mit ausgeschaltetem Send-Schalter wird nicht gesendet.
- **Nicht an Agenten gesendet:** Max output tokens, Stoppsequenzen, Prefills, Thinking tags und andere Einstellungen für das Promptformat. Jeder Agent behält seinen eigenen Wert für **Max output tokens**.
- **Temperature:** Ein Agent nutzt die beim Modell gespeicherte Temperatur oder 0,7, wenn keine gespeichert ist. Beholder nutzt immer 0, und der Prompt-Autor von Illustrator nutzt seinen eigenen Wert. Während einer Chat-Antwort übernehmen Agenten auf dem Modell des Chats die Temperatur und die Send-Schalter, die der Chat ermittelt hat. Wiederholungen nutzen die gespeicherten Werte des Modells.
- **Reasoning effort:** Eine gewählte Stufe oder **Off** gilt für jeden Agenten auf diesem Modell, wenn das Modell sie annimmt. **Use custom defaults for this model** (eigene Standardwerte für dieses Modell verwenden) lässt Reasoning effort bei den meisten Diensten auf **Maximum** beginnen, bei Codex auf **Default** (Standard). Die Agenten denken dann auf der höchsten Stufe nach, was langsamer ist und mehr kostet. Wähl eine niedrigere Stufe oder schalte den Send-Schalter aus, damit sie weniger nachdenken. Ist keine Stufe gespeichert, fordern Agenten, die in JSON antworten, ausgeschaltetes Denken an, und andere Agenten belassen den Standard des Modells. Bei Gemini 4 Argon und Carbon lässt sich das Denken nicht abschalten, deshalb senden ihre Agenten bei Google AI Studio und Vertex stattdessen **Medium** und die von Gemini 4 Hydrogen, Gemini 4 Neon und Gemini Helium **High**.
- **Zusätzlicher Platz zum Nachdenken:** Ist beim Modell ein Reasoning effort gespeichert, oder ist es Gemini 4 Argon, Carbon, Hydrogen oder Neon oder Gemini Helium, gibt Marinara zusätzlich zu **Maximale Ausgabe-Tokens** des Agenten Platz zum Nachdenken – innerhalb der beim Modell gespeicherten Ausgabegrenze, seines eigenen Limits und des freien Kontexts. Ein eigener Endpunkt bekommt diesen Platz auch dann, wenn er die Stufe nicht sendet.

Installierte Agentenpakete folgen denselben gespeicherten Werten. Ein Wert, den das Modell speichert und sendet, ersetzt die Vorgabe des Pakets; alles, was nicht gesetzt ist, behält die eigene Einstellung des Pakets. Sind **Reasoning effort** oder **Max output tokens** beim Modell ausgeschaltet, werden sie nicht gesendet, auch wenn das Paket sie anfordert. Temperature und Verbosity sind anfangs ausgeschaltet, daher bleibt bei ihnen der eigene Wert des Pakets.

Das Planen einer Szene und die Zusammenfassung, die **Szene beenden** schreibt, folgen den gespeicherten Werten des Modells auf dieselbe Weise. Die Planung behält ihr eigenes Limit von 16.384 Ausgabe-Tokens, sofern beim Modell kein größeres gespeichert ist. Ein kleiner gespeicherter Wert für **Maximale Ausgabe-Tokens** schneidet den Plan also nicht ab.

## Grenzen für den Chatverlauf

Diese Einstellungen unter **Advanced parameters** legen fest, wie viel Chatverlauf jeder Prompt enthält. Sie werden nicht als Parameter an das Modell gesendet.

### Grenze für Kontextnachrichten

**Kontextnachrichten begrenzen**, auch als **Limit für Kontextnachrichten** beschriftet, schickt statt des ganzen Chats nur die letzten N Nachrichten. Standardmäßig ist die Option aus. Schaltest du sie ein, steht die Anzahl auf 50; möglich sind 1 bis 9.999. Dabei wird auch **Alte Nachrichten schrittweise entfernen** mit dem Wert 10 eingeschaltet, sofern du noch keine Schrittgröße festgelegt hast. Denn wenn bei jeder Antwort eine einzelne Nachricht wegfällt, kann das Prompt-Caching den Verlauf nicht wiederverwenden. Eine kleinere Zahl senkt die Kosten und beschleunigt alles, dafür erinnert sich die KI an weniger.

In einem Roleplay-Chat mit eingeschaltetem **Advanced memory recall** (erweiterter Erinnerungsabruf) gilt diese Grenze nicht. Wie viel Verlauf mitgeht, legt Advanced memory recall über **Maximum allowed context before compression (tokens)** fest. Willst du weniger senden, senk diesen Wert unter **Chat settings → Memory recall**. Siehe [Advanced memory recall](../agents/advanced-memory.md).

<a id="drop-old-messages-in-steps"></a>

### Alte Nachrichten schrittweise entfernen

**Alte Nachrichten schrittweise entfernen** ist standardmäßig aus. Ist die Option an, entfernt Marinara alte Nachrichten in Gruppen dieser Größe aus dem Prompt statt einer Nachricht pro Antwort. Die Anzahl beginnt bei 10; möglich sind 2 bis 100.

Ohne diese Option fällt in einem langen Chat bei jeder Antwort die älteste Nachricht weg, sobald eine Grenze erreicht ist. Der Anfang des Verlaufs ändert sich dann in jedem Zug, sodass das Prompt-Caching ihn nicht wiederverwenden kann. Bei einer Schrittgröße von 10 bleibt der Anfang etwa zehn neue Nachrichten lang gleich, dann fallen zehn auf einmal weg. Die meisten Antworten verwenden den zwischengespeicherten Verlauf erneut; etwa jede zehnte Antwort schreibt einen neuen Cache. Für den übrigen Prompt siehe [Abschnitte für Prompt-Caching anordnen](presets.md#order-sections-for-prompt-caching).

Das gilt überall, wo alte Nachrichten abgeschnitten werden:

- **Kontextnachrichten begrenzen**.
- Die Kontextgröße der Verbindung, wenn der Prompt zu lang ist.
- **Max messages** im Chatverlauf des Presets.
- Zusammengefasste Nachrichten, wenn **Zusammengefasste Nachrichten ausblenden** an ist. Hier bildet die Zusammenfassung selbst den Schritt: Zusammengefasste Nachrichten werden nur in dem Zug aus dem Chatverlauf entfernt, in dem eine neue Zusammenfassung gespeichert wird. In diesem Zug ändern sich die vergangenen Ereignisse ohnehin. Zwischen den Zusammenfassungen bleibt der Anfang des Verlaufs gleich.

Der Nachteil: Direkt nach einem Schritt sieht die KI bis zu so viele alte Nachrichten weniger, als eigentlich hineinpassen würden. Eine Schrittgröße über der Hälfte von **Kontextnachrichten begrenzen** wird auf die Hälfte des Limits begrenzt, damit nach einem Schritt nie nur wenige Nachrichten übrig bleiben. Advanced memory recall bemisst den Verlauf stattdessen nach Szenen; solange es an ist, wird diese Einstellung ausgeblendet.

Wenn automatische Zusammenfassungen die zusammengefassten Nachrichten ausblenden, setze **Kontextnachrichten begrenzen** mindestens auf folgende Summe: **Ende der letzten Nachrichten**, der Wert **Alle** der Zusammenfassung, zwei Nachrichten für jede Antwort unter **Rückblickend lesen**, eine für die Nachricht, die beantwortet wird, und die Schrittgröße. Bei 10 neuesten Nachrichten, Alle 5, Rückblickend lesen 1 und einer Schrittgröße von 10 ergibt das 28. Ein niedrigeres Limit entfernt Nachrichten zwischen den Zusammenfassungen, und jedes Entfernen schreibt den Cache erneut. Die erweiterten Parameter zeigen diese Zahl an, wenn das Limit darunter liegt.

Ist **Memory recall** an, werden Nachrichten für den Erinnerungsabruf gespeichert, sobald sie das Limit verlassen. Mit eingeschalteten Schritten beginnt das einen Schritt früher, damit auch eine vorzeitig entfernte Nachricht noch abgerufen werden kann.

### Exclude past reasoning

**Exclude past reasoning** (früheres Reasoning ausschließen) ist standardmäßig an. Gespeichertes Reasoning aus früheren Zügen bleibt damit aus neuen Prompts heraus. Lass die Option an, solange du keinen klaren Grund hast, altes Reasoning erneut einzuspeisen.

Schaltest du sie aus, erscheint **Past reasoning blocks** (frühere Reasoning-Blöcke). Der Standard ist 1 und behält den neuesten verfügbaren Reasoning-Block. Der Wert 0 nimmt alle verfügbaren Blöcke auf. Gespeicherte Gedanken werden dadurch nicht gelöscht, und erneut gesendet werden kann nur Reasoning, das das aktuelle Modell unterstützt.

## Image captioning

Mit **Image captioning** (Bildbeschreibung) beschreibt Marinara jedes angehängte Bild mithilfe eines anderen Modells in Worten, statt das Bild selbst zu senden. Nutz das bei Modellen, die keine Bilder sehen können. Standardmäßig ist die Option aus.

1. Schalte in **Advanced parameters** die Option **Image captioning** ein.
2. Wähl im Dropdown-Menü **Captioning model** (Modell für die Bildbeschreibung) ein Modell.
3. Optional: Bearbeite **Prompt für Bildbeschreibungen**, die Anweisungen, die mit jedem Bild gesendet werden. Die Schaltfläche zum Zurücksetzen oder das Leeren des Felds stellt den engineweiten Prompt für „Bilder lesen“ wieder her. Der Prompt wird nur für diesen Chat gespeichert; **Als Verbindungsstandard speichern** kopiert ihn nicht.

Das Feld erscheint auch bei ausgeschaltetem Schalter, wenn auf dem Tab **Jobs** (Aufgaben) des Panels **Connections** ein Modell für **Image reading** (Bilder lesen) festgelegt ist: Dieses Modell beschreibt dann die Bilder des Chats, wenn dessen eigenes Modell sie nicht sehen kann.

<a id="what-the-reading-model-is-asked"></a>

### Was das Modell beim Lesen gefragt wird

Öffne im Panel **Connections** den Tab **Jobs** (Aufgaben) und klick dann auf das Reglersymbol neben **Image reading** (oder wähle unter der Modellliste in **Model for Image reading** die Option **Image reading settings**). Diese Einstellungen gelten für jeden Chat:

- **Anweisungen**: der System-Prompt, der mit jedem Bild gesendet wird. Ein eigener **Prompt für Bildbeschreibungen** im Chat ersetzt ihn.
- **Anfrage**: die Nachricht, die mit jedem Bild gesendet wird. `{{filename}}` wird zum Dateinamen des Bildes.
- **Antwortlänge (Tokens)**: standardmäßig 700. Ein nachdenkendes Modell verbraucht einen Teil davon fürs Nachdenken. Gib ihm deshalb mehr Platz (oder schalte sein Nachdenken aus), wenn Beschreibungen leer oder abgeschnitten zurückkommen. Das Limit **Maximale Ausgabe-Tokens** beim Modell gilt weiterhin.
- **Temperatur**: standardmäßig 0,2.

**Anweisungen** und **Anfrage** haben eine Schaltfläche zum Zurücksetzen, die den eingebauten Text wiederherstellt. Leere **Antwortlänge** oder **Temperatur**, um wieder den eingebauten Wert zu verwenden. Beschreibt ein lokales Modell ein Bild bei einer direkten Anfrage gut, aber nicht über Marinara, kopiere den dort verwendeten System-Prompt und die Frage in **Anweisungen** und **Anfrage**. In die Antwort eingebettete Denkschritte des Modells (`<think>…</think>`) werden aus der Beschreibung entfernt.

Wenn es nicht funktioniert hat: Schlägt die Bildbeschreibung fehl, weil das Modell dafür defekt oder gelöscht ist oder nichts zurückliefert, bricht die Antwort mit dem Fehler **Image captioning failed** ab. Marinara sendet dann nicht ersatzweise das Bild. Repariere oder wechsle das Modell für die Bildbeschreibung, oder schalte **Image captioning** aus.

## Verwandte Anleitungen

- [Preset-Editor und Prompt-Manager](presets.md)
- [Peek prompt: Sieh nach, was die KI bekommen hat](../chats/peek-prompt.md)
- [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md)
