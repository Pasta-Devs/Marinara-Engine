# Gruppenchats und Gruppen-Conversations

Ein Gruppenchat ist jeder Conversation- oder Roleplay-Chat mit zwei oder mehr Charakteren. Game Mode hat stattdessen ein eigenes Party-System.

Eine eigene Schaltfläche „Gruppenchat“ gibt es nicht. Ein Chat wird zum Gruppenchat, sobald du einen zweiten Charakter hinzufügst. Ein Gruppenchat ist weder ein **Folder** (Ordner, eine gespeicherte Charakterliste, die du wiederverwenden kannst) noch eine **Chat Branch** (Chat-Verzweigung, eine alternative Fassung eines Chats).

## Einen Gruppenchat anlegen

1. Öffne im Panel **Chats** den Tab für den gewünschten Modus und klick auf **Hinzufügen** (die Schaltfläche **+**).
2. Ein Einrichtungsassistent öffnet sich. Klick im Schritt **Persona & Charaktere** auf das Charakterfeld. Ein Auswahlfenster mit Suche und deinen Ordnern öffnet sich.
3. Klick auf zwei oder mehr Charaktere, um sie hinzuzufügen.
4. Schließ den Assistenten ab, um den Chat zu öffnen.

In Conversation steht über dem Feld **Wem möchtest du schreiben?** und, sobald du einen zweiten Charakter auswählst, **Gruppenchat · N Mitglieder**. Benennst du den Chat nicht um, benennt Marinara ihn nach den Charakteren, zum Beispiel „Alice, Bob, Carol“.

Eine feste Obergrenze für Charaktere gibt es nicht. Mehr Charaktere bedeuten einen längeren Prompt und höhere Kosten pro Antwort. Nimm deshalb nur die Charaktere auf, die die Szene braucht.

Um einen ganzen Ordner auf einmal hinzuzufügen, klick in der Ordnerzeile der Auswahl auf **Alle hinzufügen**. Charaktere, die schon im Chat sind, werden übersprungen. Siehe [Die Charakter-Bibliothek organisieren](../characters/library-organization.md). Die Zeile **Random** (Zufall, beschriftet mit **Dice pick**) fügt einen zufälligen Charakter hinzu, der noch nicht im Chat ist.

## Mitglieder verwalten

Öffne **Chat Settings** (Chat-Einstellungen) und such den Abschnitt **Characters**. Im Game Mode gibt es ihn nicht. Jede Mitgliederzeile hat einen Avatar, einen Namen, einen Ziehpunkt, ein Augensymbol und ein Papierkorbsymbol.

| Vorhaben | So geht's |
| --- | --- |
| Einen Charakter hinzufügen | Klick auf **Add Character** (Charakter hinzufügen) und such ihn. |
| Einen Ordner hinzufügen | Klick auf **Add Character** und dann in der Ordnerzeile auf **Add all** (alle hinzufügen). |
| Mehrere auf einmal ändern | Klick auf **Add Character**. Die Mitglieder des Chats sind schon angehakt. Klick auf einen Namen, um ihn hinzuzufügen oder zu entfernen. |
| Die vollständige Karte eines Mitglieds öffnen | Klick auf den Namen des Mitglieds (**Open character card**). **Chat Settings** schließt sich, und die Karte öffnet sich. |
| Einen Charakter entfernen | Klick auf das Papierkorbsymbol (**Remove from chat**). |
| Umsortieren | Zieh den Ziehpunkt (**Drag to reorder**). Bei der Reihenfolge **Sequential** antworten die Charaktere in dieser Reihenfolge. |
| Vorübergehend ausschalten | Klick auf das Auge (**Disable in chat**). Ein erneuter Klick schaltet ihn wieder ein (**Enable in chat**). |

