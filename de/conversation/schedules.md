# Charakter-Zeitpläne und autonome Nachrichten

Autonome Nachrichten sind Nachrichten, die ein Charakter dir zuerst schickt, nachdem du eine Weile still warst. Ein Zeitplan ist der Wochenplan eines Charakters, durch den er je nach Uhrzeit wach, beschäftigt oder schlafend wirkt. Beides funktioniert nur in Conversation Mode.

Zeitpläne sind optional. Ohne Zeitpläne melden sich Charaktere trotzdem, je nach ihrer Gesprächigkeit (wie oft ein Charakter ein Gespräch beginnt) und deinem Status.

Wenn du nur einen Zeitplan möchtest, geh zu [Zeitpläne einschalten](#turn-on-schedules).

## Autonome Nachrichten aktivieren

Bevor du anfängst: Öffne einen Conversation-Chat. Neue Chats starten mit dieser Option an (siehe [Conversation Mode: Erste Schritte](getting-started.md)).

1. Öffne die **Chat Settings** im Chat.
2. Suche den Bereich **Autonomous Messaging**.
3. Schalte **Autonomous Messages** an.

Wenn es nicht funktioniert hat: Charaktere bleiben still, solange dein Status **Do Not Disturb** ist (siehe [Dein Anwesenheitsstatus](getting-started.md#your-presence-status)).

### Das Check-in-Limit festlegen

Unter **Chat Settings → Autonomous Messaging** begrenzt **Chat Check-In Cap**, wie viele Check-ins Charaktere in diesem Chat pro Tag senden dürfen.

- **Standard-Obergrenze des Chats (abhängig von der Gesprächigkeit)** übernimmt das Limit aus der Gesprächigkeit jedes Charakters (Tabelle unten).
- **Numeric value** zeigt ein Zahlenfeld. Gib eine beliebige ganze Zahl ab 1 ein. Hohe Zahlen können viele Modellanfragen und Benachrichtigungen bedeuten.

Ein Charakter kann auch ein eigenes **Daily safety limit** haben (in seinem Zeitplan festgelegt). Das Limit für einen Charakter funktioniert so:

- Chat-Limit auf **Numeric value** und **Daily safety limit** gesetzt: Die niedrigere Zahl gilt.
- Nur eines von beiden gesetzt: Diese Zahl gilt, auch wenn sie höher ist als die Zahl der Gesprächigkeit unten.
- Keines von beiden gesetzt: Die Zahl stammt aus der Gesprächigkeit des Charakters.

| Gesprächigkeit des Charakters | Check-ins pro Tag |
| --- | --- |
| 80 oder höher | 8 |
| 60 bis 79 | 6 |
| 40 bis 59 | 5 |
| 20 bis 39 | 3 |
| unter 20 | 2 |

<a id="turn-on-schedules"></a>

## Zeitpläne aktivieren

Bevor du anfängst: Schalte **Autonomous Messages** an.

1. Schalte unter **Chat-Einstellungen → Autonome Nachrichten** **Zeitpläne** an. (Im Einrichtungsassistenten für neue Chats heißt dieselbe Option **Zeitpläne generieren**.) Bereits vorhandene Zeitpläne erscheinen sofort.
2. Wähle im Feld darunter deine Zeitzone.
3. Klicke auf **Generate**, um Zeitpläne für Charaktere ohne Zeitplan zu erstellen. Die Schaltfläche heißt **Regenerate**, sobald Zeitpläne vorliegen.
4. Warte, bis es fertig ist. Dann erscheint die Liste **Edit schedules** mit einer Zeile pro Charakter. Eine Zeile nennt, wie viele Tage gefüllt sind (zum Beispiel **3 days scheduled**), oder **Create schedule**. Die Liste erscheint nur, sobald Zeitpläne vorliegen.
5. Klicke auf die Zeile eines Charakters, um seinen Zeitplan-Editor zu öffnen (nächster Abschnitt).

Ein Zeitplan gehört dem Charakter und wird in jedem Conversation-Chat wiederverwendet. Schaltest du **Zeitpläne** in einem Chat aus, bleibt die Funktion dort aus, und der Zeitplan bleibt gespeichert.

Jede Zeitplan-Anfrage nutzt das Modell der Aufgabe **Schedules** unter **Connections → Jobs**. Hat diese Aufgabe kein Modell, nutzt sie das Modell des Chats oder Main, wenn kein Chat geöffnet ist. Das **If it fails**-Modell der Aufgabe antwortet einmal, wenn das erste Modell einen Fehler zurückgibt. Der **Character Schedule Manager** (Zeitplan-Manager für Charaktere) und der Zeitplan-Editor haben jeweils eine Liste **Generation model**, die die Aufgabe nur für dieses Fenster überschreibt; diese Auswahl wird nicht gespeichert. Erneuerungen und die anderen Stellen, die Zeitpläne generieren, nutzen die Aufgabe.

Die automatische wöchentliche Erneuerung ist aus, solange du nicht **Renew weekly** (wöchentlich erneuern) für diesen Charakter im **Character Schedule Manager** einschaltest. Öffne ihn über die Kalenderschaltfläche unten in **Chats** im Tab **CONVO**, neben dem Statusfeld.

Marinara versucht bei jedem Laden der App einmal pro Chat eine Erneuerung. Schlägt sie fehl, versucht es Marinara erst nach einem Neuladen der Seite wieder. Klicke auf **Generate**, um es erneut zu versuchen.

**Schedule generation preferences** unterhalb der Zeitzone in **Chat Settings → Autonomous Messaging** enthalten Freitext-Vorgaben dafür, wie Zeitpläne geschrieben werden. Sie gelten für jeden Conversation-Chat, wenn das nächste Mal Zeitpläne erstellt werden. Beispiel:

```text
Make everyone go to sleep before midnight. I work 9-5 on weekdays.
```

## Der Zeitplan-Editor

Der Titel des Editors lautet **Edit** plus Charaktername und **Schedule**.

Oben zeigt **Routine profile** eine Zusammenfassung der Woche in einfacher Sprache. Klicke auf **Generate summary**, um sie zu erstellen, oder auf **Refresh summary**, um sie zu aktualisieren. Nach einer Änderung des Zeitplans erscheint **Summary may be stale**. **Generation model** wählt das Modell, das Zeitpläne schreibt. Es steht zunächst auf **Schedules job (→ model)**, dem Modell der Aufgabe **Schedules** unter **Connections → Jobs**; wähle dort ein anderes Modell, um es nur für diesen Editor zu nutzen.

### Tuning

Öffne **Tuning** für die Hauptregler.

- **Gesprächigkeit im Chat**: ein Regler mit **Rare**, **Quiet**, **Balanced**, **Social** und **Very frequent**. Standard ist **Balanced**. Er legt fest, wie oft der Charakter Nachrichten beginnt und in Gruppengesprächen mitredet, sowie sein Standard-Tageslimit.
- **Wait before checking in**: Ruheminuten, bevor sich der Charakter melden darf. Standard ist 120. Du kannst 15 bis 360 nutzen.
- **Check-in moments**: Chips für **Morning**, **Goodnight**, **Meal breaks**, **After busy** und **Long absence**. Alle sind an. Klicke auf einen, um ihn auszuschalten.

Öffne **Advanced timing** in **Tuning** für drei weitere Regler.

- **Daily safety limit**: die meisten Check-ins pro Tag für diesen Charakter. Lass es auf **Default**, oder gib eine ganze Zahl ab 1 ein. Hat auch der Chat ein Zahlenlimit, gilt die niedrigere Zahl. Sonst ersetzt dieses Limit die Zahl der Gesprächigkeit.
- **Delay while you're away**: zusätzliche Minuten, bevor der Charakter antwortet, während sein Status **Away** ist. Lass es leer für zufällige 1 bis 3 Minuten. Du kannst 0 bis 120 nutzen.
- **Delay while you're busy**: dasselbe, während sein Status **Busy** ist. Lass es leer für zufällige 2 bis 5 Minuten. Du kannst 0 bis 120 nutzen.

Auch die Antwort auf eine `@mention` wartet diese Verzögerungen ab, sodass der Charakter mit 0 sofort antwortet. Bleibt ein Feld leer, kommt die Antwort auf eine `@mention` früher: nach 5 bis 15 Sekunden im Status **Abwesend**, nach 30 bis 90 Sekunden im Status **Beschäftigt**.

<a id="shared-time-link-characters-schedules"></a>

### Gemeinsame Zeit: Zeitpläne von Charakteren verknüpfen

Verknüpfe Charaktere, die ihren Alltag teilen, etwa Mitbewohner, die Mitglieder einer Einheit oder ein Paar. **Zeitplan-KI** plant dann die Woche dieses Charakters um die Zeitpläne der anderen herum. Eine Verknüpfung ändert den Zeitplan des anderen Charakters nie.

1. Öffne im Zeitplan-Editor **Shared time** (Gemeinsame Zeit).
2. Klick auf **Link characters** (Charaktere verknüpfen) und wähl einen oder mehrere Charaktere aus. Jeder bekommt eine eigene Zeile. Die Figuren des geöffneten Chats stehen unter **In this chat** (In diesem Chat) zuerst.
3. Wähl für jede Zeile einen **Link type** (Art der Verknüpfung, siehe Tabelle).
4. Optional: Beschreib unter **What they share** (Was sie gemeinsam machen), was sie verbindet, etwa `roommates; breakfast together at 7`.
5. Klick auf **Save schedule** (Zeitplan speichern). Der Zeitplan speichert auch die Verknüpfungen.

| Art der Verknüpfung | Ergebnis |
| --- | --- |
| **Together** (Gemeinsam) | Beide Charaktere stimmen ihre Zeitpläne aufeinander ab. |
| **Follows** (Richtet sich nach) | Dieser Charakter richtet sich nach dem Zeitplan des anderen. |
| **Leads** (Gibt den Zeitplan vor) | Der andere Charakter richtet sich nach dem Zeitplan dieses Charakters. |

Jedes Charakterpaar hat eine Verknüpfung. Die Editoren beider Charaktere zeigen sie aus der jeweiligen Sicht: **Follows** auf der einen Seite ist **Leads** auf der anderen. Du kannst sie in beiden Editoren ändern oder entfernen. Bilden **Follows**-Verknüpfungen mit drei oder mehr Charakteren einen Kreis (A folgt B, B folgt C und C folgt A), stimmt jedes direkt verknüpfte Paar seine Pläne aufeinander ab, wie bei **Together**.

Wenn du mit **Generate** in **Chat Settings** oder im **Character Schedule Manager** Zeitpläne für mehrere Charaktere gleichzeitig generierst, plant der Agent verknüpfte Charaktere als Gruppe:

1. **Zeitplan-KI** legt zuerst fest, was jede verknüpfte Gruppe gemeinsam unternimmt, etwa ein Mannschaftstraining oder ein Abendessen, mit derselben Uhrzeit für alle Beteiligten. Im **Zeitplan-Manager für Charaktere** steht währenddessen **Planning shared time** in den betreffenden Zeilen.
2. Anschließend entwirft der Agent die Woche jedes Charakters um diese Termine herum. Charaktere, nach denen sich andere richten, kommen zuerst. Die anderen richten sich dann nach ihren neuen Zeitplänen.

Die gemeinsamen Gruppenpläne eines Zeitplans stehen in seinem Editor unter **Shared time** nach **Planned with the group** (Mit der Gruppe geplant). Du kannst sie dort nur lesen. Generiere die Gruppe erneut, wenn du sie ändern willst.

Die Karte **Weekly schedule** im **Character Editor** (Abschnitt **Conversation**) nennt die verknüpften Charaktere unter der Übersicht nach **Shared time with** (Gemeinsame Zeit mit). Die Zeilen unter **Edit schedules** in **Chat Settings** und im **Character Schedule Manager** nennen sie ebenfalls.

<a id="out-of-date-schedules"></a>

#### Veraltete Zeitpläne

Ein Zeitplan merkt sich, an welchen verknüpften Zeitplänen er sich orientiert hat. Ändert sich einer davon später, erhält er die Markierung **Out of date** (Veraltet) mit dem Namen des Charakters, dessen Zeitplan sich geändert hat:

- als Kennzeichen in seiner Zeile im **Character Schedule Manager**. Mit **Select out of date** (Veraltete auswählen) kannst du veraltete Zeitpläne gemeinsam neu generieren,
- als Hinweis in der Zeile dieses Charakters unter **Shared time** im Editor,
- als Hinweis auf der Karte **Weekly schedule** im **Character Editor**.

Fügst du eine Verknüpfung erst hinzu, nachdem der Zeitplan entworfen wurde, oder verknüpfst du einen Charakter ohne Zeitplan, wird nichts als veraltet markiert.

<a id="redraft-linked-schedules"></a>

#### Verknüpfte Zeitpläne neu entwerfen

Wenn du einen geänderten Zeitplan speicherst, nach dem sich andere Charaktere richten, bietet der Editor vor dem Schließen **Redraft N linked schedules** (N verknüpfte Zeitpläne neu entwerfen) an. Er entwirft die Wochen dieser Charaktere um den gespeicherten Zeitplan herum und speichert sie wie **Generate** direkt, mit einer Fortschrittsanzeige pro Charakter. Klick auf **Done**, um das zu überspringen. Ist der Zeitplan eines verknüpften Charakters durch diese Änderung veraltet, kannst du ihn auch einzeln mit **Redraft** (Neu entwerfen) in seiner Zeile unter **Shared time** neu entwerfen.

> **Hinweis:** Jede Verknüpfung vom Typ **Together** oder **Follows** fügt den Zeitplan des anderen Charakters zur Anfrage an Schedule AI hinzu. Mehr Verknüpfungen verbrauchen daher mehr Tokens. **Leads** fügt zur Anfrage für diesen Charakter nichts hinzu, außer die Verknüpfungen bilden einen Kreis. Ein Kreis zählt als **Together**. Hat ein verknüpfter Charakter noch keinen Zeitplan, erhält der Agent **What they share** und die Kurzbeschreibung seiner Karte oder den Anfang der Beschreibung. Wenn du Zeitpläne für mehrere verknüpfte Charaktere zugleich generierst, kommt pro Gruppe eine Anfrage an Schedule AI für die gemeinsamen Pläne hinzu.

### Schedule AI: die Woche neu entwerfen

Öffne **Schedule AI**, damit das Modell den Zeitplan neu schreibt. Wähle eine **Week action**:

| Aktion | Ergebnis |
| --- | --- |
| **Rewrite** | Ein frischer Entwurf für die ganze Woche. |
| **Adjust** | Behält das meiste des Zeitplans bei und wendet deine Vorgaben an. |
| **Vary** | Eine deutlich andere Woche, die trotzdem glaubwürdig ist. |
| **Repair** | Behebt Lücken und offensichtliche Probleme mit kleinen Änderungen. |

1. Wähle eine **Week action**.
2. Wähle unter **Weekly generation** **Entire week in one request** oder **One request per day**. Eine Anfrage pro Tag macht kleinere Anfragen und kann mehr Tokens verbrauchen (die kleinen Textstücke, die Modelle zählen).
3. Tippe optionale Hinweise in **Week guidance**, zum Beispiel `make weekdays more nocturnal, keep weekends social`.
4. Klicke auf die Schaltfläche mit dem Namen deiner Aktion, etwa **Rewrite week**.
5. Klicke auf **Save schedule**, um das Ergebnis zu behalten. Bis dahin ist es nur ein Entwurf (**Unsaved draft**).

Wenn es nicht funktioniert hat: Dein Entwurf bleibt erhalten. Schlägt der Aufruf auch nach dem **Falls es fehlschlägt**-Modell noch fehl, klick erneut auf die Schaltfläche. Eine Antwort, die das Modell im falschen Format geschrieben hat, geht nicht an das **Falls es fehlschlägt**-Modell. Klick auf **Stopp** oder schließe den Editor, um eine laufende Anfrage abzubrechen. Zeigt der Editor **Generiertes Zeitplan-JSON bearbeiten**, hat das Modell Text zurückgegeben, den Marinara nicht lesen konnte. Korrigiere den Text dort und klick auf **Auf Entwurf anwenden**.

### Tagesblöcke

Jeder Tag von Montag bis Sonntag hat eine eigene Zeile. Ein leerer Tag zeigt **No blocks scheduled for this day**. Jeder Block hat einen Status, eine Zeitspanne wie `09:00-11:30` und eine kurze Tätigkeit wie `at work`.

1. Klicke unter einem Tag auf **Add block**.
2. Wähle einen Status: **Online**, **Away**, **Busy** oder **Offline**.
3. Tippe die Zeitspanne und die Tätigkeit ein.
4. Klicke auf **Save schedule**. **Cancel** schließt den Editor ohne Speichern.

Nutze das Papierkorbsymbol, um einen Block zu entfernen. Um einen Tag neu zu entwerfen, tippe einen Hinweis in **Guide Monday** (oder den Tag deiner Wahl) und klicke auf **Regenerate Monday**.

Während eines **Offline**-Blocks schreibt der Charakter nie zuerst und lässt deine Nachrichten unbeantwortet. Während eines **Beschäftigt**-Blocks wartet er dreimal so lange wie sonst.

### Einen Zeitplan zwischen Charakteren verschieben

Klicke auf **Export schedule**, um den Entwurf als JSON-Datei herunterzuladen (Blöcke der Woche, Zusammenfassung, Gesprächigkeit, Check-in-Momente und Timing). Klicke im Editor eines anderen Charakters auf **Import schedule**, um sie zu laden. Marinara prüft die Datei und verschiebt den Zeitplan auf die aktuelle Woche. Nichts wird gespeichert, bis du auf **Save schedule** klickst.

## Eine Antwort bekommen, wenn ein Charakter offline ist

Ist ein Charakter **Offline**, bleibt deine Nachricht unbeantwortet. Eine Karte darunter sagt, wer offline ist, was er gerade tut und wann er laut Zeitplan wieder da ist, zum Beispiel „Mira is offline“ und darunter „sleeping · back around 7:00 AM“. Sie bleibt, bis eine Antwort kommt, auch nach dem Neuladen des Chats.

Klicke auf **Get reply now** (jetzt Antwort erhalten), damit der Charakter trotzdem antwortet. Er antwortet, als hätte er auf sein Handy geschaut.

Sind autonome Nachrichten an, ergänzt die Karte „they'll reply when they're back“: Der Charakter antwortet dann von allein, sobald er laut Zeitplan wieder da ist. Sind autonome Nachrichten aus, antwortet niemand, bis du auf **Get reply now** klickst oder eine weitere Nachricht schickst, sobald der Charakter zurück ist.

Ist ein Charakter **Busy** oder **Away**, sagt dieselbe Karte, dass er antwortet, wenn er zurück ist, und **Get reply now** beendet das Warten. Wählst du einen Charakter in der Auswahl **Trigger Response** (Antwort auslösen), funktioniert es genauso: Er antwortet sofort, auch wenn er **Offline** ist.

Ein Charakter, der mitten in einer laufenden Szene steckt, kann nicht antworten, auch nicht mit **Get reply now**.

## Einen Status mit /status setzen

`/status` setzt oder löscht einen vorübergehenden Status für einen Charakter, ohne seinen gespeicherten Zeitplan zu ändern. Es funktioniert nur in Conversation Mode. Der Status gehört dem Charakter, gilt also in jedem Chat, in dem dieser Charakter ist.

Tippe eines davon in das Nachrichtenfeld:

```text
/status dnd Mira
/status clear Mira
```

Das erste setzt Mira auf beschäftigt. Das zweite gibt sie an ihren Zeitplan zurück. Bei nur einem Charakter im Chat kannst du den Namen weglassen. `/status` allein listet die Charaktere und die Verwendung.

Die volle Form steht unten. `idle` bedeutet **Away** und `dnd` bedeutet **Busy**. Eckige Klammern bedeuten, dass der Name optional ist.

```text
/status online|idle|dnd|offline|clear [character name]
```

Ein Status, den du setzt, bleibt, bis du ihn löschst, und ein Charakter kann ihn nicht ersetzen.

<a id="characters-can-change-their-own-status"></a>

## Charaktere ihren eigenen Status ändern lassen

Ist **Schedule Updates** unter **Chat Settings → Agents → Commands** an, kann ein Charakter selbst einen vorübergehenden Status und eine Tätigkeit setzen. Bittest du ihn zum Beispiel, sich eine Stunde lang zu konzentrieren, kann er auf **Busy** mit der Tätigkeit „Studying“ wechseln.

- Die Änderung gilt so lange, wie der Charakter sagt, oder eine Stunde, wenn er nichts sagt. Das Maximum sind sieben Tage.
- Ist die Zeit um, kehrt der Charakter zu seinem Zeitplan zurück, oder zu **Online**, wenn er keinen hat.
- Er ändert nie den gespeicherten Zeitplan.

## Wie Check-ins getaktet werden

| Regel | Detail |
| --- | --- |
| Erster Check-in | Der Charakter wartet, bis du so lange still warst, wie unter **Wait before checking in** steht (standardmäßig 120 Minuten). |
| Reaktion | Wenn du reagierst, ohne eine neue Nachricht zu senden, ist die Wartezeit bis zur nächsten Kontaktaufnahme kürzer. |
| Status **Offline** | Kein Check-in. |
| Status **Busy** | Die Wartezeit ist dreimal so lang. |
| Folge-Check-ins | Bis zu zwei weitere, solange du still bleibst, insgesamt drei. Der erste Folge-Check-in kommt nach der doppelten Wartezeit, der zweite nach der vierfachen. |
| Deine Antwort | Die Zählung beginnt von vorn. |
| Mehrere Charaktere bereit | Der mit der höchsten Gesprächigkeit und dem besten Timing kommt zuerst. Ein Charakter mit Status **Online** hat Vorrang. |

In einem Gruppenchat, in dem jeder Charakter in einer eigenen Antwort antwortet (siehe [Gruppenchats](../chats/group-chats.md)), teilen sich die Charaktere ein Tageslimit und die Zeitplanung für Kontaktaufnahmen. Nachdem sich irgendein Charakter gemeldet hat, wartet der nächste Check-in von jedem wie ein Folge-Check-in. Jeder Charakter, dessen eigene Wartezeit abgelaufen ist, darf sich melden, und der mit den wenigsten Check-ins an diesem Tag kommt zuerst. Nach einer langen Abwesenheit meldet sich nur ein Charakter.

<a id="let-group-characters-talk-to-each-other"></a>

## Charaktere in der Gruppe miteinander reden lassen

Schalte **Austausch zwischen Charakteren** unter **Chat-Einstellungen → Autonome Nachrichten** ein, damit die Charaktere miteinander reden und nicht nur mit dir. Die Einstellung ist standardmäßig aus und erscheint nur in Gruppenchats. Sie funktioniert mit und ohne Charakterzeitpläne.

- **Nach deiner Nachricht.** In einem Chat mit **Einzeln** antwortet nach einer kurzen Pause ein anderer Charakter auf den letzten, sobald die Charaktere dir geantwortet haben. Je gesprächiger ein Charakter ist, desto wahrscheinlicher antwortet er. Bis zu zwei weitere Antworten können folgen, jeweils abhängig von der Gesprächigkeit des antwortenden Charakters. Eine neue Nachricht von dir oder ein Klick auf **Stopp** beendet den Austausch. Das funktioniert mit ein- oder ausgeschalteter Option **Autonome Nachrichten**, läuft nur im geöffneten Chat und zählt nicht zum täglichen Nachrichtenlimit. In einem Chat mit **Gruppiert** reden die Charaktere bereits innerhalb einer gemeinsamen Antwort miteinander.
- **Von selbst.** Nur wenn auch **Autonome Nachrichten** an ist. Sobald es im Chat so lange ruhig war, wie die Wartezeit eines Charakters für eine Kontaktaufnahme vorgibt, kann dieser ein Gespräch mit den anderen beginnen. Gesprächigere Charaktere tun das häufiger. Ein Charakter, der offline, beschäftigt, in der Gruppe pausiert oder in einer Szene ist, nimmt nicht teil. Die Charaktere beginnen erst, nachdem du einmal in den Chat geschrieben hast.
- **So läuft das Gespräch.** In einem Chat mit **Gruppiert** reden der eröffnende Charakter und die anderen in einer Antwort. In einem Chat mit **Einzeln** antworten die anderen nacheinander, mit bis zu drei Antworten pro Austausch. Auch auf eine Kontaktaufnahme können die anderen auf dieselbe Weise antworten.
- **Wann es pausiert.** Nach zwei Austauschen, die du noch nicht gesehen hast, warten die Charaktere, bis du den Chat öffnest. Nach sechs Austauschen seit deiner letzten Nachricht warten sie, bis du etwas schreibst, ob du sie gelesen hast oder nicht. Jeder Austausch ohne Antwort von dir verlängert auch die Wartezeit bis zum nächsten etwas.
- **Grenzen.** Von selbst begonnene Austausche und Antworten auf eine Kontaktaufnahme teilen sich das tägliche Nachrichtenlimit der autonomen Nachrichten. In einer Gruppe mit **Einzeln** verbrauchen Austausche und Antworten auf `@mention` nie die letzte Kontaktaufnahme der Gruppe für diesen Tag.
- **Wo es läuft.** Von selbst begonnene Austausche laufen, solange Marinara geöffnet ist, in diesem Chat oder im Hintergrund, und auf dem Server, wenn kein Browser Marinara geöffnet hat.
- **Mit einem verknüpften Roleplay.** Wenn der Chat der Zeit seines Roleplays folgt, beginnen die Charaktere keinen Austausch, während du dieses Roleplay spielst.

## Verwandte Anleitungen

- [Conversation Mode: Erste Schritte](getting-started.md)
- [Conversation-Mode-Profile (Display Name, About Me, Behavior)](profiles.md)
- [Chat Settings im Überblick](../chats/chat-settings.md)
- [Gruppenchats und Gruppen-Conversations](../chats/group-chats.md)
