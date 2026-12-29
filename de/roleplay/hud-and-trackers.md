# Roleplay-HUD und Tracker

Das HUD (Heads-up-Display) zeigt in einem Roleplay-Chat aktuelle Details zur Geschichte: die Uhrzeit, das Wetter, wer anwesend ist, deine Werte, deine Gegenstände und deine Quests. Du kannst jeden Wert von Hand korrigieren, einen Wert sperren, damit die KI ihn nicht mehr ändert, und einen Tracker bei Bedarf erneut laufen lassen.

Die Werte stammen von Tracker-Agenten. Ein Agent ist ein Helfer, der neben den Antworten mitläuft. Ein Tracker-Agent verfolgt die Geschichte und aktualisiert nach jeder Nachricht einen Teil des HUD. Ein Widget erscheint nur, wenn sein Agent für den Chat eingeschaltet ist oder ein [eigener Agent](../agents/custom-agents.md), der denselben Tracker aktualisiert.

## Das HUD einschalten

Bevor du anfängst: Installiere die gewünschten Tracker-Agenten, etwa **World State**, über **Agenten → Agent Organizer**.

1. Öffne **Chat Settings** (Chat-Einstellungen) über die Schieberegler-Schaltfläche im Chat.
2. Geh zu **Agents** und schalte **Enable Agents** (Agenten aktivieren) ein.
3. Füg die Agenten aus den Listen unter dem Schalter hinzu. Für ein einfaches HUD fügst du zuerst **World State** hinzu. Für mehr kommen **Persona Stats**, **Character Tracker** oder **Quest Tracker** dazu.
4. Schick eine Nachricht ab.

Nach der Antwort erscheint der Tracker. Am Telefon siehst du die Schaltfläche **World State**. Am Computer siehst du das **Tracker Panel** oder das Fenster **Trackers** (siehe unten). Welcher Agent welches Widget füllt, steht in der Widget-Tabelle.

Wenn es nicht funktioniert hat: Ist kein Tracker-Agent eingeschaltet, zeigt das HUD keine Widgets. Prüf, ob **Enable Agents** an ist.

## Wo das HUD erscheint

Am Telefon sind die Tracker die verschiebbaren Schaltflächen **World State** und **Player & Tracker**. Tippe auf eine, um ihr Panel zu öffnen, und auf **X**, um es zu schließen. Sobald World State Angaben hat, zeigt seine Schaltfläche ein kleines Banner mit Ort, Tag, Uhrzeit, Wetter und Temperatur. Du kannst beide Schaltflächen an eine beliebige Stelle ziehen, und dein Chat merkt sich, wo du sie abgelegt hast. Die Schaltflächen folgen deinem **Chat widget style** (Chat-Widget-Stil) unter **Settings → Appearance → App Style** (Einstellungen → Darstellung → App-Stil). Soll die Schaltfläche von World State nicht über dem Chat schweben, schalte **World State in the top bar** (World State in der oberen Leiste) unter **Settings → Appearance → Tracker Panel** ein. Die Schaltfläche steht dann in der oberen Leiste und lässt sich nicht ziehen.

Am Computer erscheinen dieselben Tracker an einer von zwei Stellen:

- Das **Tracker Panel**: ein Seitenpanel neben deinen Nachrichten. Es ist standardmäßig an. Die Würfel-Schaltfläche in der Titelleiste von **Chat Settings** schaltet es ein und aus.
- Das Fenster **Trackers**: ein verschiebbares Fenster, das die Tracker aufnimmt, wenn das Tracker Panel aus ist.