Ein deaktivierter Charakter bleibt in der Liste, wird aber bei jeder Antwort ausgelassen. Seine Karte wird nicht an das Modell gesendet, und er kann nicht als Sprecher gewählt werden. Deaktivierst du alle Charaktere, behandelt Marinara alle als aktiv, damit eine Antwort nie leer bleibt. Diese Einstellung wird pro Chat gespeichert und wirkt sich nicht auf andere Chats aus. In einer Roleplay-Gruppe im Modus Merged kann [Automate active characters](#automate-active-characters-merged-only) (aktive Charaktere automatisieren) das für dich übernehmen.

<a id="choose-who-speaks"></a>

## Festlegen, wer spricht

Öffne **Chat Settings → Group Chat**. Der Abschnitt erscheint nur, wenn der Chat zwei oder mehr Charaktere hat. Beide Modi nutzen denselben Schalter **Mode** (Modus).

- Eine Antwort spricht für alle Charaktere. In Roleplay heißt das **Merged (Narrator)**, in Conversation **Grouped**. Das ist der Standard. In Roleplay ist der Erzähler eine Erzählstimme, die die Szene beschreibt, und er ist Teil derselben Antwort.
- **Individual** gibt jedem Charakter eine eigene Antwort.

Ein Wechsel des Modus ändert nie den Text gespeicherter Antworten. In Roleplay bleibt eine Antwort aus **Merged (Narrator)** auch nach dem Wechsel zu **Individual** eine Antwort des Erzählers: im Chat, in Exporten und in dem, was das Modell liest. Bei Merged-Antworten aus der Zeit vor Version 2.5.2 ist nicht gespeichert, dass der Erzähler gesprochen hat. Deshalb zeigt **Individual** sie unter dem Namen des ersten Charakters. Solange der Chat auf **Merged (Narrator)** steht, zeigt er jede Antwort als Antwort des Erzählers, auch die, die Charaktere unter **Individual** geschrieben haben. Um eine einzelne Antwort zu korrigieren, nutze [Change speaker](messages.md#change-who-said-a-message) (Sprecher ändern).

In Conversation zeigt der Wechsel zu **Individual** eine Warnung: **Individual replies can use many tokens**. Jeder antwortende Charakter nutzt eine eigene Modellanfrage, und große Gruppen mit Autonomous Messaging verbrauchen schnell Tokens.

### Color Dialogues (Roleplay, nur bei Merged)

**Color Dialogues** (Dialoge einfärben) ist standardmäßig aus. Ist die Option an, erscheinen die Zeilen jedes Charakters in dessen eigenen Farben aus dem Abschnitt **Farben** im Charakter-Editor. In einer Conversation-Gruppe werden die Zeilen automatisch nach Sprecher eingefärbt, und es gibt keinen Schalter.

<a id="response-order-individual-only"></a>

### Response Order (nur bei Individual)

Steht **Mode** auf **Individual**, erscheint **Response Order** (Antwortreihenfolge). **Sequential** ist der Standard.

| Reihenfolge | Was passiert |
| --- | --- |
| **Sequential** | Die Charaktere antworten nacheinander, in der Reihenfolge der Liste **Characters**. In Conversation werden Charaktere übersprungen, die offline sind. |
| **Smart** | Ein kurzer, verborgener Modellaufruf wählt, wer als Nächstes antwortet, meist ein einzelner Charakter. Eine Erwähnung wie `@Alice` in deiner Nachricht hat Vorrang. In Conversation berücksichtigt er das Gespräch, den Zeitplanstatus und die Gesprächigkeit. |
| **Manual** | Niemand antwortet von selbst. In Roleplay nutzt du die Auswahl **Trigger Response** (Antwort auslösen). In Conversation erwähnst du einen oder mehrere Charaktere per `@mention` oder nutzt die Auswahl. |

Bei der Reihenfolge **Intelligent** kann das Modell mehrere Charaktere in eine Warteschlange stellen. Nur der erste antwortet sofort. Nutze die Auswahl **Antwort auslösen** oder schick eine leere Nachricht, um den nächsten Charakter aus der Warteschlange antworten zu lassen.

Hast du ein [Decision-Modell](../connections/decision-models.md) gewählt, kannst du darunter **Also use it to pick who speaks when Response Order is Smart** (auch die Sprecherwahl bei Smart-Reihenfolge übernehmen) einschalten. Die Smart-Reihenfolge fragt dann für jeden Kandidaten eine Ja-oder-Nein-Bewertung ab.

- Die Fragen teilen sich die letzten fünf Nachrichten und eine Liste mit Name, Status, Aktivität, Gesprächigkeit und einem kurzen Auszug aus der Persönlichkeit jedes Kandidaten. Ein gehosteter Dienst erhält diese Liste ebenfalls. Siehe [Was das Modell sieht](../connections/decision-models.md#what-the-model-sees).
- Geschwindigkeit und Kosten hängen vom Modell und der Zahl der Kandidaten ab.
- In Roleplay wählt Marinara den wahrscheinlichsten Sprecher. In Conversation antworten alle mit einem Anlass, die wahrscheinlichsten zuerst. Wer gerade gesprochen hat, wartet, wenn jemand anderes einen Grund zum Antworten hat.
- Liefert das Decision-Modell keine Antwort, macht die Smart-Reihenfolge ihren gewöhnlichen Modellaufruf.

In Roleplay im Modus **Individual** mit der Reihenfolge **Smart** oder **Manual** ist die erste Option der Auswahl **Smart**, markiert mit einem Personengruppen-Symbol. Damit wählt das Modell den nächsten Sprecher für diese eine Antwort. Deine gespeicherte Reihenfolge bleibt unverändert.

### Eine Antwort von Hand auslösen

Mit der Auswahl **Antwort auslösen** wählst du einen Sprecher. Am Computer und am Telefon ist das eine Schaltfläche neben **Senden** mit der Beschriftung **Antwort eines Charakters auslösen**. Um einen Sprecher in deiner Nachricht zu nennen, tipp `@` und den Namen des Charakters. Eine Vorschlagsliste erscheint.

<a id="more-individual-settings"></a>

### Weitere Einstellungen für Individual

- **Add Turn To Prompt** ist standardmäßig an. Der Schalter ergänzt eine kurze Anweisung, die nennt, welcher Charakter antworten soll.
- **Name Prefix History** (nur Roleplay) ist standardmäßig aus. Der Schalter ändert, wie vergangene Nachrichten mit Sprechernamen versehen werden. Lass ihn aus, solange kein Charakter immer wieder durcheinanderbringt, wer was gesagt hat.
- **Public Faces der anderen** ist nur in Roleplay verfügbar und standardmäßig aus. Jeder Charakter bekommt nur seine eigene Charakterkarte und kennt die anderen daher nur durch das Geschehen im Chat. Schaltest du die Einstellung ein, bekommt jeder Charakter in seinem Zug den **Public Face**-Text der anderen aktiven Charaktere. Das sind Dinge, die jeder in der Szene über sie wissen könnte, ohne ihre Geheimnisse. Charaktere mit leerem Public Face und inaktive Charaktere bleiben außen vor. Marinara fügt diese Texte direkt nach der ersten Systemnachricht ein. Hat dein Preset einen Marker **Public Faces der anderen**, werden sie an dessen Stelle eingefügt. Siehe [Persönlichkeit und Geschichte](../characters/creating-and-editing-characters.md#personality--story), um das Feld auszufüllen. Zum Marker siehe [Preset-Editor und Prompt-Manager](../prompts/presets.md).

In Roleplay im Modus Individual sendet Marinara in jedem Zug nur die eigene Charakterkarte des Charakters, der gerade dran ist, mit seinem Example Dialogue, Depth Prompt und seinen Post-History Instructions. Die Lorebook-Einträge, die für diesen Charakter gelten, die Author's Notes und die Preset-Abschnitte bleiben vollständig, auch wenn sie einen anderen Charakter beschreiben. Nutze sie also für alles, was jeder Charakter wissen soll. Willst du den Charakteren die Karte eines anderen Mitglieds geben, setz das Karten-ID-Makro dieses Mitglieds in einen Preset-Abschnitt. Dafür braucht der Chat ein Prompt-Preset. Siehe [Auf eine andere Karte per ID verweisen](../prompts/macros.md#reference-another-card-by-its-id).

In Conversation im Modus Individual lässt jeder Zug außerdem Text weg, der als Text eines anderen Charakters markiert ist, etwa einen Lorebook-Eintrag in `<Bob>`-Tags, und auch Kopien des Kartentexts eines anderen Charakters.

### Chat scenario override (Roleplay)

**Chat scenario override** (Szenario für diesen Chat) gibt der ganzen Gruppe ein gemeinsames Szenario. Text im Feld ersetzt im Prompt das eigene Szenario jedes Charakters. Ein leeres Feld lässt jedes Szenario, wie es ist. Einen Schalter gibt es nicht. Um in einem größeren Fenster zu bearbeiten, klick auf das Symbol zum Aufklappen (**Editor vergrößern**, mit dem Titel **Chat scenario override**). Dieser Text gilt nur für diesen Chat und wird nicht in Einstellungsprofilen gespeichert.

Ein Roleplay-Chat mit einem Charakter hat dasselbe Feld unter **Chat Settings → Chat scenario override**. Nutz es, wenn du denselben Charakter in einer anderen Situation willst, ohne die Karte zu ändern.

### Character Exchanges (Conversation)

In einem Conversation-Gruppenchat lässt **Austausch zwischen Charakteren** (**Chat-Einstellungen → Autonome Nachrichten**) die Charaktere miteinander reden, nicht nur mit dir. Die Option ist standardmäßig aus. Siehe [Gruppencharaktere miteinander reden lassen](../conversation/schedules.md#let-group-characters-talk-to-each-other).

## Einstellungen und Standardwerte

| Einstellung | Wo | Standard |
| --- | --- | --- |
| **Mode** | Abschnitt Group Chat | **Merged (Narrator)** in Roleplay, **Grouped** in Conversation |
| **Color Dialogues** | Roleplay, Merged | Aus |
| **Automate active characters** | Roleplay, Merged | Aus |
| **Response Order** | Individual | Sequential |
| **Add Turn To Prompt** | Individual | An |
| **Name Prefix History** | Roleplay, Individual | Aus |
| **Others' Public Faces** | Roleplay, Individual | Aus |
| **Chat scenario override** | Roleplay | Leer |
| **Character Exchanges** | Conversation, Autonomous Messaging | Aus |

Einstellungsprofile speichern diese Werte, außer **Chat scenario override** und den Anheftungen der Automatik. Siehe [Einstellungsprofile](settings-profiles.md).

## Referenz

<a id="automate-active-characters-roleplay-merged-only"></a>

<a id="automate-active-characters-merged-only"></a>

### Automate active characters (nur bei Merged)

Im Modus Merged steckt die Karte jedes aktiven Charakters bei jeder Antwort im Prompt. In Roleplay kann **Automate active characters** Karten für dich ein- und ausschalten, damit eine große Besetzung den Kontext nicht füllt. Die Einstellung hat drei Optionen und ist standardmäßig **Off**.

| Option | Was sie macht |
| --- | --- |
| **Off** | Du wählst mit den Augen-Schaltern, wer aktiv ist. |
| **Decision model** (Entscheidungsmodell) | Vor jeder Antwort beantwortet dein [Decision-Modell](../connections/decision-models.md) pro Charakter eine Ja-oder-Nein-Frage: Ist dieser Charakter in der Szene, die die Antwort fortsetzt, oder betritt er sie? Ein Charakter, der nur erwähnt wird oder an den nur jemand zurückdenkt, bleibt aus. |
| **Character Tracker** | Die anwesenden Charaktere aus der letzten Antwort laut [Character Tracker](../agents/built-in-agents.md#character-tracker) bestimmen, wer aktiv ist. Das braucht keinen zusätzlichen Modellaufruf, läuft aber eine Runde hinterher: Ein Charakter, der jetzt die Szene betritt, wird erst für die nächste Antwort eingeschaltet. |

Ein Hinweis unter der Einstellung sagt dir, wenn etwas fehlt: kein Decision-Modell gewählt, der Character Tracker in diesem Chat aus oder ein Tracker, der manuell läuft und die Liste erst ändert, nachdem du ihn ausgeführt hast.

- **Anheftungen.** Solange die Automatik an ist, zeigt jede Charakterzeile links neben dem Auge eine Stecknadel. Klick darauf, um den aktuellen Zustand des Charakters, an oder aus, festzuhalten, damit die Automatik ihn nicht ändert. Schaltest du ein Auge von Hand um, wird dieser Charakter ebenfalls angeheftet. Klick erneut auf eine Stecknadel, um die Anheftung zu lösen. Schaltest du die Automatik auf **Aus**, werden alle Anheftungen gelöscht.
- **Der Erzähler bleibt aktiv.** Der ernannte Narrator (Erzähler) wird nie ausgeschaltet.
- **Ohne Antwort bleibt die Liste.** Liefert das Modell im Modus **Decision model** keine Antwort, wird die letzte Szene des Character Trackers verwendet, sofern es eine gibt. Das gilt auch für ein Modell, das zuerst nachdenkt, außer **Also gate agents that run before the reply** (auch Agenten vor der Antwort prüfen) ist eingeschaltet, und für eine Besetzung, die zu groß für die Eingabe des Decision-Modells ist. Kommt von keinem der beiden eine Antwort, bleibt die Liste, wie sie ist.
- **Mindestens ein Charakter bleibt aktiv.** Ein Ergebnis, das alle ausschalten würde, wird nicht übernommen.
- **Ein Character-Activity-Agent hat Vorrang.** Hat ein Chat einen eigenen Agenten mit dem Ergebnistyp **Character Activity**, bestimmt dieser Agent, wer aktiv ist.

Der Character Tracker schreibt für jeden Charakter einen eigenen Namen. Marinara ordnet ihn einer Karte zu, zuerst über die ID der Karte, dann über den Namen und dann über die **Other names** (Weitere Namen) im Abschnitt **Basics** der Karte. Eine Tracker-Liste, die keinen der Charaktere des Chats nennt, lässt die aktuelle Liste unverändert. Die Automatik läuft vor jeder Antwort, jedem Swipe und jedem Neugenerieren und überspringt **Fortsetzen** und Impersonation. Die Einstellung wird in Einstellungsprofilen gespeichert. Anheftungen gelten nur für den aktuellen Chat.

## Weiterführende Anleitungen

- [Conversation Mode: Erste Schritte](../conversation/getting-started.md): autonome Nachrichten und Zeitpläne.
- [Die Charakter-Bibliothek organisieren](../characters/library-organization.md): die Ordner anlegen, aus denen du Charaktere hinzufügst.
- [Chat-Einstellungen im Überblick](chat-settings.md): die Abschnitte **Charaktere** und **Gruppenchat**.
- [Decision-Modelle](../connections/decision-models.md): das Modell hinter **Aktive Charaktere automatisieren**.
