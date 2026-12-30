# Lorebook-Einträge: Schlüsselwörter, Position und Timing

Ein Eintrag ist eine einzelne Tatsache in einem Lorebook, zusammen mit den Regeln, die entscheiden, wann Marinara sie in den Prompt einfügt. In dieser Anleitung erfährst du, wie du Einträge anlegst, Schlüsselwörter und Eintragstypen wählst, festlegst, wo ein Eintrag im Prompt eingefügt wird, und das Timing steuerst.

Bevor du anfängst: Leg ein Lorebook an und öffne es. Siehe [Lorebooks – Überblick](overview.md).

## Der Entries-Tab

Öffne ein Lorebook im Panel **Lorebooks**. Der Editor hat zwei Tabs, **Overview** (Übersicht) und **Entries** (Einträge). Klick auf **Entries**, um die Liste zu sehen. Das Badge am Tab zeigt, wie viele Einträge du hast.

Die Werkzeugleiste bietet diese Bedienelemente:

- **Search entries…** (Einträge durchsuchen) filtert nach Name, Schlüsselwörtern oder Inhalt.
- Das Sortiermenü bietet **Prompt-Reihenfolge** (die Stelle der Einträge im Prompt, dann **Reihenfolge** innerhalb jeder Stelle), **Einträge**, **Name A→Z**, **Name Z→A**, **Tokens ↓**, **Keys ↓**, **Fired ↓**, **Newest** und **Oldest**. Die ↓-Optionen sortieren vom höchsten zum niedrigsten Wert.
- **Auswählen** schaltet die Stapelbearbeitung ein, damit du mehrere Einträge auf einmal ändern, kopieren, verschieben oder löschen kannst. Siehe [Viele Einträge auf einmal bearbeiten](#edit-many-entries-at-once).
- **Add folder** (Ordner hinzufügen) legt einen Ordner an (siehe [Eintrags-Ordner](#entry-folders)).
- **Add entry** (Eintrag hinzufügen) legt ganz oben einen leeren Eintrag an.

Eine Zeile unter der Werkzeugleiste zeigt die Anzahl der Einträge, die Anzahl der Ordner und die geschätzte Token-Summe aller Eintragsinhalte.

## Einträge anlegen und bearbeiten

1. Klick auf **Add entry**. Eine neue Zeile erscheint.
2. Trag in der Zeile einen Namen ein. Jeder Eintrag braucht einen. Der Name ist für dich und für die Suche da, nicht für die KI.
3. Klick auf die Zeile oder auf ihren Pfeil. Unter der Zeile öffnet sich ein Panel mit allen Feldern.
4. Tipp ein Schlüsselwort in **Primary keys** (Hauptschlüsselwörter) ein und drück <kbd>Enter</kbd>. Schreib dann den Text für die KI in **Content** (Inhalt). Siehe [Inhalt und Schlüsselwörter](#content-and-keys).

Änderungen speichern sich von selbst. Das aufgeklappte Panel zeigt **Autosaving…**, dann **Saving…** und dann **Saved automatically**. Schlägt das Speichern fehl, bleibt dein Text erhalten, und Marinara versucht es bei deiner nächsten Änderung erneut.

Zum Kopieren klickst du in der Zeile eines Eintrags auf **Duplicate entry** (Eintrag duplizieren). Zum Entfernen klickst du auf **Delete entry** (Eintrag löschen) und bestätigst. Am Computer erscheinen diese Schaltflächen, wenn du auf die Zeile zeigst.

<a id="content-and-keys"></a>

### Inhalt und Schlüsselwörter

| Feld | Was es ist |
| --- | --- |
| **Primary keys** | Wörter, die den Eintrag auslösen. Tipp ein Schlüsselwort ein und drück <kbd>Enter</kbd>, um es hinzuzufügen. Schon ein einziger Treffer aktiviert einen **Normal**-Eintrag. |
| **Content** | Der Text, der an die KI geht. Schreib eine schlichte Tatsache. Er kann [Makros](../prompts/macros.md) verwenden, und unter dem Feld steht eine Token-Schätzung. |
| **Secondary keys** | Zusätzliche Schlüsselwörter, die nur **Selective**-Einträge nutzen. |
| **Description** | Eine kurze Zusammenfassung, die nur der Agent **Knowledge Router** liest. Sie geht nie an das Hauptmodell. Siehe [Wissensquellen](../agents/knowledge-sources.md). |

Eine Liste mit mehr als 10 Schlüsselwörtern zeigt die ersten 10. Klick auf **Show N more** (N weitere anzeigen), um den Rest zu sehen, und auf **Collapse** (Einklappen), um ihn wieder auszublenden. Ausgeblendete Schlüsselwörter treffen weiterhin.

Ein Eintrag namens `Silverhaven` mit den Schlüsselwörtern `Silverhaven` und `the capital` und dem Inhalt `Silverhaven is the mountain capital. Its people mine blue crystal and distrust outsiders.` erreicht die KI zum Beispiel immer dann, wenn eines der beiden Schlüsselwörter im jüngsten Chatverlauf auftaucht.

### Den Inhalt mit dem Zauberstab schreiben

Die Zauberstab-Schaltfläche über **Content** schreibt den Text für dich. Gib dem Eintrag zuerst einen Namen und ergänze Notizen, die die KI nutzen soll, etwa ein paar Wörter in **Content** oder **Description**. Marinara fordert 50–200 Wörter an oder ungefähr so viele, wie **Content** gerade enthält, falls das mehr sind. Hat der Eintrag keine Primary keys und ist er nicht **Constant** (siehe [Einen Eintragstyp wählen](#choose-an-entry-type)), schlägt der Zauberstab auch Schlüsselwörter vor.

Die KI liest außerdem den Namen und die Beschreibung des Lorebooks und seine anderen Einträge. Einträge, die der Text deines Entwurfs aktivieren würde, und **Constant**-Einträge werden mit ihrem Inhalt gesendet, soweit der Platz reicht und ihre eigenen Filter es zulassen. Von den übrigen Einträgen wird nur der Name gesendet, und ausgeschaltete Einträge werden gar nicht gesendet.

Das Ergebnis speichert sich von selbst, genau wie Text, den du selbst eintippst. Bearbeitest du **Content**, während der Zauberstab arbeitet, bleibt dein Text erhalten. Der Zauberstab verwendet dasselbe Modell wie der Zauberstab der Karte. Siehe [Ein Kartenfeld mit dem Zauberstab schreiben](../characters/creating-and-editing-characters.md#write-a-card-field-with-the-wand).

### Regeln für Schlüsselwort-Treffer

Standardmäßig trifft ein Schlüsselwort, sobald es irgendwo im jüngsten Chatverlauf vorkommt; Groß- und Kleinschreibung spielt dabei keine Rolle. Drei Bedienelemente ändern das.

- **Whole words** (Eintrags-Panel, standardmäßig aus): Das Schlüsselwort muss ein ganzes Wort sein. `Ash` trifft „Ash“, aber nicht „cash“.
- **Case sensitive** (Eintrags-Panel, standardmäßig aus): Groß- und Kleinschreibung müssen übereinstimmen. `IT` trifft „IT“, aber nicht „it“.
- **Regex** (ein Symbol in der Zeile mit dem Tooltip **Enable regex key matching**, standardmäßig aus): Jedes Schlüsselwort gilt als regulärer Ausdruck, also als Muster, das Text abgleicht. Das Symbol färbt sich orange, wenn es an ist.

Nutz **Regex** nur, wenn du dich mit regulären Ausdrücken auskennst. Jedes Muster läuft mit einem kurzen Zeitlimit, und ein Muster, das zu lange läuft, trifft nicht – halte Muster deshalb einfach. `\bVlad(?:'s)?\b` trifft zum Beispiel „Vlad“ und „Vlad's“.

<a id="choose-an-entry-type"></a>

## Einen Eintragstyp wählen

Klick auf den farbigen Punkt in der Zeile, um das Typmenü zu öffnen.

- **Normal** (grüner Punkt, der Standard): wird aktiv, wenn ein Primary Key trifft. Nimm ihn für die meisten Einträge: Personen, Orte, Gegenstände. Gib jedem drei bis acht konkrete Schlüsselwörter.
- **Konstant** (gelber Punkt): wird jedes Mal aktiv, solange das Lorebook aktiv ist – ganz ohne Schlüsselwort. Nimm ihn für die wenigen Tatsachen, die immer präsent sein müssen, etwa das Jahr oder den Ton. Timing, Wahrscheinlichkeit und Filter gelten trotzdem.
- **Selective** (roter Punkt): wird aktiv, wenn ein Primary Key trifft und die Logik der Secondary keys aufgeht. Nimm ihn, wenn ein Allerweltswort sonst in der falschen Szene auslösen würde.

Jeder **Constant**-Eintrag kostet bei jeder Nachricht Tokens, also halte ihre Zahl klein.

Für einen **Selective**-Eintrag ergänzt du **Secondary keys** (Zweitschlüsselwörter) und wählst eine **Logic**-Schaltfläche (Verknüpfung).

| Logic | Wann der Eintrag auslöst |
| --- | --- |
| **AND any** | Mindestens ein Secondary Key kommt ebenfalls vor. |
| **AND all** | Jeder Secondary Key kommt ebenfalls vor. |
| **NOT any** | Kein Secondary Key kommt vor. |
| **NOT all** | Nicht alle Secondary keys kommen gemeinsam vor. |

Ein Eintrag mit dem Primary Key `king`, dem Secondary Key `Silverhaven` und **AND any** löst zum Beispiel nur aus, wenn der Chat beide erwähnt.

Wenn es nicht funktioniert hat: Ein **Normal**-Eintrag ohne Schlüsselwörter bietet nichts, was treffen könnte. Ergänze Schlüsselwörter oder stell ihn auf **Constant**. Ein Eintrag ohne Schlüsselwörter lässt sich zwar trotzdem nach Bedeutung finden, aber nur bei vollständig eingerichteter [semantischer Suche](semantic-search.md).

## Position, Depth und Order

Diese Bedienelemente legen fest, wo ein aktivierter Eintrag im Prompt eingefügt wird. Auf einem breiten Bildschirm sitzen sie in der kompakten Zeile. Auf einem schmalen Bildschirm tippst du in der Zeile auf die Schaltfläche **Schnellsteuerung des Eintrags**.

| Bedienelement | Was es tut |
| --- | --- |
| **Position** | Wohin der Eintrag kommt. Der Standard ist **Before character definitions**. |
| **Before character definitions** | Vor der Charakterkarte im Prompt. Kurzbeschriftung in der Zeile: **↑Char**. |
| **After character definitions** | Hinter der Charakterkarte. Kurzbeschriftung in der Zeile: **↓Char**. |
| **@ Depth** | Mitten im Chatverlauf. Kurzbeschriftung in der Zeile: **@Depth**. |
| **Outlet** | Nirgendwo automatisch (siehe unten). |
| **Depth** | Erscheint nur bei **@ Depth**. Wie viele Nachrichten vor der neuesten der Eintrag sitzt. Standard 4. |
| **Reihenfolge** | Die Reihenfolge, wenn mehrere Einträge aktiv werden. Ein niedrigerer Wert kommt zuerst und bleibt erhalten, wenn das Budget nicht für alle Einträge reicht. Standard 100. |

**Vor den Charakterdefinitionen** und **Nach den Charakterdefinitionen** werden dort eingefügt, wo das Preset seine Lorebook-Marker platziert. Ein **Lorebook marker (all)** fügt die Positionen ein, die kein früherer Marker bereits eingefügt hat. Ist er der einzige Marker, fügt er beide zusammen ein. Das mitgelieferte **Marinara's Universal Preset** hat einen solchen Marker vor dem Chatverlauf. Siehe [Abschnitte und Marker](../prompts/presets.md#sections-and-markers).

Die Einstellung **Role** (Rolle) sitzt im aufgeklappten Eintrags-Panel, nicht in der Schnellsteuerung. Sie kennzeichnet den eingefügten Text als **System**, **User** oder **Assistant**, wirkt sich nur bei **@ Depth** aus und steht standardmäßig auf **System**.

Lass diese Einstellungen auf ihren Standardwerten, solange ein Eintrag nicht mehr braucht. Setz **@ Tiefe** sparsam ein. Der Text wird zwischen den jüngsten Nachrichten eingefügt und unterbricht das Gespräch. Verwende das deshalb nur für eine Regel, die das Modell immer wieder vergisst, oder für eine Tatsache, die sich gerade geändert hat. Zum Beispiel „Die Taverne brennt jetzt.“ bei **@ Tiefe** 1.

### Outlet

Ein **Outlet**-Eintrag erscheint nur dort, wo du ein Makro platzierst.

1. Stell **Position** auf **Outlet**. Ein Feld **Outlet name** (Outlet-Name) erscheint.
2. Gib einen exakten Namen ein, etwa `character_rules`; Groß- und Kleinschreibung zählt.
3. Setz `{{outlet::character_rules}}` in einen Prompt-Abschnitt deines [Presets](../prompts/presets.md) oder in den Prompt eines [Conversation-Chats](../prompts/presets.md#conversation-and-game-chats).

Einträge mit demselben Namen hängt Marinara in der Reihenfolge von **Reihenfolge** aneinander, getrennt durch Zeilenumbrüche. Outlet-Makros funktionieren in Prompt-Abschnitten von Presets und im Conversation-Prompt. Game-Chats lassen sie leer. In einem Conversation-Chat kommt ein Outlet-Eintrag, dessen Namen der Prompt nie verwendet, mit den anderen Einträgen in den Lorebook-Block und erreicht das Modell so trotzdem. Es erscheinen nur Einträge, die für diese Antwort aktiviert wurden. Sie unterliegen weiterhin den Regeln für Schlüsselwörter, Wahrscheinlichkeit, Filter, Timing, **Eintragslimit** und **Token-Budget**. Ohne aktive Einträge fügt das Makro nichts ein. Ein Outlet-Eintrag kann kein weiteres Outlet-Makro aufrufen. Zum Makro selbst siehe [Makros](../prompts/macros.md).

## Wahrscheinlichkeit und Timing

**Probability** (Wahrscheinlichkeit) ist die Chance, dass ein Eintrag auslöst, wenn seine Schlüsselwörter treffen. Der Standard ist 100 %. Mit 25 % liegt die Chance jedes Mal bei eins zu vier.

Die **Timing**-Felder steuern das Verhalten über mehrere Nachrichten hinweg. Alle vier sind anfangs nicht gesetzt, also aus.

| Feld | Was es tut | Beispiel |
| --- | --- | --- |
| **Sticky** | Nach dem Auslösen bleibt der Eintrag noch so viele Nachrichten lang aktiv, auch ohne Schlüsselwort-Treffer. | Ein enthülltes Geheimnis bei 3 bleibt drei Nachrichten lang drin. |
| **Cooldown** | Nach dem Auslösen wartet er so viele Nachrichten, bevor er erneut auslösen kann. | Ein Omen bei 5 löst höchstens alle fünf Nachrichten einmal aus. |
| **Delay** | Er kann erst auslösen, wenn der Chat so viele Nachrichten erreicht hat. | Eine Wendung bei 20 bleibt anfangs verborgen. |
| **Ephemeral** | Nach so vielen Aktivierungen schaltet er sich selbst ab. 0 bedeutet unbegrenzt. | Ein Intro-Hinweis bei 1 löst einmal aus. |

**Haftend**, **Abklingzeit** und **Verzögerung** zählen Nachrichten. **Vergänglich** zählt Aktivierungen. Eine Antwort neu zu generieren (ein neuer Swipe) zählt bei keinem davon mit. Wenn du die neueste Antwort neu generierst, beginnt ihr neuer Swipe mit dem Timing vor dieser Antwort, sofern die Antwort ihr Timing gespeichert hat. Der Chat behält das Timing des Swipes, den du gerade ansiehst. Jede andere Neugenerierung behält das aktuelle Timing des Chats: bei einer früheren Antwort oder einer Antwort ohne gespeichertes Timing (einer Antwort, die gespeichert wurde, bevor das Timing mitgespeichert wurde, oder einer Antwort nach der ersten in einem Zug mit mehreren Antworten, etwa den später antwortenden Charakteren eines Gruppenchats). Löschst du eine Antwort, werden auch ihre Änderungen am Timing zurückgenommen.

<a id="decision-activation"></a>

## Aktivierung mit Decisions

Über das Feld **Decision** entscheidet dein Decision-Modell – ein kleines Modell, das Ja-Nein-Fragen beantwortet –, ob ein Eintrag passt. Schreib eine Aussage über den jüngsten Chat, etwa `In the latest message, a dragon is physically present`, und wähl einen Modus.

| Modus | Wirkung |
| --- | --- |
| **Off** | Der Eintrag wird wie gewohnt aktiviert. Das ist der Standard. |
| **Voraussetzen** | Der Eintrag wird wie gewohnt aktiviert, aber nur, wenn die Aussage außerdem wahr ist. Das filtert beiläufige Erwähnungen heraus. |
| **Auslösen** | Die Aussage ist ein weiterer Weg, den Eintrag zu aktivieren, auch wenn kein Schlüsselwort vorkommt. Sie kann den Eintrag bei Umschreibungen und in Situationen aktivieren, die Schlüsselwörter nicht erfassen. |

In der Aussage kannst du Makros wie `{{user}}` und `{{char}}` verwenden.

Bevor du anfängst: Klick im Panel **Connections** (Verbindungen) auf dem Tab **Jobs** (Aufgaben) auf **Decision** (Entscheidung) und wähl ein Modell. Ohne Decision-Modell oder ohne Antwort gilt die Aussage als nein. Der Editor warnt dich, wenn keines gewählt ist.

- Ein Eintrag mit **Voraussetzen** wird dann nicht neu aktiviert. Ein Eintrag, der noch **Haftend** ist, bleibt aber aktiv.
- Eine Aussage mit **Auslösen** aktiviert den Eintrag dann nicht, seine Schlüsselwörter können das aber weiterhin.

Gib wichtigen Einträgen Schlüsselwörter oder einen anderen gewöhnlichen Aktivierungsweg, und nutz **Voraussetzen** nur, um optionales Weltwissen zu filtern.

**Voraussetzen** prüft nur einen Eintrag, der sich bereits über Schlüsselwörter, einen semantischen Treffer, **Konstant** oder einen Kartenort qualifiziert, und lässt ihn dann nur zu, wenn die Aussage außerdem wahr ist. Bei einem **Konstant**-Eintrag beschränkt es den Eintrag auf bestimmte Situationen, etwa Kampfregeln mit `A fight is happening in the latest message`. Einträge, die sich noch nicht qualifiziert haben, werden nicht geprüft.

Decision-Aussagen verursachen zusätzliche Modellanfragen und teilen sich das Limit **Decision statements per turn** (Decision-Aussagen pro Zug). Tipps zur Formulierung, Grenzen, Kosten und zur Wiederverwendung von Antworten findest du unter [Aussagen formulieren](../prompts/conditional-prompts.md#writing-statements), [Grenzen und Kosten](../prompts/conditional-prompts.md#limits-and-cost) und [Antworten wiederverwenden](../prompts/conditional-prompts.md#answer-reuse). Zur Einrichtung des Modells siehe [Decision-Modelle](../connections/decision-models.md).

Weitere Einzelheiten:

- Solange ein Eintrag **Haftend** ist, wird die Aussage nicht erneut abgefragt. Während der Abklingzeit wird sie ebenfalls nicht abgefragt.
- Die Liste aktiver Lorebooks zeigt **decision** bei einem Eintrag, den eine **Trigger**-Aussage aktiviert hat.
- **Peek prompt** fragt nie selbst an. Es zeigt die Antworten, die für den Zug schon vorliegen.
- Decision-Aktivierung gilt nur für Chat-Züge. Bei der Spieleinrichtung und wenn Agenten Lorebooks selbstständig durchsuchen, zählt jede Entscheidungsaussage als Nein.
- Ein `{{#if decision:"..."}}` im Inhalt des Eintrags ist etwas anderes. Es steuert, welche Textteile in einem bereits aktivierten Eintrag enthalten sind.

### Das Decision-Modell Bilder ansehen lassen

Mit einem eingebauten Decision-Modell, das Bilder liest (Liquid d1, Valen oder Winnow), kann sich die Aussage auf Bilder im Chat beziehen, etwa `The newest picture shows a dragon`. Unter dem Feld **Entscheidung** bietet **Dem Entscheidungsmodell zeigen** zwei Listen:

- **Bilder**: **Keine Bilder** (Standard) oder die neuesten 1 bis 3 Bilder im Chat. Jedes Bild verlangsamt die Abfrage der Aussage.
- **Nur fragen bei Bild in**: **Beliebige Nachricht (jedes Mal fragen)** oder die neuesten 1 bis 20 Nachrichten. Ohne Bild darin gilt die Aussage als nein und wird nicht abgefragt.

Ohne ein Modell, das Bilder liest, sind diese Einstellungen ausgegraut. Ein ⓘ nennt den Grund, und die Aussage bekommt nur den Text. Teilen sich mehrere Einträge eine Aussage, wird sie einmal mit der höchsten von ihnen gewählten Bilderzahl abgefragt. Siehe [Was ein Decision-Modell beantworten kann](../connections/decision-models.md#pictures-and-clips).

## Gruppen, Filter und weitere Optionen

Das aufgeklappte Panel enthält weitere Felder.

| Feld | Was es tut |
| --- | --- |
| **Group** | Einträge in derselben Gruppe schließen sich gegenseitig aus. Pro Antwort wird nur einer aktiv. Nimm es für Alternativen, etwa drei Einträge „weather today“. Kombinier es mit einer niedrigen **Probability**, damit Gerüchte nur gelegentlich auftauchen. |
| **Tag** | Ein frei wählbares Schlagwort für deine eigene Sortierung. Auf die Aktivierung wirkt es sich nicht aus. |
| **Locked** | Verhindert, dass der Agent **Lorebook Keeper** diesen Eintrag ändert. Siehe [Referenz der herunterladbaren Agenten](../agents/built-in-agents.md). |
| **No vector** | Nimmt den Eintrag von der semantischen Suche aus. Siehe [Semantische Suche für Lorebooks](semantic-search.md). |
| **Recursion** | Lässt den Inhalt dieses Eintrags weitere Einträge auslösen. Standardmäßig aus. Siehe [Token-Budgets und Rekursion bei Lorebooks](token-budgets.md). |

Der Abschnitt **Kontextfilter & Quellen für Treffer** beschränkt einen Eintrag auf bestimmte Charaktere, Charakter-Tags oder Generierungsarten. Außerdem kannst du dort weitere Kartenfelder, etwa die Charakterbeschreibung, nach den Schlüsselwörtern des Eintrags durchsuchen lassen. In einem Gruppenchat im Modus **Einzeln** zählt bei jeder Antwort nur der Charakter, der sie schreibt; ein Charakterfilter hält den Eintrag also aus den Antworten anderer Charaktere heraus. Bei einer Antwort im Modus **Zusammengeführt (Erzähler)** zählt jeder Charakter im Chat; der Eintrag bleibt also enthalten, wenn irgendein gefilterter Charakter im Chat ist. Nutz diesen Filter für Geheimnisse, die nur ein Charakter kennt.

## Einstellungen für eine Tatsache wählen

Frag dich, wann die KI die Tatsache sehen soll, und nimm dann diese Tabelle zu Hilfe.

| Die Tatsache | Einrichtung |
| --- | --- |
| Gilt immer | **Constant**. Davon nur wenige. |
| Zählt nur, wenn sie genannt wird | **Normal** mit konkreten Schlüsselwörtern wie `Castle Dracul`, `the castle`, `the fortress`. |
| Ihr Schlüsselwort ist ein Allerweltswort wie `king` oder `home` | **Whole words** oder **Selective** mit Secondary keys. |
| Wichtig, aber selten beim Namen genannt | **Normal** mit [semantischer Suche](semantic-search.md) oder breitere Schlüsselwörter. |
| Mehrere Fassungen, die nicht zusammen auftauchen dürfen | Dieselbe **Group**. |
| Eine Regel, die das Modell mitten in der Szene vergisst | **@ Depth** bei etwa 1 bis 4. |

Gewohnheiten, die ein Lorebook schlank halten:

- Nimm konkrete Schlüsselwörter. Ein Schlüsselwort wie `he` oder `the city` trifft fast jede Nachricht und verschwendet Budget.
- Füll **Description** bei jedem Eintrag aus, den der **Knowledge Router** auswählen soll. Er liest die Beschreibung, nicht den Inhalt.
- Bau große Welten als Baum auf. Leg neben einem Eintrag für jedes Mitglied einen Hub-Eintrag für die Gruppe an, etwa einen für das Imperium, der seine Mitglieder aufzählt.
- Lass **Recursion** bei Hubs aus. Sonst zieht schon der Name der Gruppe den vollständigen Eintrag jedes Mitglieds auf einmal in den Prompt.

Nimm zum Beispiel die Regel, wie sich ein Schurke töten lässt – eine Tatsache, die die KI gern vergisst. Stell sie auf **Selektiv** mit **AND any**, schalt **Ganze Wörter** ein und setz **Reihenfolge** auf 10. Nimm die primären Schlüsselwörter `weakness`, `kill`, `destroy`, `stake` und die sekundären Schlüsselwörter `Vlad`, `the count`. Die sekundären Schlüsselwörter verhindern die Aktivierung, wenn die Gruppe einen Wolf tötet. **Ganze Wörter** verhindert, dass `stake` in „mistake“ trifft. Der niedrige Wert unter **Reihenfolge** verhindert, dass der Eintrag weggelassen wird, wenn viele Einträge aktiv werden.

Wie ein Lorebook eingerichtet ist (global, verknüpft oder eingebettet), entscheidet darüber, welche Chats es verwenden. Mehr dazu unter [Lorebooks – Überblick](overview.md) und [Lorebooks mit Charakteren und Personas verknüpfen](linking-to-characters.md).

## Makros im Eintragsinhalt

**Content** wird vor dem Senden wie jeder andere Prompt-Text ausgewertet. Nützliche Makros:

- `{{char}}` und `{{user}}` liefern die Namen, damit ein geteilter Eintrag in jedem Chat gut klingt.
- `{{roll:1d6}}` wirft einen Würfel. `{{setvar::mood::angry}}` speichert einen Wert für diesen Chat, und `{{getvar::mood}}` liest ihn wieder aus.
- `{{random::a::b::c}}` wählt eine Option aus. Ergänze Gewichte, wie in `{{random::common@3::rare@1}}`. Zusammen mit einer niedrigen **Wahrscheinlichkeit** kannst du so eine ganze Zufallsbegegnungstabelle in einem einzigen Eintrag unterbringen.
- `{{include::Entry name}}` fügt den Text eines anderen Eintrags aus demselben Lorebook ein, selbst eines ausgeschalteten. Siehe [Makro zum Einbinden von Lorebook-Einträgen](../prompts/macros.md#lorebook-include-macro).
- `{{// note}}` ist ein Kommentar. Er wird entfernt, bevor die KI ihn sieht und bevor die Rekursion den Text durchsucht; er kann also nie etwas auslösen.

Die vollständige Liste steht unter [Prompt-Makros](../prompts/macros.md).

Ist **Rekursiv** an, durchsucht Marinara den ausgewerteten Inhalt aktivierter Einträge erneut. Text, den ein Makro erzeugt, kann weitere Einträge auslösen.

<a id="edit-many-entries-at-once"></a>

## Viele Einträge auf einmal bearbeiten

1. Klick auf dem Tab **Einträge** auf **Auswählen**. Ein Hinweis zeigt, dass du im Stapelbearbeitungsmodus bist.
2. Markiere die gewünschten Einträge oder klick auf **Alle auswählen**, um jeden Eintrag auszuwählen, der zur aktuellen Suche passt. Halte <kbd>Shift</kbd> gedrückt und klick auf einen Eintrag, um einen Bereich auszuwählen.
3. Nimm eine Änderung vor. Änderst du einen ausgewählten Eintrag, gilt die Änderung für alle ausgewählten Einträge. Namen, Beschreibungen, Schlüssel und Inhalte bleiben für jeden Eintrag eigen.
4. Oder nutze das Panel **N Einträge gesammelt bearbeiten**:
   - **Status**: **Aktivieren**, **Deaktivieren**, **Konstant an** oder **Konstant aus**.
   - **Ordner**: Wähle einen Ordner oder **Kein Ordner (oberste Ebene)** und klick dann auf **Verschieben**.
   - **Schlüssel**: Wähle **Primäre Schlüssel** oder **Sekundäre Schlüssel**, gib durch Kommas getrennte Schlüssel ein und klick dann auf **Hinzufügen** oder **Entfernen**.
   - **Reihenfolge, Tiefe**: **Reihenfolge festlegen** und **Tiefe festlegen**.
   - **Wahrscheinlichkeit**: ein neuer Wert oder leer für immer.
5. Um die ausgewählten Einträge in ein anderes Lorebook zu kopieren oder zu verschieben, klick auf **Kopieren** oder **Verschieben** und wähle das **Ziel-Lorebook**. **Löschen** entfernt sie nach deiner Bestätigung.
6. Klick auf **Fertig**, um die Stapelbearbeitung zu verlassen.

## Einem Eintrag Referenzbilder hinzufügen

Ein Eintrag kann bis zu vier **Referenzbilder** enthalten, etwa eine Karte oder ein Porträt. Wenn der Eintrag aktiviert wird, kann Marinara sie mit dem Prompt senden, sofern das Modell Bilder annimmt und in der Anfrage Platz ist. Werden die Bilder weggelassen, bleibt der Eintragstext trotzdem erhalten.

1. Öffne das Panel des Eintrags.
2. Klick unter **Referenzbilder** auf **Bild hinzufügen** und wähle eine PNG-, JPEG- oder WebP-Datei mit höchstens 5 MB.

Nimmt das Modell keine Bilder an oder enthält die Anfrage schon zu viele, überspringt Marinara die Bilder und zeigt einen Hinweis. Der Eintragstext und die Bildunterschriften werden trotzdem gesendet.

## Ein Lorebook auf Probleme prüfen

Das Panel **Lorebook prüfen** oben auf dem Tab **Einträge** listet Einträge auf, die möglicherweise nicht wie erwartet funktionieren, zum Beispiel:

- ein Eintrag ohne Schlüssel, der nicht **Konstant** ist, oder ein Eintrag mit leerem Inhalt
- ein sehr kurzer Schlüssel oder ein häufiges Wort, das zu oft auslösen könnte
- ein Schlüssel, den auch ein anderer Eintrag verwendet, oder Inhalt, den ein anderer Eintrag wiederholt
- ein ungültiger oder sehr langsamer **Regex**-Schlüssel, der als einfacher Text abgeglichen wird
- ein Eintrag über dem Token-Limit oder ein ausgeschalteter Eintrag

Filtere die Liste nach **Fehler**, **Warnungen** oder **Hinweise** und klick auf **Zum Eintrag**, um einen Eintrag zu öffnen. Wenn alles in Ordnung ist, zeigt das Panel das an.

## Das Werkzeug Keyword test

Das Panel **Keyword test** (Schlüsselwort-Test) oben im Tab **Entries** prüft deine Schlüsselwörter ohne Chat.

1. Klapp **Keyword test** auf.
2. Füg einen Beispielabsatz oder ein paar Nachrichten in das Feld ein.

Einträge, die treffen würden, bekommen einen grünen Akzent und den Chip **Would activate**. **Constant**-Einträge bekommen den Chip **Always active**. Eine Zählzeile zeigt, wie viele eingeschaltete Einträge aktiv würden. Der Schalter **Include other lorebooks** (andere Lorebooks einbeziehen) prüft zusätzlich die eingeschalteten Einträge in deinen anderen Lorebooks.

Der Test ignoriert Timing, Wahrscheinlichkeit, Charakter- und Persona-Filter sowie den Abgleich nach Bedeutung; ein echter Chat kann also trotzdem abweichen.

<a id="entry-folders"></a>

## Eintrags-Ordner

Ordner gruppieren Einträge innerhalb eines Lorebooks. Mit den Bibliotheks-Ordnern im Panel **Lorebooks** haben sie nichts zu tun.

- Klick auf **Add folder** und benenn den Ordner direkt an Ort und Stelle um.
- Zieh einen Eintrag auf einen Ordner, oder nutz die Auswahl **Folder** (Ordner) im Eintrag – das klappt auch per Tippen.
- Zieh einen Ordner auf einen anderen, um ihn zu verschachteln, oder auf den oberen Streifen, um die Verschachtelung aufzuheben.
- Jeder Ordner hat einen Schalter zum Aktivieren (Tooltip „Folder enabled“). Ist er aus, wird kein Eintrag darin mehr aktiv.
- **Clone folder** (Ordner klonen) kopiert den Ordner samt allen Einträgen und Unterordnern.
- **Ordner löschen** entfernt nur den Ordner. Sein Inhalt wird auf die oberste Ebene verschoben.

Als Gruppen erscheinen Ordner nur, wenn du nach **Prompt-Reihenfolge** sortierst und keine Suche aktiv ist. Sonst siehst du eine flache Liste und den Hinweis **Ordneransicht pausiert (Suche leeren und nach Prompt-Reihenfolge sortieren)**.

## Fehlerbehebung

| Symptom | Lösung |
| --- | --- |
| Ein Eintrag löst nie aus. | Gib ihm Schlüsselwörter oder stell ihn auf **Constant**. Prüf, ob das Lorebook eingeschaltet und im Chat aktiv ist. |
| Ein Schlüsselwort hat funktioniert und dann nicht mehr. | Marinara durchsucht nur die letzten paar Nachrichten (**Scan depth**, Standard 2). Erhöh **Scan depth**, ergänze **Sticky** oder stell den Eintrag auf **Constant**. |
| Ein Eintrag löst in den falschen Szenen aus. | Nutz **Whole words**, Secondary keys mit **Selective** oder einen Charakterfilter. |
| Wichtiges Weltwissen fällt weg. | Gib ihm einen niedrigeren **Order**-Wert oder erhöh das **Token budget**. **Active context** in **Chat settings** (Chat-Einstellungen) zeigt, was übersprungen wurde und warum. Siehe [Token-Budgets und Rekursion bei Lorebooks](token-budgets.md). |
| Die KI ignoriert einen Eintrag. | Prüf in **Aktiver Kontext**, ob er aktiviert wurde. Eine Tatsache weit weg von der neuesten Nachricht hat weniger Einfluss als eine, die mit **@ Tiefe** nahe an ihr steht. |

## Verwandte Anleitungen

- [Lorebooks – Überblick](overview.md)
- [Decision-Modelle](../connections/decision-models.md)
- [Token-Budgets und Rekursion bei Lorebooks](token-budgets.md)
- [Semantische Suche für Lorebooks](semantic-search.md)
- [Wissensquellen: die Agenten Knowledge Retrieval und Knowledge Router](../agents/knowledge-sources.md)
