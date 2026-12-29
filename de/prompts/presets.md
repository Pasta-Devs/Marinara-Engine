# Preset-Editor und Prompt-Manager

Ein Preset ist eine gespeicherte Blaupause für den Prompt – den Text, den Marinara für jede Antwort an das Modell schickt. Es legt fest, was hineinkommt und in welcher Reihenfolge: deine Anweisungen, die Charakterkarte, deine Persona, der Chatverlauf, Lorebook-Einträge und mehr. Im **Preset editor** (Preset-Editor) baust du eines, danach weist du es einem Chat zu.

Presets bauen den Prompt in **Roleplay**-Chats. **Conversation**- und **Game**-Chats nutzen stattdessen ein einzelnes Prompt-Feld (siehe [Conversation- und Game-Chats](#conversation-and-game-chats)). Presets brauchen keinen API-Key, zum Senden des Prompts brauchst du aber trotzdem ein funktionierendes Konto. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

## Ein Preset einem Chat zuweisen

Ein Preset bewirkt nichts, bis ein Chat es nutzt. In einem **Roleplay**-Chat kannst du an zwei Stellen ein Preset zuweisen. Wie du ein eigenes erstellst, steht unter [Ein Preset anlegen](#create-a-preset).

Über das Panel **Presets**:

1. Öffne den Chat.
2. Such im Panel **Presets** eine Preset-Zeile. Am Computer zeigst du auf die Zeile, damit ihre Schaltflächen erscheinen.
3. Klick auf die Chat-Schaltfläche mit dem Plus (**Add … to the active chat**, zum aktiven Chat hinzufügen). Ein Häkchen zeigt, dass das Preset in Gebrauch ist. Ein Klick auf das Häkchen hebt die Zuweisung auf.

Über **Chat settings** (Chat-Einstellungen):

1. Öffne den Chat und dann **Chat settings**.
2. Such **Prompt preset** und wähl im Dropdown-Menü ein Preset.

Hat das Preset Variablen, öffnet sich das Fenster **Configure preset variables** (Preset-Variablen konfigurieren). Siehe [Preset-Variablen](preset-variables.md). Wechselst du das Preset, gehen frühere Variablen-Auswahlen verloren.

<a id="create-a-preset"></a>

## Ein Preset anlegen

1. Öffne das Panel **Voreinstellungen** über die obere Leiste.
2. Klick auf **Add** (Hinzufügen, das Plus-Symbol). Das Fenster **Preset erstellen** öffnet sich.
3. Gib einen **Name** ein. Das Feld ist Pflicht. Ergänze bei Bedarf eine **Description** (Beschreibung).
4. Klick auf **Create**. Das Preset öffnet sich im **Preset editor**.
5. Bau den Prompt auf dem Tab **Sections** (Abschnitte) zusammen.
6. Hast du in den anderen Tabs etwas geändert, klick oben rechts auf **Save** (Speichern).

Der Tab **Sections** speichert von selbst: Abschnitte, Gruppen und Variablen werden gespeichert, während du sie bearbeitest. In den anderen Tabs klickst du nach einer Änderung auf **Save**. **Revert** (Zurücksetzen) kehrt zum letzten gespeicherten Stand zurück. Verlässt du den Editor mit ungespeicherten Änderungen, speichert Marinara sie.

Zum Exportieren klickst du in der oberen Leiste auf **More** (Mehr, die drei Punkte) und dann auf **Export preset** (Preset exportieren). Bei ungespeicherten Änderungen bittet Marinara dich, zuerst zu speichern. Zum Löschen klickst du auf **More** und dann auf **Delete preset** (Preset löschen).

## Das Presets-Panel

Das Panel hat vier Tabs: **Prompts**, **Regexes**, **Tools** (Werkzeuge) und **Profiles** (Profile). Jeder Tab hat oben dieselbe Schaltflächenleiste und ein Suchfeld. Im Tab **Prompts** erstellst du mit **Add** ein Preset. Über **Import / Export** lädst du eine `.json`- oder `.zip`-Datei oder speicherst Presets als Dateien. Um mehrere auf einmal zu verschieben, zu exportieren oder zu löschen, klick auf **More actions** (Weitere Aktionen, die drei Punkte neben dem Suchfeld) und dann auf **Select presets** (Presets auswählen). **Select all** (Alle auswählen) markiert alle Presets, die die Suche anzeigt. Der Tab **Regexes** enthält deine Regex-Skripte. Siehe [Regex-Skripte](../extending/regex-scripts.md#manage-your-scripts). Der Tab **Tools** enthält deine eigenen Tools. Siehe [Eigene Tools](../extending/custom-tools.md). Der Tab **Profiles** enthält deine Chat-Einstellungsprofile. Siehe [Einstellungsprofile](../chats/settings-profiles.md#the-profiles-tab).

- **Search presets** (Presets durchsuchen) filtert die Liste.
- Das Sortiermenü bietet **Manuelle Reihenfolge**, **A–Z**, **Z–A**, **Neueste**, **Älteste**, **Meiste Tokens** und **Wenigste Tokens**. Die Größe berücksichtigt nur den Text der aktivierten Abschnitte, den das Preset immer sendet. Marker-Abschnitte wie Charakter, Lorebook und Chatverlauf werden pro Chat befüllt und zählen nicht mit. Jede Zeile zeigt die Schätzung. Bei **Manuelle Reihenfolge** ziehst du eine Zeile oder drückst auf einer fokussierten Zeile <kbd>Alt</kbd>+<kbd>Up</kbd> oder <kbd>Alt</kbd>+<kbd>Down</kbd>. Auf einem Touchscreen hältst du eine Zeile gedrückt, um sie aufzunehmen.
- **New folder** gruppiert Presets. Zieh ein Preset auf einen Ordner; ein Doppelklick oder Doppeltipp auf einen Ordner benennt ihn um. Ordner können weitere Ordner enthalten: Siehe [Ordner in Ordnern](../characters/library-organization.md#folders-inside-folders).

Jede Zeile zeigt Name, Wrap-Format, Anzahl der Abschnitte und Autor. Das Abzeichen **DEFAULT** kennzeichnet den mit Stern markierten Standard. Ein Klick auf eine Zeile öffnet das Preset.

### Das Presets-Panel schweben lassen (Computer)

Klick in der Kopfzeile des Panels auf **Float Presets** (Presets schweben lassen), die Bild-in-Bild-Schaltfläche, oder zieh kräftig an der Kopfzeile, um das Panel in einem eigenen Fenster neben deiner Arbeit zu öffnen. Ist das Panel breit gezogen, zeigt die Liste jedes Tabs ihre Zeilen in zwei Spalten, in einem sehr breiten Fenster in drei. Verschieben, Andocken und Schließen funktionieren wie bei Settings: Siehe [Ein Panel neben deiner Arbeit schweben lassen](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Die Tabs im Preset editor

| Tab | Was er enthält |
| --- | --- |
| **Overview** | Name, Autor, Beschreibung, Bild und Wrap-Format. |
| **Parameters** | Die anfänglichen Generierungseinstellungen. Siehe [Generierungsparameter](generation-parameters.md). |
| **Sections** | Der Prompt-Aufbau aus Blöcken und Markern. |
| **Prompts** | Die Modus-Prompts für Conversation- und Game-Chats. |
| **Regex** | Mit diesem Preset verknüpfte Regex-Skripte und der **Scoped regex default** (Standard für bereichsbezogene Regex-Skripte). Siehe [Regex-Skripte](../extending/regex-scripts.md). |

### Tab Overview

- **Name** ist der Titel im Panel **Presets**.
- **Description** ist eine kurze Zusammenfassung.
- **Wrap format** steuert, wie Abschnitte formatiert werden (siehe [Wrap-Formate](#wrap-formats)).
- **Author** ist ein optionaler Name der erstellenden Person, praktisch, wenn du ein Preset weitergibst.

Zwei schreibgeschützte Karten zeigen die Anzahl der **Sections** und **Groups**.

### Tab Prompts

- **Conversation mode** ist ein Textfeld für den Conversation-Prompt dieses Presets. Lass es leer, um den eingebauten Prompt zu nutzen.
- **Roleplay mode** lässt sich hier nicht bearbeiten. Roleplay nutzt den Prompt, der aus deinen **Sections** zusammengesetzt wird.
- **Game mode** ist ein Textfeld für den Game-Prompt dieses Presets. Lass es leer, um den eingebauten Prompt zu nutzen.

<a id="game-story-settings"></a>

#### Erzähleinstellungen für Game mode

Ein Preset kann einen Erzählstil, eine Gewaltstufe und inhaltliche Grenzen für Game mode enthalten, damit du sie nicht für jedes Spiel neu festlegen musst. Siehe [Erzählstil, Gewalt und inhaltliche Grenzen](../game/story-settings.md#story-style-violence-and-content-boundaries).

1. Schalte auf dem Tab **Prompts** unter **Game story settings** (Erzähleinstellungen für Game mode) die Option **Bring story settings to games that use this preset** (Erzähleinstellungen für Spiele mit diesem Preset übernehmen) ein.
2. Wähle einen **Story style** (Erzählstil) und eine Stufe für **Violence** (Gewalt). **Follow rating** (Altersfreigabe folgen) belässt die Gewalt in jedem Spiel beim Standard seiner Altersfreigabe.
3. Optional: Trag **Content boundaries** (Inhaltliche Grenzen) ein, eine pro Zeile.
4. Klick auf **Save**.

Wenn du das Preset im Einrichtungsassistenten oder unter **Chat settings → Prompt preset** (Chat-Einstellungen → Prompt-Preset) für ein Spiel wählst, übernimmt das Spiel dessen Erzählstil und Gewaltstufe. Die Grenzen des Presets werden zu den bereits vorhandenen Grenzen des Spiels hinzugefügt, sodass keine eigenen Grenzen des Spiels entfernt werden. Spätere Änderungen am Preset ändern keine Spiele, die es bereits ausgewählt haben. Die Einstellung bleibt beim Duplizieren, Exportieren und Importieren des Presets erhalten.

<a id="edit-marinaras-universal-preset"></a>

## Marinara's Universal Preset bearbeiten

**Marinara's Universal Preset** ist das eingebaute Preset und im Panel **Presets** mit **Built-in** gekennzeichnet. Öffne es und bearbeite es wie jedes andere Preset. Deine Änderungen bleiben erhalten, wenn du Marinara aktualisierst.

Um deine Änderungen rückgängig zu machen, stellst du die eingebaute Version wieder her:

1. Öffne das Preset und klick in der oberen Leiste auf **More** (die drei Punkte). Sobald das Preset von der eingebauten Version abweicht, enthält das Menü **Restore defaults** (Standardwerte wiederherstellen).
2. Klick auf **Restore defaults** und dann zur Bestätigung noch einmal auf **Restore defaults**. Deine gespeicherten und ungespeicherten Änderungen am Preset werden ersetzt.

Löschst du das Preset im Panel **Presets**, wird es nicht entfernt, sondern ebenfalls auf die eingebaute Version zurückgesetzt. Chats, die es nutzen, behalten es also.

Bringt ein Update eine neue Version des Presets mit, spielt Marinara sie nur ein, wenn du das Preset nicht bearbeitet hast. Hast du es bearbeitet, bleiben deine Änderungen erhalten, und **Standardwerte wiederherstellen** ersetzt dein Preset durch die neue Version.

Das Preset liefert Prompt-Text, aber keine Generierungsparameter, deshalb hat sein Tab **Parameters** keine Einstellungen. Seine älteren gespeicherten Einstellungen für Sampling, Reasoning, Formatierung und Tokens werden ignoriert; stattdessen gelten deine Modelleinstellungen, Chat-Überschreibungen und die Standardwerte der App.

<a id="sections-and-markers"></a>

## Abschnitte und Marker

Auf dem Tab **Sections** baust du den Prompt. Die Abschnitte werden von oben nach unten zusammengesetzt.

1. Klick auf **Add section** (Abschnitt hinzufügen).
2. Wähl **Prompt block**, einen Marker oder einen Agenten-Abschnitt. Die Liste ist danach gegliedert, was ein Abschnitt einfügt, und das Suchfeld findet einen über Name oder Beschreibung. **In preset** (im Preset) zeigt, was das Preset schon enthält.

Ein **Prompt block** ist Text, den du selbst schreibst: System-Anweisungen, Vorgaben zum Ton, alles, was in jedem Prompt stehen soll. Ein Marker hat keinen eigenen Text. Marinara füllt ihn beim Senden des Prompts mit aktuellen Inhalten aus dem Chat.

| Marker | Was er einfügt |
| --- | --- |
| **Character info** | Die Details der aktiven Charakterkarte. |
| **Persona** | Die Details deiner aktiven Persona. |
| **Chat history** | Die Chat-Nachrichten. |
| **Recent history** | Die neuesten Chat-Nachrichten aus **Chat history**. Siehe [Den Verlauf mit Recent history aufteilen](#split-the-history-with-recent-history). |
| **Chat summary** | Die zusammengestellte Chat-Zusammenfassung. |
| **Older summaries** (ältere Zusammenfassungen) | Die älteren Zusammenfassungen, die **Semantic retrieval** für eine Antwort abruft, aus **Chat summary**. Siehe [Abgerufene Zusammenfassungen mit Older summaries verschieben](#move-recalled-summaries-with-older-summaries). |
| **Dialogue examples** | Die Beispieldialoge des Charakters. |
| **Lorebook marker (all)** | Alle aktiven Lorebook-Einträge. |
| **Lorebook marker (before)** | Lorebook-Einträge, die davor eingefügt werden sollen. |
| **Lorebook marker (after)** | Lorebook-Einträge, die danach eingefügt werden sollen. |
| **Memory recall** | Die Erinnerungen, die [Memory recall](../agents/memory.md) für jede Antwort findet. Ohne diesen Marker stehen sie direkt vor dem Chatverlauf. |

Die Zeile eines Markers trägt das Abzeichen **MARKER**. In die meisten Marker kannst du nichts tippen. Nimm **Lorebook marker (all)**, außer du willst Lorebook-Einträge in davor und danach aufteilen.

Fünf seltenere Marker:

- **Current scene summary** und **Recalled scenes** platzieren die Zusammenfassungen, die Advanced memory recall erstellt. Ohne einen Marker **Recalled scenes** erscheinen sie vor dem Chatverlauf. Siehe [Advanced memory recall](../agents/advanced-memory.md#preset-placement).
- **Public faces der anderen** platziert die Public faces der anderen Charaktere in einem Individual-Gruppenchat in Roleplay, wenn **Public faces der anderen** an ist. Setz ihn neben **Character info** oder **Persona**, damit die Charakterbeschreibungen zusammenbleiben. Ohne diesen Marker oder wenn er ausgeblendet ist, stehen sie direkt nach der ersten Systemnachricht. Siehe [Gruppenchats und Gruppen-Conversations](../chats/group-chats.md).
- **Current wardrobe** (aktuelle Garderobe) platziert die Notiz dazu, was jeder Charakter in diesem Chat trägt. Ohne diesen Marker steht sie direkt nach dem Chatverlauf. Blend den Marker aus, um die Notiz wegzulassen. Siehe [Charaktere anlegen und bearbeiten](../characters/creating-and-editing-characters.md).
- **ID-Makro-Karten** platziert Charakterkarten, die du in einen Prompt holst, indem du die Karten-ID eines Charakters in doppelte geschweifte Klammern schreibst. Ohne diesen Marker landen sie an der Standardstelle. Siehe [Prompt-Makros](macros.md).

Ohne aktivierten Marker **Dialogue examples** hängt Marinara vorhandene Beispieldialoge hinter dem Szenario an **Character info** an, im Wrap-Format des Presets. Füg den Marker hinzu, um die Platzierung selbst zu wählen. Doppelt fügt Marinara die Beispiele nie ein.

Hat dein Chat aktive Lorebooks, das Preset aber keinen Lorebook-Marker, erscheint die Warnung: „Add a lorebook marker when this preset should receive active lorebook entries.“ Füg einen hinzu, damit die Einträge beim Modell ankommen. Siehe [Lorebooks – Überblick](../lorebooks/overview.md).

Hast du eigene Agenten mit eingeschaltetem „inject as section“, zeigt das Menü zum Hinzufügen **Agent sections**. Jeder davon fügt die jüngste Ausgabe des jeweiligen Agenten ein, und du kannst eigene Anweisungen darum herum ergänzen.

### Einen Abschnitt bearbeiten

1. Klick auf den Namen oder den Pfeil eines Abschnitts, um ihn aufzuklappen.
2. Ändere seinen **Name** oder seine Rolle (**System**, **User** oder **Assistant**).
3. Bei einem **Prompt block** bearbeitest du den Text. Dort funktionieren [Makros](macros.md).

Jede Änderung wird von selbst gespeichert.

Die Bedienelemente der Zeile:

- **Duplicate** (Duplizieren) kopiert den Abschnitt.
- Das Augensymbol schaltet ihn ein oder aus.
- **Delete** (Löschen) entfernt ihn.
- Zum Umsortieren ziehst du am Griff, nutzt die Pfeile nach oben und unten oder drückst auf dem Touchscreen lange.

### Gruppen

Eine Gruppe fasst mehrere Abschnitte in einem Container zusammen.

1. Klick auf dem Tab **Sections** auf **Groups** (Gruppen) und dann auf **New group** (Neue Gruppe).
2. Klick auf den Namen der Gruppe, um sie umzubenennen.
3. Klapp einen Abschnitt auf und wähl die Gruppe in seinem Dropdown-Menü **Group**.

Bei **XML** wird eine Gruppe zu einem übergeordneten Tag. Bei **Markdown** wird sie zu einer Überschrift. Abschnitte derselben Gruppe, die nicht direkt nebeneinander stehen, bekommen jeweils ein eigenes Tag oder eine eigene Überschrift. Löschst du eine Gruppe, bleiben ihre Abschnitte erhalten. Sie verlieren nur die Gruppenzuordnung.

### Position und Tiefe

Jeder Abschnitt hat in seinem Editor die Einstellung **Position**.

- **Ordered (in sequence)** setzt den Abschnitt dorthin, wo er in der Liste steht. Das ist der Normalfall.
- **Depth (from end of chat)** setzt ihn eine feste Anzahl Nachrichten vor das Ende des Chats; die Anzahl legt das Zahlenfeld **Depth** fest. Die Tiefe 0 setzt ihn hinter die letzte Nachricht. Nimm das für Hinweise, die das Modell nahe an den neuesten Nachrichten sehen soll.

<a id="wrap-formats"></a>

## Wrap-Formate

**Wrap format** auf dem Tab **Overview** legt fest, wie jeder Abschnitt umschlossen wird.

| Format | Ergebnis |
| --- | --- |
| **XML** | Jeder Abschnitt wird von Tags umschlossen. Gruppen werden zu übergeordneten Tags. Das ist der Standard. |
| **Markdown** | Jeder Abschnitt bekommt eine Überschrift. Gruppen werden zu Überschriften höherer Ebene. |
| **None** | Keine Umschließung. Der Inhalt geht so raus, wie du ihn geschrieben hast. |

XML passt für die meisten Modelle. Probier die anderen nur, wenn ein Modell ohne Tags besser antwortet.

Soll ein einzelner **Prompt block** ohne sein Tag oder seine Überschrift gesendet werden, klapp ihn auf und schalte **Ohne Umschließung senden** ein. Das Tag einer Gruppe kann ihn trotzdem umschließen; nimm den Block also aus seiner Gruppe, wenn er ganz ohne Tag oder Überschrift gesendet werden soll. Marker behalten ihre Umschließung immer, und beim Format **None** ist der Schalter ausgeblendet.

<a id="conversation-and-game-chats"></a>

## Conversation- und Game-Chats

Diese Chats bauen den Prompt nicht aus Sections, sondern nutzen einen einzelnen Modus-Prompt. In **Chat settings** hat der Bereich **Prompt preset** ein Dropdown-Menü **Prompt source** (Prompt-Quelle) mit deinen Presets. Es steht anfangs auf **Default conversation prompt** oder **Default game prompt** oder zeigt **No presets available**, wenn du keine hast. Ist ein Conversation-Chat geöffnet, gibt es im Panel **Presets** keine Schaltfläche, um dem Chat ein Preset hinzuzufügen.

Unter dem Dropdown-Menü zeigt ein Abzeichen, woher der Prompt stammt.

| Abzeichen | Bedeutung |
| --- | --- |
| **Default** | Der eingebaute Prompt. |
| **Preset** | Der Prompt des gewählten Presets. |
| **Style** | Der Prompt des gewählten GM-Prompt-Stils. Nur in Game-Chats. |
| **Benutzerdefiniert** | Eine chatlokale Bearbeitung, die nur für diesen Chat gilt. Sie hat Vorrang vor allen anderen. |

Das Textfeld zeigt den Prompt, der gerade gilt. Bearbeite ihn, um eine chatlokale Kopie anzulegen. Stimmt dein Text exakt mit dem Preset oder dem Standard überein, wertet Marinara ihn nicht als Anpassung. Solange eine eigene Bearbeitung existiert, erscheint ein Symbol zum Zurücksetzen (Tooltip **Reset to default prompt**).

Game-Chats haben weitere Bedienelemente. **Erzählstil**, **Gewalt**, **Inhaltliche Grenzen** und **Richtlinien zur Altersfreigabe** legen fest, was in der Geschichte des Spiels vorkommen darf. Siehe [Während eines Spiels ändern](../game/story-settings.md#change-them-during-a-game). Zwei weitere gestalten den Prompt. **Prompt-Stil des GM** ersetzt nur den Game-Prompt, und eine chatlokale Bearbeitung hat weiterhin Vorrang. **Zusätzliche Anweisungen** ergänzt den Game-Prompt um Text, bis zu 2.000 Zeichen, etwa „Write in the style of Terry Pratchett.“

<a id="order-sections-for-prompt-caching"></a>

## Abschnitte für Prompt-Caching anordnen

Beim Prompt-Caching kann ein Dienst den bereits gelesenen Anfang eines Prompts wiederverwenden. Dadurch kosten lange Chats weniger und antworten schneller. Der Dienst verwendet den Prompt nur bis zum ersten Text wieder, der sich seit der letzten Nachricht geändert hat. Lass deshalb gleichbleibenden Text weit oben und platziere Text, der sich oft ändert, spät im Prompt. Abrechnung und Mindestlängen für den Cache hängen vom Anbieter und Modell ab.

Text, der sich häufig von einer Nachricht zur nächsten ändert:

- **Abgerufene Erinnerungen.** Standardmäßig stehen sie vor dem Chatverlauf. Wenn sie sich ändern, kann der Dienst deshalb den zwischengespeicherten Verlauf nicht wiederverwenden. Um sie selbst zu platzieren, füge dem Preset einen Marker **Memory recall** hinzu. Zieh ihn unter **Chatverlauf**, oder setze seine **Position** auf **Tiefe (ab dem Ende des Chats)**, um ihn innerhalb des Verlaufs einzufügen. Liest das Modell Erinnerungen vor der Geschichte, orientieren sich seine Antworten stärker daran. Deshalb bleibt die Standardposition vor dem Verlauf.
- **Abgerufene Zusammenfassungen.** Zusammenfassungen, die **Semantic retrieval** abruft, ändern sich auf die gleiche Weise. Ein Marker **Older summaries** verschiebt sie unter den Verlauf. Siehe [Abgerufene Zusammenfassungen mit Older summaries verschieben](#move-recalled-summaries-with-older-summaries).
- **Details, die sich im Lauf der Story ändern**, etwa Lorebook-Einträge oder Agentenabschnitte. Platziere sie zwischen **Chatverlauf** und **Recent history**. Siehe [Den Verlauf mit Recent history aufteilen](#split-the-history-with-recent-history).
- **Decision-Blöcke und Preset-Variablen.** Ein geänderter Decision-Zweig oder ein Variablenwert, den eine Decision-Bedingung ändert, verhindert die Wiederverwendung ab dieser Stelle. Ein unveränderter vorheriger Teil lässt sich weiterhin wiederverwenden. Siehe [Decision-Blöcke und Prompt-Caching](#decision-blocks-and-prompt-caching).
- **Gekürzter Chat-Verlauf.** Wenn **Kontextnachrichten begrenzen** in jeder Runde die älteste Nachricht entfernt, ändert sich der Anfang des Verlaufs in jeder Runde. Siehe [Alte Nachrichten schrittweise entfernen](generation-parameters.md#drop-old-messages-in-steps).

Bei einem direkten Anthropic-Konto mit eingeschaltetem **Prompt-Caching aktivieren** markiert Marinara das Ende des System-Prompts und eine Chat-Nachricht, die **Cache-Tiefe** Nachrichten vor der neuesten liegt (standardmäßig 5). Eine Änderung vor dem Verlauf kann die Systemgrenze und den späteren Verlauf im Cache ungültig machen. Bei einer Änderung hinter der markierten Verlaufsgrenze kann der zwischengespeicherte Teil erhalten bleiben. Siehe die aktuelle [Anthropic-Anleitung zum Prompt-Caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) oder [OpenAI-Anleitung zum Prompt-Caching](https://developers.openai.com/api/docs/guides/prompt-caching) des jeweiligen Anbieters.

<a id="decision-blocks-and-prompt-caching"></a>

### Decision-Blöcke und Prompt-Caching

Ein Abschnitt kann einen Decision-Block `{{#if decision:"..."}}` enthalten. Dieser Teil wird dann nur gesendet, wenn eine Aussage über den Chat wahr ist. Siehe [Das Decision-Modell fragen](conditional-prompts.md#asking-the-decision-model).

Platziere Decision-Blöcke, die sich oft ändern, spät im Prompt, etwa in Anweisungen nach dem Verlauf oder in einer Autorennotiz mit geringer Tiefe. Lass eine Decision-Bedingung nur dann weit oben, wenn sich ihre Antwort selten ändert. Optionen von Preset-Variablen funktionieren genauso, weil ihr Text dort eingefügt wird, wo `{{name}}` steht. Marinaras eigener Antwort-Cache, der Decision-Antworten bei einer Neugenerierung wiederverwendet, ist vom Prompt-Cache des Anbieters getrennt. Siehe [Antworten wiederverwenden](conditional-prompts.md#answer-reuse).

Aussagen in deaktivierten Abschnitten und Gruppen werden nie gefragt und zählen nicht zu **Decision statements per turn** (Decision-Aussagen pro Zug).

## Prüfen, was bei der KI angekommen ist

**Peek prompt** zeigt den vollständig zusammengesetzten Prompt einer Nachricht. Das ist der schnellste Weg, eine merkwürdige Antwort aufzuklären. Siehe [Peek prompt: Sieh nach, was die KI bekommen hat](../chats/peek-prompt.md).

<a id="split-the-history-with-recent-history"></a>

## Den Verlauf mit Recent history aufteilen

**Recent history** fügt die neuesten Chat-Nachrichten an seiner Position in der Liste ein, und **Chatverlauf** fügt die älteren ein. Abschnitte zwischen den beiden Markern stehen zwischen älteren und neueren Nachrichten. Nutze das für Details, die sich im Lauf der Geschichte ändern, etwa den Schauplatz oder die anwesenden Charaktere. Details, die sich nie ändern, bleiben oberhalb von **Chatverlauf**.

1. Klick auf dem Tab **Sections** auf **Add section** und dann auf **Recent history**. Der Marker wird direkt hinter **Chat history** eingefügt.
2. Klapp ihn auf und stell **Recent messages** ein. Der Standardwert ist 4.
3. Zieh die Abschnitte, die sich ändern, etwa einen **Lorebook marker** oder einen Agenten-Abschnitt, zwischen **Chat history** und **Recent history**.

Das hilft auf zwei Arten. Das Modell liest die wechselnden Details nahe an den neuesten Nachrichten und behält sie so im Blick. Die älteren Nachrichten bleiben von einer Nachricht zur nächsten gleich, sodass ein Dienst mit Prompt-Caching sie wiederverwenden kann. Bei Claude mit eingeschaltetem Caching liegt der Cache-Punkt für den Verlauf am Ende der älteren Nachrichten.

- **Max messages** bei **Chat history** zählt beide Teile zusammen. Lass das Feld leer, um alle Nachrichten zu senden.
- Gibt es weniger Nachrichten als unter **Recent messages** eingestellt, gehen alle an **Recent history**.
- Ein Abschnitt mit **Tiefe (ab dem Ende des Chats)** zählt nur Chat-Nachrichten. Ist die Tiefe größer als **Recent messages**, wird der Abschnitt zwischen den älteren Nachrichten eingefügt und verhindert, dass der Cache sie wiederverwendet.
- Ohne **Chat history** sendet **Recent history** den gesamten Verlauf. Steht **Recent history** oberhalb von **Chat history** oder gibt es einen zweiten solchen Marker, sendet dieser nichts. Die Zeile zeigt in jedem dieser Fälle eine Warnung.
- Bei **XML** werden die älteren Nachrichten in `<chat_history>`, die neueren in `<recent_history>` und die neueste Nachricht in `<last_message>` eingeschlossen.
- Ältere Marinara-Versionen kennen **Recent history** nicht und lehnen beim Import möglicherweise ein Preset mit diesem Marker ab.

<a id="move-recalled-summaries-with-older-summaries"></a>

## Abgerufene Zusammenfassungen mit Older summaries verschieben

In einem langen Roleplay-Chat mit eingeschalteter Option **Semantischer Abruf** bekommt eine Antwort die neuesten Zusammenfassungen und dazu die älteren, die zu dem passen, was gerade geschieht. Ohne diesen Marker enthält **Chat-Zusammenfassung** beide. Mit ihm behält **Chat-Zusammenfassung** die neuesten Zusammenfassungen, und **Older summaries** fügt die abgerufenen an seiner Position ein. Siehe [Semantic retrieval](../agents/memory.md#semantic-retrieval).

Diese Reihenfolge funktioniert gut:

1. **Chat-Zusammenfassung**: die neuesten Zusammenfassungen, direkt vor den Nachrichten, die auf sie folgen.
2. **Chat history**: die älteren Nachrichten.
3. **Older summaries**: ältere Zusammenfassungen, die zu dem passen, was gerade geschieht.
4. Lorebook-Marker und andere Abschnitte, die sich ändern.
5. **Recent history**: die neuesten Nachrichten.

Die abgerufenen Zusammenfassungen können sich mit jeder Nachricht ändern. Unter **Chat history** verhindern sie nicht mehr, dass der Verlauf aus dem Cache genutzt wird.

Zum Hinzufügen klick auf **Add section** und dann auf **Older summaries**. Der Marker wird direkt vor **Recent history** eingefügt. Ohne **Recent history** steht er direkt hinter **Chat summary**, und du kannst ihn weiter nach unten ziehen.

- Die Anzahl der neuesten und der abgerufenen Zusammenfassungen legen die Schieberegler unter **Semantic retrieval** im Panel **Chat summary** des Chats fest.
- Ist **Semantic retrieval** aus oder hat es keine Embedding-Quelle, bleibt jede Zusammenfassung in **Chat summary**, und der Marker sendet nichts.
- Ist der Marker ausgeblendet, gehen die abgerufenen Zusammenfassungen zurück in **Chat summary**.
- Ist Advanced memory an, sendet der Marker nichts, weil Advanced memory die Zusammenfassungen selbst platziert.
- Nur der erste Marker **Older summaries** in einem Preset wird verwendet.
- **Peek prompt** zeigt unter dem Badge **Exact text model request**, wo jede Zusammenfassung gelandet ist. Die **Live preview** ruft nichts ab, deshalb steht dort jede Zusammenfassung in **Chat summary**.
- Ältere Marinara-Versionen kennen **Older summaries** nicht und lehnen beim Import möglicherweise ein Preset mit diesem Marker ab.

## Verwandte Anleitungen

- [Preset-Variablen](preset-variables.md)
- [Prompt-Makros](macros.md)
- [Generierungsparameter](generation-parameters.md)
- [Einstellungsprofile](../chats/settings-profiles.md)
- [Chat settings im Überblick](../chats/chat-settings.md)
- [Peek prompt: Sieh nach, was die KI bekommen hat](../chats/peek-prompt.md)