Du nutzt immer nur eines von beiden. Siehe [Das Tracker Panel](#the-tracker-panel) und [Das Trackers-Fenster](#the-trackers-window).

<a id="the-hud-widgets"></a>

## Die HUD-Widgets

| Widget | Braucht diesen Agenten | Zeigt |
| --- | --- | --- |
| **World State** | World State | Ort, Datum, Uhrzeit, Wetter, Temperatur und deine eigenen Weltfelder |
| **Persona Stats** | Persona Stats | Die Statusbalken deiner Persona und eine Statuszeile. Wenn aktiviert, auch RPG-Ressourcen, ein Outfit und benutzerdefinierte Felder |
| **Present Characters** | Character Tracker | Wer in der Szene ist, mit Stimmung, Aussehen und eigenen Feldern |
| **Inventory** | Inventory Tracker | Getrennte Listen für Währungen, angelegte Ausrüstung und mitgeführte Gegenstände |
| **Active Quests** | Quest Tracker | Dein aktuelles Ziel |
| **Custom** | Custom Tracker | Deine eigenen benannten Felder, etwa Zähler oder eine Währung |

Das Widget **Inventory** sortiert Einträge in drei Gruppen, **Currencies**, **Equipped** und **Inventory**, und listet angelegte Ausrüstung nie doppelt auf.

Jeder Eintrag erscheint als kleines abgerundetes Etikett. Eine Stückzahl wie `×4` erscheint nur, wenn sie größer als eins ist. Um die Stückzahl eines Eintrags zu ändern, der nur einmal vorhanden ist, schalte den Hinzufügen-Modus oder den Sperrmodus ein: Beide blenden bei jedem Eintrag das Feld für die Stückzahl ein. Der Hinzufügen-Modus ist die Schaltfläche **+** hinter dem Reglersymbol in der Kopfzeile des Tracker Panels. Der [Sperrmodus](#lock-mode) ist weiter unten erklärt.

Ein [eigener Agent](../agents/custom-agents.md#what-a-tracker-agent-may-return) kann ein Widget auch ohne den Agenten aus der Tabelle einblenden. Welches es ist, bestimmt sein **Result Type** (Ergebnistyp). **Game State** blendet **World State** ein. **Persona Stats**, **Character Tracker**, **Inventory Tracker** und **Custom Tracker** blenden das Widget des gleichnamigen Agenten ein.

Ein Bereich, den du im Trackers-Fenster einklappst, zeigt eine kleine Vorschau: **Inventory** die Anzahl der Einträge, **Custom** seine Felder nacheinander.

## Einen Tracker-Wert bearbeiten

Jedes Feld lässt sich bearbeiten, sodass du einen Wert korrigieren kannst, den die KI falsch erfasst hat. Deine Änderung wird sofort gespeichert. Die nächste Antwort geht von deinem korrigierten Wert aus, auch wenn du die korrigierte Antwort neu generierst oder per Swipe eine alternative Antwort wählst.

1. Öffne den Tracker: Tippe am Telefon auf seine Schaltfläche, oder öffne am Computer seinen Abschnitt im Tracker Panel oder im Trackers-Fenster.
2. Klick auf den Wert und gib den neuen ein. Am Telefon tippst du in **Player & Tracker** zweimal auf den Wert.
3. Klick bei einem langen Text auf **Expand editor** (Editor vergrößern, die beiden Pfeile über dem Feld), um in einem großen Editor zu schreiben. Am Telefon füllt er den ganzen Bildschirm. Schließ ihn, um zu speichern.

**Expand editor** erscheint, während du einen Text bearbeitest, etwa **Look**, **Outfit**, **Thinks**, einen Weltwert, ein eigenes Feld oder eine Quest. Hat das Feld nur eine Zeile, öffnet sich ein Text mit Zeilenumbrüchen sofort im großen Editor. Ändert eine Antwort das Feld, während der Editor offen ist, bleibt beim Schließen dein eingegebener Text erhalten, oder der Text der Antwort, falls du nichts eingegeben hast. Formuliert eine Antwort das Quest-Ziel um, das du gerade bearbeitest, oder entfernt sie es, schließt sich der Editor, ohne zu speichern. Ein Tracker, den du in ein eigenes Browserfenster herausgelöst hast, hat keinen **Expand editor**.

- **World State**: **Location**, **Date**, **Time**, **Weather**, **Temperature** und eigene Weltfelder. Um das Datum aus einem Kalender zu wählen, klick auf das Kalendersymbol daneben, wähl einen Tag und klick auf **Set date** (Datum festlegen). Marinara speichert es auf Englisch mit dem Wochentag, zum Beispiel "Wednesday, October 14, 2026".
- **Persona Stats**: eine Zeile **Status** und benannte Balken mit aktuellem Wert und Maximalwert. Balken lassen sich hinzufügen und entfernen. Ein Balken mit [Bereichen auf der Karte der Persona](../characters/colors-and-stats.md#say-what-a-status-bar-means) zeigt auch den Namen seines aktuellen Bereichs. Ein Balken mit eigenem Minimum zeigt beide Enden, und sein Wert bleibt dazwischen. Sind die passenden **Persona fields** (Persona-Felder) im Agenten eingeschaltet, zeigt er unter den Balken außerdem eine Zeile **Outfit**, deine benutzerdefinierten Felder und deine RPG-Ressourcen wie HP und MP. Bearbeite und sperr sie wie die Balken. Die Ressourcen kommen von der Persona, die Namen der benutzerdefinierten Felder aus den Einstellungen des Agenten.
- **Present Characters**: Charaktere hinzufügen oder entfernen. Emoji, Name, **Mood**, **Look**, **Outfit**, **Thinks** (private Gedanken) und eigene Felder jedes Charakters bearbeiten. Für jeden lässt sich ein Avatar hochladen. Im Tracker Panel und im Trackers-Fenster schaltet die Schaltfläche mit den Funkeln automatische Avatare ein oder aus.
- **Inventory**: Einträge unter **Currencies**, **Equipped** und **Inventory** hinzufügen oder entfernen. Namen und Stückzahlen bearbeiten. Um einen Gegenstand in eine andere Gruppe zu verschieben, entferne ihn und füge ihn dort hinzu.
- **Active Quests**: Quests hinzufügen oder entfernen. Jede Quest hat Ziele mit Kontrollkästchen.
- **Custom**: Felder mit Name und Wert hinzufügen, entfernen oder bearbeiten.

Um viele Werte auf einmal zu korrigieren, nutze den [State Editor](#the-state-editor).

<a id="lock-mode"></a>

## Der Sperrmodus

Tracker-Agenten überschreiben die HUD-Werte nach jedem Zug. Mit dem Sperrmodus schützt du einen Wert. Der nächste automatische Durchlauf ändert ein gesperrtes Feld nicht. Nutze den Sperrmodus, wenn die KI einen Wert immer wieder auf etwas Falsches ändert.

1. Öffne den Tracker.
2. Klick auf den Schalter mit dem Schloss oben im Tracker (Tooltip **Enter lock mode**). Im Tracker Panel liegt er hinter dem Reglersymbol in der Kopfzeile. Neben jedem bearbeitbaren Wert erscheint eine kleine Schloss-Schaltfläche.
3. Klick auf die Schloss-Schaltfläche neben dem Wert (Tooltip **Lock field**). Gesperrte Felder sind markiert.

Zum Entsperren klickst du dieselbe Schaltfläche erneut (**Unlock field**). Um den Sperrmodus zu verlassen, klick erneut auf den Schalter oben (**Exit lock mode**). Der Sperrmodus gilt für das gesamte HUD: Schaltest du ihn in einem Tracker ein, erscheinen die Schloss-Schaltflächen überall.

Sperren gelten auch für [eigene Agenten](../agents/custom-agents.md#what-a-tracker-agent-may-return), die Tracker bearbeiten.

Vielleicht führt der Tracker jemanden bereits als Nebencharakter. Fügst du dann eine Charakterkarte für diese Person zum Chat hinzu, verknüpft der nächste Tracker-Lauf ihren Eintrag mit dieser Karte und behält die Sperren und ausgeblendeten Felder des Eintrags. Die Karte behält ihr eigenes Porträt. Steht ein kürzerer Name unter **Other names** (Weitere Namen), verknüpft der Tracker ihn mit der Karte und zeigt weiter den Namen aus der Geschichte an.

## Einen Tracker erneut laufen lassen

Um einen Tracker sofort zu aktualisieren, statt auf die nächste Nachricht zu warten, klick auf die Schaltfläche mit dem Pfeil im Kreis darin. Sie lässt nur diesen Tracker für den letzten Zug erneut laufen. Der Tooltip nennt den Tracker, zum Beispiel **Re-run world state tracker only**. Ein Tracker, den nur ein eigener Agent aktualisiert, hat diese Schaltfläche nicht.

Damit ein Tracker nur auf deine Anforderung läuft, öffne **Chat Settings → Agents → Trackers Control** (Chat-Einstellungen → Agenten → Tracker-Steuerung) und schalte den Tracker unter **Individual tracker schedule** (Zeitplan pro Tracker) ein. Ein manueller Tracker läuft nicht nach jeder Antwort.

Solange mindestens ein Tracker manuell läuft, erscheint eine Schaltfläche zum Aktualisieren: am Telefon oben im Chat, am Computer neben dem Titel des Trackers-Fensters. Klick darauf, um die manuellen Tracker für den aktuellen Zug laufen zu lassen.

In **Agent activity** lässt du alle Tracker erneut laufen, wiederholst fehlgeschlagene Agenten und nutzt **Clear Trackers** (Tracker leeren). Siehe [Agent activity](getting-started.md#agent-activity).

> **Warnung:** **Clear Trackers** löscht den gesamten erfassten Weltzustand des Chats und lässt sich nicht rückgängig machen.

<a id="fill-in-trackers-from-earlier-messages"></a>

## Tracker aus früheren Nachrichten füllen

Tracker lesen nur die neuesten Nachrichten. Wenn du in einem langen Chat einen Tracker einschaltest oder einen Balken oder ein eigenes Feld hinzufügst, lass ihn mit **Backfill Trackers** (Tracker nachholen) die Nachrichten lesen, die ihm fehlen.

Bevor du anfängst: Schalte die Tracker für diesen Chat ein. Ein Durchlauf schickt viele Anfragen an das Modell. Sieh dir deshalb zuerst die Zahl an, die das Fenster zeigt.

1. Öffne [Agent activity](getting-started.md#agent-activity) und klick unter **Re-run Trackers** (Tracker erneut laufen lassen) auf **Backfill Trackers**.
2. Entferne unter **Trackers** das Häkchen bei jedem Tracker, der nicht laufen soll.
3. Wähle unter **Messages** (Nachrichten) entweder **Whole chat** (ganzer Chat) oder **Last messages** (letzte Nachrichten) und eine Zahl. Der ganze Chat beginnt bei der Nachricht, die du mit **Mark as new start** (als neuen Anfang markieren) markiert hast, falls es eine gibt. Nachrichten, die vor der KI verborgen sind, bleiben außen vor.
4. Stell **Messages per step** (Nachrichten pro Schritt) ein. So viele Nachrichten lesen die Tracker auf einmal, von alt nach neu.
5. Prüf die Zeile ganz unten, zum Beispiel "12 steps, about 12 requests." (12 Schritte, etwa 12 Anfragen), und klick auf **Start Backfill** (Nachholen starten).

Das Fenster zeigt, welche Nachrichten die Tracker gerade lesen. Du kannst es schließen und im Chat weiterlesen, aber bis zum Ende keine Nachricht senden. Um es wieder zu öffnen, klick in Agent activity auf **Show Backfill Progress** (Fortschritt zeigen). Am Ende erscheint eine Meldung, und die Tracker zeigen die neuen Werte. Sie sind an der neuesten Antwort gespeichert.

- **Keep values that are already filled in** (bereits ausgefüllte Werte behalten; standardmäßig an): füllt nur, was leer ist oder noch seinen Startwert hat. Schalte es aus, um die jetzigen Werte zu ersetzen. [Gesperrte Felder](#lock-mode) behalten ihren Wert in beiden Fällen.
- **Messages per step**: 5 bis 100, standardmäßig 20. Mit weniger Nachrichten pro Schritt erfassen die Tracker mehr Einzelheiten, und es passt auch bei Modellen mit kleinem Kontextfenster (der Textmenge, die ein Modell auf einmal lesen kann). Mit mehr Nachrichten pro Schritt sind es weniger Anfragen.

Vor dem Ende wird nichts gespeichert. Wenn du auf **Stop** (Stopp) klickst, Marinara schließt oder ein Schritt zweimal fehlschlägt, bleiben die Tracker, wie sie waren.

Falls es nicht geklappt hat: Die Fehlermeldung nennt die Nachrichten, die die Tracker nicht lesen konnten. Starte noch einmal mit weniger **Messages per step** oder nimm für die Tracker-Agenten ein Modell mit größerem Kontextfenster.

<a id="the-trackers-window"></a>

## Das Trackers-Fenster

Am Computer erscheinen die Tracker im Fenster **Trackers**, wenn das Tracker Panel aus ist. Ist neben deinen Nachrichten Platz, öffnet sich das Fenster links. Andernfalls startet es als kleine **Trackers**-Schaltfläche oben links im Chat. Klick auf die Schaltfläche, um es zu öffnen. Ein Chat mit gespeichertem Layout behält deine Anordnung.

Verschieb das Fenster an seiner Titelleiste und ändere seine Größe an den Kanten. Oben rechts hat es diese Schaltflächen:

- **Pin** (anheften): hält das Fenster offen, wenn du woanders klickst. Anfangs ist das Fenster angeheftet.
- **Lock** (sperren): verhindert, dass sich das Fenster verschieben oder in der Größe ändern lässt und dass sich seine Schaltfläche ziehen lässt. Die Schaltfläche öffnet das Fenster weiterhin.
- **Close** (schließen): verkleinert das Fenster zur verschiebbaren **Trackers**-Schaltfläche.

**Reset View** (Ansicht zurücksetzen) in Chat Settings löscht die gespeicherte Anordnung. Marinara zeigt dann je nach verfügbarem Platz das Fenster oder die Schaltfläche.

Jeder Tracker hat einen aufklappbaren Abschnitt. Klick auf seine Überschrift, um ihn zu einer kleinen Vorschau zuzuklappen, und erneut, um ihn zu öffnen. Marinara merkt sich, welche du zugeklappt hast.

Um einem Tracker ein eigenes Fenster zu geben, klick auf die Schaltfläche zum Herauslösen neben seinem Pfeil oder zieh seinen Titel aus dem Trackers-Fenster. Das neue Fenster ist zunächst nicht angeheftet. Hefte das Fenster an, damit es offen bleibt. **X** verkleinert es zu einer kleinen Schaltfläche mit dem Symbol des Trackers. **World State** schrumpft stattdessen zu einem Banner mit denselben Angaben zu Ort, Datum, Uhrzeit, Wetter und Temperatur wie am Telefon, das du an eine beliebige Stelle ziehen kannst, etwa oben in die Mitte des Chats. Führe den Mauszeiger über ein Symbol im Banner, um seinen Wert zu sehen. Um den Tracker zurückzulegen, klick auf **Put back in Trackers** (in Trackers zurücklegen; der gebogene Pfeil links von **X**) oder zieh ihn auf das Trackers-Fenster. Jeder Chat merkt sich, welche Tracker du herausgelöst und wo du sie abgelegt hast.

<a id="the-tracker-panel"></a>

## Das Tracker Panel

Das **Tracker Panel** ist ein größeres Seitenpanel mit denselben Daten. Es zeigt außerdem Porträts und Gedanken der Charaktere.

1. Öffne **Chat Settings**.
2. Klick in der Titelleiste auf die Schaltfläche **Tracker Panel** (den Würfel) neben Anheften und Sperren. Sie bleibt hervorgehoben, solange das Panel an ist.
3. Klick erneut darauf, um das Panel auszublenden. Am Computer erscheinen die Tracker dann im Trackers-Fenster.

Am Computer fügt sich das Panel neben deinen Nachrichten ein, höchstens bis zu der Breite, die **Desktop size** (Desktop-Größe) festlegt. Ist das Fenster für beides zu schmal, etwa bei geöffneter Chat-Seitenleiste, werden deine Nachrichten und das Nachrichtenfeld etwas schmaler. Am Telefon oder Tablet fügt das Einschalten eine verschiebbare Tracker-Panel-Schaltfläche hinzu. Tippe darauf, um das Panel zu öffnen, und erneut, um es zu schließen. Solange das Panel oder ein anderer Bildschirm den Chat verdeckt, sind die verschiebbaren Schaltflächen des Chats ausgeblendet und kommen danach an denselben Stellen zurück.

### Tracker-Felder anpassen

Klick in der Kopfzeile des Panels auf das Reglersymbol (**Open tracker settings**). Seine Schaltflächen ändern den Aufbau des Trackers:

- **+** wechselt in den Hinzufügen-Modus. Der Bereich World bekommt **Add world field** (Weltfeld hinzufügen), jede Karte eines anwesenden Charakters **Add custom field** (eigenes Feld hinzufügen). Die Feldnamen bleiben auch im normalen Modus sichtbar.
- Das Papierkorb-Symbol wechselt in den Lösch-Modus, in dem du eigene Welt- oder Charakterfelder entfernst. Mit einem Feld verschwinden auch seine Sperren.
- Das Schloss-Symbol wechselt in den Sperrmodus. Für eigene Felder gelten dieselben Sperrregeln wie für die eingebauten.
- Das durchgestrichene Augen-Symbol wechselt in den Ausblenden-Modus. Wähle auf einer Charakterkarte **Mood**, **Look**, **Outfit** oder **Thoughts**. Ein ausgeblendetes Feld verschwindet aus dem Tracker Panel und dem HUD, wird geleert und bleibt gesperrt, damit Agenten es nicht wieder befüllen. Wechsle erneut in den Ausblenden-Modus, um es als leeres Feld wieder anzuzeigen. Wenn der Tracker ein Feld in keinem Chat mehr für Charaktere schreiben soll, schalte es unter **Character fields** (Charakterfelder) in den Einstellungen des [Character Tracker](../agents/built-in-agents.md#character-tracker) aus.

Agenten aktualisieren die Werte deiner eigenen Felder. Ein Agent kann ein Weltfeld oder ein **Custom Tracker**-Feld auch löschen, indem er es in seiner Antwort unter `removed` nennt. Um ein Feld zu behalten, [sperre es](#lock-mode).

<a id="bring-card-changes-into-a-chat"></a>

### Kartenänderungen in einen Chat holen

Ein Chat hat seine eigenen Balken und eigenen Felder. Wenn du auf einer Karte eins hinzufügst oder bei einem Balken das Maximum oder die Farbe änderst, bleibt ein schon begonnener Chat, wie er war. **Sync from card** (Von der Karte übernehmen) bringt ihn auf den neuen Stand und schickt nichts an ein Modell.

1. Klick in der Kopfzeile des Tracker Panels auf das Reglersymbol (**Open tracker settings**).
2. Klick auf die Schaltfläche mit der Karte (**Sync from card**). Eine Meldung nennt, was hinzugefügt oder geändert wurde.

Der [State Editor](#the-state-editor) hat dieselbe Schaltfläche. Sie erscheint nur, wenn im Chat der Agent **Persona Stats** oder **Character Tracker** eingeschaltet ist.

- **Balken der Persona**: Fehlende Balken kommen dazu. Die anderen übernehmen Maximum und Farbe von der Karte. Ein Wert über dem neuen Maximum sinkt auf das Maximum, einer unter dem neuen Minimum steigt auf das Minimum. Ein gesperrter Wert oder ein gesperrtes Maximum bleibt, wie es ist.
- **Eigene Felder der Persona**: Fehlende Felder von der Karte und aus den Einstellungen des Agenten **Persona Stats** kommen dazu.
- **Charaktere in der Szene**: Eigene Felder, die auf ihrer Karte stehen und ihnen fehlen, kommen dazu.

Aktuelle Werte bleiben erhalten, ebenso Balken und Felder, die nur der Chat hat.

### Ein neues Porträt erstellen

Sobald der Character Tracker eine Bildverbindung hat, kann die große Karte eines Charakters ein neues Porträt erstellen. Bei einer kompakten Karte klickst du auf **Feature character card** (Charakterkarte hervorheben), um die große zu öffnen. Das Trackers-Fenster zeigt immer große Karten. Fahr mit der Maus über das Porträt und klick auf die Schaltfläche mit dem Auge, um eines aus **Look** zu erstellen, oder auf die Schaltfläche mit dem Hemd für **Look** und **Outfit**. Die Schaltfläche mit dem Hemd erscheint nur, wenn der Charakter ein Outfit hat. Bei Charakterkarten speichert das ein Porträt nur für die aktuelle Szene und ersetzt nicht den eigenen Avatar der Karte, und mit **Revert to card portrait** (zum Kartenporträt zurückkehren) oben rechts wechselst du wieder zum Porträt der Karte. Das alte Porträt bleibt, bis das neue fertig ist; schlägt das Erstellen fehl, behältst du das alte. Charaktere, die gerade mit einem Ausdrucks-Sprite angezeigt werden, blenden diese Schaltflächen aus, bis **Use expression sprites for tracker portraits** ausgeschaltet ist oder kein passendes Sprite existiert.

Schalte in den Einstellungen des Agenten Character Tracker **Rewrite portrait prompts with AI** (Porträt-Prompts mit KI umschreiben) ein, damit das Modell des Illustrator **Look**, **Mood** und das **Outfit** des Oberkörpers zu einem einzigen Porträt-Prompt verbindet. Über ein bearbeitbares Prompt-Feld kannst du seine Anweisungen anpassen, wenn du willst.

### Selbst ein Bild auswählen

Das ist praktisch, wenn du schon ein Bild des Charakters hast, zum Beispiel an seinem Lorebook-Eintrag.

1. Klick auf das runde Bild des Charakters auf einer kompakten Karte oder auf die Upload-Schaltfläche unten rechts am Porträt einer großen Karte.
2. Wähle aus, woher das Bild kommt:
   - **Lorebook** zeigt die Bilder an Einträgen der Lorebooks, die dieser Chat verwendet. Einträge, die nach dem Charakter benannt sind, stehen zuerst.
   - **Gallery** (Galerie) zeigt die eigenen Bilder des Chats sowie die Galerien und Sprites seiner Charaktere und seiner Persona.
   - **Upload from this device** (von diesem Gerät hochladen) öffnet deine Dateien.
3. Klick auf ein Bild. Es ersetzt das Bild des Charakters im Tracker.

Marinara speichert eine Kopie, du kannst das Original also später löschen. Bei Charakterkarten gilt das Bild nur für die aktuelle Szene, und **Revert to card portrait** stellt das eigene Porträt der Karte wieder her.

Solange ein Charakter mit einem Ausdrucks-Sprite angezeigt wird, hat die große Karte keine Upload-Schaltfläche und zeigt das ausgewählte Bild nicht. Schalte **Use expression sprites for tracker portraits** aus, um es dort zu sehen.

### Einstellungen des Tracker Panels

Öffne **Settings → Appearance → Tracker Panel**.

| Einstellung | Was sie bewirkt |
| --- | --- |
| **Tracker Panel** | Schaltet das Panel ein oder aus, wie die Würfel-Schaltfläche. Standardmäßig an. Ist es an, lautet die Beschriftung „Shown in the Roleplay HUD“. |
| **Dock Tracker Panel to edge** | Setzt das Panel an den Bildschirmrand und hält Chat-Steuerelemente in der Nähe davon frei. |
| **Use expression sprites for tracker portraits** | Verwendet das aktuelle Ausdrucks-Sprite eines Charakters statt des schlichten Avatars, sofern eines vorhanden ist. Siehe [Charakter-Sprites](../characters/sprites.md). |
| **Panel background** | Eine Farbe oder ein Verlauf für das Panel. |
| **Desktop size** | Breite des Panels: **Compact**, **Standard** oder **Expanded**. |
| **Thought display mode** | **Docked** öffnet Gedanken in der Charakterkarte. **Floating** öffnet sie als Blase neben dem Porträt. |
| **Always show Docked thoughts** | Hält bei **Docked** den Gedanken jedes hervorgehobenen Charakters sichtbar, statt ihn hinter einer Schaltfläche zu verstecken. |
| **Stat display mode** | Zeigt Werte als Balken oder als runde Anzeigen. |
| **Temperature unit** | **°C** (Standard) oder **°F**. Das ändert nur die Anzeige, nicht den gespeicherten Wert. |

<a id="the-state-editor"></a>

## Der State Editor

Der **State Editor** zeigt alle Tracker-Werte des aktuellen Zugs in einem einzigen Fenster, sodass du einen Wert finden und korrigieren kannst, ohne jeden Tracker einzeln zu öffnen. Er funktioniert auch am Telefon.

Du öffnest ihn auf jedem dieser Wege:

- Über das Reglersymbol (**Open tracker settings**) in der Kopfzeile des Tracker Panels und dann die Schaltfläche **{ }** (**Open in State Editor**).
- Über die Schaltfläche **{ }** in der Titelleiste des Fensters **Trackers** oder eines Trackers, den du herausgelöst hast.
- Am Telefon über die Schaltfläche **{ }** in den Panels **World State** und **Player & Tracker**.
- Über den Link **Open in State Editor** unter **Tracker Data** in der **Agent Suite**.

Er öffnet sich im Abschnitt des Trackers, von dem du kommst. World State öffnet sich zum Beispiel bei **Scene**.

- **Zeile zum Zug**: die Zeile unter dem Suchfeld. Sie nennt die Nachricht und den Swipe, die du bearbeitest, zum Beispiel „Editing message #12 · swipe 2 of 3“. **Latest** kennzeichnet den neuesten Zug. Jeder Swipe hat seinen eigenen Zustand; wische also zuerst, um einen anderen zu bearbeiten.
- **Abschnitte**: **Scene**, **Present Characters**, **Persona Stats**, **Inventory Tracker**, **Custom Tracker Fields** und **Active Quests**. Am Telefon stehen sie als Chips über dem Editor. Ein Punkt markiert einen geänderten Abschnitt. **Persona Stats** zeigt auch Felder, die in den Einstellungen des Agenten ausgeschaltet sind.
- **Sync from card**: holt neue Balken und eigene Felder von den Karten in diesen Zug. Siehe [Kartenänderungen in einen Chat holen](#bring-card-changes-into-a-chat).
- **Suche**: Gib einen Schlüssel oder Wert ein, etwa `mood`. Klick auf ein Ergebnis, um dorthin zu springen.
- **Fields** (Felder): Jeder Abschnitt öffnet sich als **Fields**, mit Eingabefeldern für Text, Zahlen und An/Aus-Werte.
- **No value**: Ein leeres Feld zeigt eine Auswahl aus **Text**, **Number** (Zahl) und **On/off** (an/aus).
- **Add item** (Eintrag hinzufügen): fügt einen Eintrag hinzu und kopiert dabei den darüber.
- **Add** (Hinzufügen): ergänzt einen Abschnitt, eine leere Karte oder die eigenen Felder eines Charakters um ein benanntes Feld.
- **×**: entfernt einen Eintrag oder leert einen Wert.
- **JSON**: Hier bearbeitest du die Rohdaten. **Format** (formatieren) räumt sie auf. Ein Abschnitt mit fehlerhaftem JSON lässt sich erst speichern, wenn du den Fehler behoben hast.
- **Revert** (zurücksetzen): macht deine Änderungen an einem Abschnitt rückgängig.

Neue Charakter- oder Quest-Karten kannst du hier nicht hinzufügen, weil die Geschichte sie erstellt. Listen darin, etwa die Werte eines Charakters, kannst du bearbeiten.

So speicherst du:

1. Klick auf **Review changes** (Änderungen prüfen), um jede Änderung Zeile für Zeile zu sehen.
2. Klick auf **Save changes** (Änderungen speichern). Das schreibt alle Abschnitte auf einmal in den Zug, den du bearbeitet hast.

Bis du speicherst, bleiben deine Änderungen im Fenster. Schließt du das Fenster, fragt Marinara nach, bevor es sie verwirft.

Wenn es nicht funktioniert hat: Ist die Geschichte weitergelaufen, während du bearbeitet hast, überschreibt der Editor die neuen Werte nicht. Nach einer neuen Antwort, einem neuen Swipe oder einer Tracker-Aktualisierung an einem Abschnitt, den du geändert hast, wird das Speichern abgelehnt, und eine Schaltfläche **Reload** (neu laden) erscheint. **Reload** zeigt den neuesten Zustand und verwirft deine Entwürfe.

## Verwandte Anleitungen

- [Referenz der herunterladbaren Agenten](../agents/built-in-agents.md)
- [Agenten: KI-Helfer für deine Chats](../agents/agents-overview.md)
- [Charakterfarben und Roleplay-Werte](../characters/colors-and-stats.md): Der Abschnitt **Game stats** legt fest, mit welchen Balken und Attributen eine Persona oder ein Charakter startet.
- [Roleplay Mode: Erste Schritte](getting-started.md)
- [Game Mode: HUD-Widgets](../game/hud-widgets.md)
