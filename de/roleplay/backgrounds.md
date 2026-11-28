# Hintergründe im Roleplay

Ein Roleplay-Chat zeigt hinter deinen Nachrichten ein bildfüllendes Szenenbild. Du kannst es nach jeder Antwort vom Agenten **Background** (Hintergrund) aussuchen lassen, von Hand ein neues erstellen oder ein Bild fest an einen einzelnen Chat binden. Wechselt das Bild, blendet Marinara vom alten zum neuen über.

Bildgenerierung brauchst du dafür nicht. Ohne Konto für die Bildgenerierung ist der Hintergrund eine einfarbige Fläche, und der Chat läuft als Text.

Feste Zuordnungen und Galerie-Orte wechseln das Bild nur dann selbstständig, wenn Marinara den Ort der Geschichte kennt: über den Standort des Agenten **World State** oder über **World Maps**. Ohne beides sieht der Agent Background Galerie-Hintergründe trotzdem anhand ihrer Orte.

## Einen Hintergrund für einen einzelnen Chat festlegen

So behältst du ein bestimmtes Bild hinter dem gerade geöffneten Chat, statt den Agenten wählen zu lassen. Das ändert nur diesen Chat.

1. Öffne den Chat. Öffne dann **Settings → Appearance** (Einstellungen → Darstellung) und such den Bereich **Backgrounds** (Hintergründe).
2. Wähle unter **Chat Background** (Chat-Hintergrund) ein hochgeladenes Bild oder einen deiner Hintergründe aus den Spiel-Assets.

Das Bild erscheint hinter deinen Nachrichten. Um zum Standard zurückzukehren, klick auf **Remove** (Entfernen) neben **Chat Background**.

Noch keine Bilder? Lade zuerst eins hoch. Siehe [Chat-Hintergründe](../appearance/chat-backgrounds.md).

## Den Hintergrund vom Agenten Background aussuchen lassen

Der Agent **Background** ist ein Helfer, der neben den Antworten mitläuft. Nach jeder Antwort liest er die aktuelle Szene und wählt aus all deinen Hintergründen das Bild, das am besten passt. Er wählt nur vorhandene Bilder aus. Neue erstellt automatisch der Agent **Illustrator**.

1. Öffne deinen Roleplay-Chat.
2. Öffne **Chat Settings** (Chat-Einstellungen) über die Schieberegler-Schaltfläche im Chat.
3. Öffne **Agents** (Agenten) und schalte **Enable Agents** (Agenten aktivieren) ein.
4. Füge den Agenten **Background** hinzu.

Der Hintergrund ändert sich jetzt von allein, wenn die Geschichte von Ort zu Ort zieht.

Der Agent liest Text, keine Bilder. Er wählt deshalb danach, wie ein Bild bezeichnet ist:

- **Bibliotheksbilder** anhand von Dateinamen und Tags, auch in Ordnern.
- **Galerie-Hintergründe** der Charaktere und der Persona im Chat anhand ihrer Ortsmarkierungen (etwa `dorm kitchen`) und Beschreibung.
- **Angeheftete Orte** dieses Chats anhand der Namen der zugeordneten Bilder.

Ein Bibliotheksbild, dessen Dateiname nur aus zufälligen Buchstaben und Zahlen besteht (etwa `70c60b32-6b8c-….jpg`) und das keine Tags hat, wird ausgelassen: Nichts sagt, welchen Ort es zeigt. Gib ihm einen Orts-Tag oder einen eindeutigen Namen, damit es auswählbar wird. Zeigt kein Eintrag den Schauplatz, behält der Agent das aktuelle Bild, statt zu raten.

**Chat-Einstellungen → Hintergrund** zeigt unter der Vorschau, warum das aktuelle Bild gewählt wurde. Die Zeile verschwindet, wenn du selbst ein Bild auswählst.

Wenn es nicht funktioniert hat: Hast du nur ein oder zwei Hintergründe, wählt der Agent immer wieder diese. Füge deiner Bibliothek weitere hinzu. Ist er langsam, prüfe seine Verbindung: Verarbeitet sie nur eine Anfrage gleichzeitig, wartet er auf andere Agenten wie Lorebook Keeper.

## Vorhandene Bilder wiederverwenden

Wenn Illustrator selbstständig Hintergründe erstellt und die Geschichte einen neuen Ort erreicht, sucht er zuerst nach einem Hintergrund, den du an diesen Ort gebunden hast (siehe [Einen Hintergrund an einen Ort binden](#pin-a-background-to-a-place)). Dort malt er nichts Neues, sondern nur Wetter- und Tageszeitversionen des festgelegten Bildes, wenn diese eingeschaltet sind. Andernfalls schaut er in deiner Hintergrundbibliothek nach. Ein Bild passt zu einem Ort, wenn sein Dateiname oder eines seiner Tags mit mindestens zwei Wörtern im Standort von World State vorkommt. So passt etwa `john-bedroom.png` zu „Smith House, John's bedroom“. Groß- und Kleinschreibung, Akzente und „'s“ spielen keine Rolle. Der genaueste Name hat Vorrang vor einem allgemeinen `bedroom.png`.

Ohne Ortsangabe von World State wird der Ortsname, den Illustrator für den neuen Hintergrund schreibt, auf dieselbe Weise abgeglichen. Passt ein Bild, wird es angezeigt und nichts gezeichnet. Nur für einen Ort ohne passenden Treffer entsteht ein neues Bild.

Damit ein Ort sein Bild behält, benenne die Datei nach dem Ort (`kitchen.png` für „Kitchen“). Ein Tag funktioniert ebenfalls, wenn es mindestens zwei Wörter hat, etwa `smith house kitchen`. Einwort-Tags wie `kitchen` oder `night` werden ignoriert, weil sie meist beschreiben, wie ein Bild aussieht.

<a id="weather-versions-of-backgrounds"></a>

## Wetterversionen von Hintergründen

Ist diese Option eingeschaltet, folgt der Hintergrund dem Wetter der Geschichte. Fängt es am Gasthaus an zu regnen, malt Illustrator dessen Hintergrund mit Regen an den Fenstern neu. In Innenräumen fällt der animierte Regen nur hinter dem Fensterglas, nie quer durch den Raum.

1. Öffne **Chat-Einstellungen → Agenten → Illustrator**.
2. Schalte **Wettervarianten für Hintergründe** ein.

Dafür brauchst du ein Bildmodell, das von einem Bild ausgehen kann. Die meisten können das, darunter OpenAI, Gemini, NovelAI und ComfyUI mit einer Bildeingabe. Kann dein Modell das nicht, bleibt das Bild unverändert.

Was passiert:

- Jede Kombination aus Bild und Wetter wird **einmal** gemalt. Kehrt das Wetter zurück oder kommt die Geschichte bei Regen wieder zum Gasthaus, wird die gespeicherte Version ohne weitere Kosten angezeigt.
- Die Version wird neben dem Original als `name--wx-rain.png` gespeichert. Die anderen Arten heißen `storm`, `snow`, `blizzard`, `hail`, `fog`, `sand`, `ash`, `embers`, `blossom` und `aurora`. Dazu kommt `clear` für eine trockene Kopie eines Bildes, das ursprünglich bei schlechtem Wetter entstand. Ungewöhnliches Wetter bekommt eine Version mit den Worten der Geschichte: Ein Meteorschauer wird zu `name--wx-meteor-shower.png`.
- Bei klarem, sonnigem, bewölktem, windigem und anderem mildem Wetter bleibt das normale Bild.
- Das Wetter stammt vom Agenten **World State** oder von einer Prüfung mit einem Decision-Modell (siehe unten).
- Das gilt für jeden Hintergrund deiner Bibliothek, ob du ihn ausgewählt hast, der Background-Agent ihn gewählt oder Illustrator ihn gemalt hat. Dazu kommen angeheftete Orte und Galeriehintergründe, die einem Charakter folgen. Der Agent **Background** wählt unter deinen normalen Bildern aus. Gibt es eine passende Wetterversion, wird diese angezeigt.

<a id="windows-where-the-moving-weather-falls"></a>

### Fenster: wo das animierte Wetter fällt

Wenn ein Innenraumbild zum ersten Mal eine Wetterversion bekommt, fragt Illustrator das Bildmodell auch nach den Fenstern im Bild. Die Antwort wird als kleine Schwarz-Weiß-Maske gespeichert, die alle Wetterversionen dieses Raums gemeinsam nutzen. Das animierte Wetter (Regenstreifen, Schneeflocken, Blütenblätter) wird dann nur auf dem Glas dargestellt.

- Ein Raum ohne Fenster bekommt kein animiertes Wetter, nur die Wetterfärbung und Blitze.
- Polarlichter, Meteorschauer und anderes Wetter ohne fallende Teilchen bleiben unbewegt: Das Bild zeigt sie, darüber bewegt sich nichts.
- Die Masken liegen unter `backgrounds/weather-masks` in deinem Datenordner.

<a id="remake-a-weather-picture-or-its-windows"></a>

### Ein Wetterbild oder seine Fenster neu erstellen

Solange der Chat eine Wetterversion zeigt, steht unter **Chat-Einstellungen → Agenten → Illustrator** unter **Wettervarianten für Hintergründe** eine nach dem Wetter benannte Zeile, etwa **Dieses Bild für rain**:

- **Bild neu erstellen** malt diese Wetterversion ausgehend vom normalen Bild neu.
- **Fenster neu erkennen** fragt das Bildmodell erneut nach der Fenstermaske. Nutze das, wenn Regen auf die Kissen fällt oder ein Fenster auslässt.
- **Kein animiertes Wetter** schaltet die Maske für diesen Raum aus. Seine Wetterversionen zeigen nur die Wetterfärbung und Blitze. **Fenster neu erkennen** stellt sie wieder her.

Wenn es nicht funktioniert hat: Prüf, ob World State im Chat ein **Wetter** zeigt (oder die Wetterprüfung unten eingeschaltet ist) und ob **Illustrator** mit einem Bildmodell zum Chat hinzugefügt wurde.

<a id="time-of-day-versions-of-backgrounds"></a>

## Tageszeitvarianten von Hintergründen

Mit dieser Option folgt der Hintergrund der Uhr der Geschichte. Wird es im Gasthaus Nacht, malt Illustrator dessen Hintergrund bei Nacht neu: draußen ein dunkler Himmel, drinnen brennende Lampen und Kerzen. Ort, Raumaufteilung und Kamera bleiben gleich; nur das Licht ändert sich.

1. Öffne **Chat-Einstellungen → Agenten → Illustrator**.
2. Schalte **Tageszeitversionen von Hintergründen** ein.

Wie bei Wettervarianten brauchst du ein Bildmodell, das von einem Bild ausgehen kann.

Was passiert:

- Es gibt vier Tageszeiten: **Morgengrauen**, **Tagsüber**, **Sonnenuntergang** und **Nacht**. Die Zeit von World State entscheidet: Eine Uhrzeit (`7:40 PM`, `21:15`) hat Vorrang, sonst gelten Wörter wie „Abenddämmerung“, „Mitternacht“ oder „früher Morgen“. Vor 5 Uhr und ab 20 Uhr ist Nacht, von 5 bis 7 Uhr Morgengrauen, von 7 bis 17 Uhr Tag und von 17 bis 20 Uhr Sonnenuntergang.
- Ein Bild gilt als Darstellung der Tageszeit, zu der es gemalt wurde. Illustrator merkt sich das für seine eigenen Bilder. Bei anderen Bildern zählt ein Zeitwort im Dateinamen oder in einem Tag (`tavern-night.png`, `#sunset`); sonst gelten sie als Tagbilder. So bekommt ein Tagbild eine Nachtvariante und ein nachts gemaltes Bild eine Tagvariante, nie eine zweite Nachtvariante.
- Jede Kombination aus Bild und Tageszeit wird **einmal** gemalt und danach kostenlos wieder angezeigt. Die Varianten werden neben dem Original als `name--tod-night.png` gespeichert (auch `--tod-dawn`, `--tod-day` und `--tod-sunset`).
- Sind Wettervarianten ebenfalls an, deckt ein Bild beides ab: Regen bei Nacht heißt `name--wx-rain--tod-night.png` und wird einmal ausgehend vom normalen Bild gemalt. Ändert sich nur das Wetter, bleibt die Tageszeit erhalten und umgekehrt.
- Die Zeit wird nach jeder Antwort geprüft, nicht nur im Illustrator-Intervall. Das Nachtbild erscheint also, sobald die Uhr von World State die Nacht erreicht. Das gilt nur für die Zeit: Ein neuer Ort wartet weiter auf Illustrators Durchlauf oder die Ortsprüfung unten.
- Die darüber gezeichnete Himmelsfärbung, Sonne, Mond und Sterne treten bei Tageszeitvarianten zurück, weil das Bild seinen eigenen Himmel hat.
- Ohne Zeitangabe von World State kann eine Prüfung mit einem Decision-Modell die Tageszeit bestimmen (siehe unten).

Zeigt der Chat eine Tageszeitvariante, erscheint dieselbe Zeile wie bei Wetterbildern, etwa **Dieses Bild für Nacht**, mit **Bild neu erstellen**.

In der Auswahl **Hintergründe** stehen Versionen unter ihrem Originalbild. Dessen Karte zeigt ihre Anzahl. Drück neben der Anzahl der Hintergründe auf **Versionen**, um jede Version als eigene Karte zu zeigen.

<a id="check-every-reply-with-a-decision-model"></a>

## Jede Antwort mit einem Decision-Modell prüfen

Illustrator prüft die Szene normalerweise nur in seinem Ausführungsintervall. Ein neuer Ort muss deshalb unter Umständen einige Antworten auf seinen Hintergrund warten. Ein [Decision-Modell](../connections/decision-models.md), ein kleines Ja-Nein-Modell, kann stattdessen jede Antwort prüfen.

Bevor du anfängst: Wähle unter **Verbindungen** ein Decision-Modell und schalte **Szenenhintergründe generieren**, **Wettervarianten für Hintergründe**, **Tageszeitversionen von Hintergründen** oder eine beliebige Kombination davon ein.

1. Öffne **Chat-Einstellungen → Agenten → Illustrator**.
2. Wähle unter **Prüfungen durch das Decision-Modell** eine Prüfung wie **Die Szene ist an einen neuen Ort gewechselt**, **Das Wetter hat sich geändert** oder **Tageszeit geändert**, oder alle eingeschalteten Prüfungen, etwa **Neuer Ort, Wetter- und Tageszeitänderungen**. Nur Prüfungen für eingeschaltete Einstellungen werden aufgeführt. Standardmäßig steht die Option auf **Aus**.

Nach jeder Antwort:

- Die Ortsprüfung fragt, ob die neueste Nachricht die Szene an einen neuen Ort verlegt. Bei einem Ja bekommt der Ort einen Hintergrund; wenn möglich, wird ein vorhandener wiederverwendet. Das Prompt-Modell schreibt erst nach einem Ja einen neuen Hintergrund-Prompt.
- Die Wetterprüfung fragt, ob sich das Wetter in der neuesten Nachricht ändert. Bei einem Ja wird die Wetterversion des aktuellen Hintergrunds angezeigt oder gemalt. Gibt World State kein Wetter vor, wählt das Decision-Modell auch die Wetterart.
- Die Tageszeitprüfung fragt, ob sich die Tageszeit in der neuesten Nachricht ändert. Bei einem Ja zeigt oder malt sie die Tageszeitvariante des aktuellen Hintergrunds. Ohne Zeitangabe von World State wählt das Decision-Modell auch Morgengrauen, Tag, Sonnenuntergang oder Nacht.
- Die Prüfungen schaffen nur zusätzliche Gelegenheiten zum Handeln. Illustrators eigener Durchlauf und Ortswechsel in World State zählen weiterhin.
- Ohne Antwort (kein Modell, Zeitüberschreitung oder Fehler) wird die Prüfung übersprungen.

Wenn es nicht funktioniert hat: Ist kein Decision-Modell gewählt, ist die Liste ausgegraut und zeigt, wo du eines wählen kannst.

## Einen Hintergrund von Hand generieren

Marinara baut aus der Szene einen Bild-Prompt (aus Genre, Setting, Ort, Wetter und Uhrzeit) und erstellt daraus einen neuen Hintergrund.

Bevor du anfängst: Installiere den Agenten **Illustrator** und leg für ihn ein Konto für die Bildgenerierung fest, oder markiere ein Konto für die Bildgenerierung als Standard. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md). Dem Chat hinzufügen musst du Illustrator nicht.

1. Öffne **Chat Settings** über die Schieberegler-Schaltfläche im Chat und klapp **Gallery** (Galerie) auf.
2. Klick auf **Background**. Während der Arbeit zeigt die Schaltfläche **Generating...**, und in der Gallery steht „Illustrator is generating a background image for this scene.“
3. Warte, bis sie fertig ist. Das neue Bild landet in deiner Hintergrund-Bibliothek und wird auf die Szene angewendet.

Die Generierung von Hand nutzt das Bildkonto des Agenten Illustrator, ersatzweise dein Standard-Konto für die Bildgenerierung. Sie funktioniert in den Modi Roleplay und Game, nicht in Conversation.

Wenn es nicht funktioniert hat: Die Meldung „Choose an image generation connection for the Illustrator agent, or mark one as the default image connection.“ bedeutet, dass Marinara kein Bildkonto gefunden hat. Leg eins fest und versuch es dann noch einmal. Fehlt die Schaltfläche **Background**, ist Illustrator nicht installiert.

<a id="make-a-weather-or-time-of-day-version-yourself"></a>

## Eine Wetter- oder Tageszeitvariante selbst erstellen

Dein Bild zeigt das Schlafzimmer bei Tag, doch die Geschichte beginnt dort nachts im Regen. Du musst nicht auf Illustrator warten:

1. Öffne über die Schieberegler-Schaltfläche im Chat **Chat-Einstellungen** und klapp **Hintergrund** auf. Im Chat muss ein Hintergrund ausgewählt sein.
2. Wähle unter **Version dieses Hintergrunds erstellen** ein **Wetter** und eine **Tageszeit**. **Wie gemalt** behält den jeweiligen Teil so bei, wie das Bild ihn zeigt.
3. Klick auf **Version erstellen**.

Illustrators Bildkonto erstellt aus dem Originalbild eine neue Fassung, auch bei einem Galeriebild, und der Chat zeigt die neue Version. Sie wird in deiner Hintergrundbibliothek gespeichert, sodass die Geschichte sie später ohne erneutes Erstellen nutzt. Gibt es diese Version schon, erscheint sie sofort. Das Bildkonto muss von einem Bild ausgehen können.

<a id="pin-a-background-to-a-place"></a>

## Einen Hintergrund an einen Ort binden

Nutze das, wenn ein Ort in deiner Geschichte immer gleich aussehen soll: Johns Schlafzimmer zeigt immer `john-bedroom`, dein eigenes Schlafzimmer immer `my-bedroom`. Kommt die Geschichte an einen Ort mit festgelegtem Hintergrund, erscheint dessen Bild, unabhängig davon, was der Agent Background ausgewählt hätte.

1. Öffne **Chat-Einstellungen** über die Schieberegler-Schaltfläche im Chat und öffne **Hintergrund**.
2. Klick unter **Angeheftete Orte** auf **Ort hinzufügen**.
3. Klick auf das leere Bild und wähle den Hintergrund. Gib den Ort so ein, wie er in der Geschichte geschrieben wird, etwa `John's bedroom`.
4. Optional: Füge darunter weitere Namen hinzu, die die Geschichte verwenden könnte, durch Kommas getrennt, etwa `John's room, the master bedroom`.

Schneller geht es so: Wenn die Geschichte gerade an einem Ort spielt und das richtige Bild angezeigt wird, klick auf **Dieses Bild an „John's bedroom“ anheften**.

So werden Orte unterschieden:

- Der genaueste Name gewinnt. `John's bedroom` und `{{user}}'s bedroom` werden nie verwechselt, und eine Zuordnung mit dem schlichten Namen `bedroom` greift nur bei Schlafzimmern, für die niemand einen Hintergrund festgelegt hat.
- Ein oder zwei Wörter dazwischen sind erlaubt: „John's guest bedroom“ passt zu `John's bedroom`, sofern keine andere Zuordnung genau diesen Ort benennt.
- `{{user}}` steht für den Namen deiner Persona und `{{char}}` für jeden Charakter im Chat. Deshalb passt `{{user}}'s bedroom` zu „Alyssa's bedroom“.
- „Mein“ und „unser“ beziehen sich auf den Verfasser der Nachricht. Steht in Johns Antwort, dass die Geschichte in „meinem Schlafzimmer“ spielt, ist Johns Schlafzimmer gemeint; „dein Schlafzimmer“ in seiner Antwort ist deines. In deiner eigenen Nachricht meint „dein Schlafzimmer“ das des Charakters, wenn nur einer im Chat ist.
- Groß- und Kleinschreibung, Akzente und Apostrophe spielen keine Rolle. Namen werden nur als ganze Wörter erkannt: `John` passt nie zu „Johnson“.
- Mit **World Maps** wählst du den Ort stattdessen aus der Liste **Ort in World Maps**. Ein für ein Gebäude festgelegter Hintergrund gilt auch für dessen Räume, sofern sie keine eigene Zuordnung haben.

Was passiert:

- Das Bild wird bei der Ankunft einmal angezeigt. Wählst du vor Ort von Hand einen anderen Hintergrund, bleibt deine Auswahl bestehen, bis die Geschichte weiterzieht.
- An einem Ort mit festgelegtem Hintergrund kann der Agent Background das Bild nicht wechseln, und Illustrator zeichnet keinen neuen Hintergrund dafür.
- Dafür wird die Ortsangabe des Agenten **World State** (oder World Maps) benötigt. Unter der Liste siehst du, wo die Geschichte gerade spielt; **Hier** markiert die verwendete Zuordnung. Zuordnungen funktionieren in Roleplay-Chats.

Wenn es nicht klappt: Prüfe, ob **Die Geschichte spielt in** unter der Liste den Ort anzeigt und ob einer der Namen der Zuordnung darin vorkommt.

### Hintergründe, die einen Charakter begleiten

Ein als Hintergrund markiertes Bild in der **Galerie** eines Charakters (oder einer Persona) erscheint in jedem Chat mit diesem Charakter. Du musst es nicht in jedem Chat einzeln einem Ort zuordnen.

1. Öffne die **Galerie** des Charakters, klick bei einem Bild auf die Tag-Schaltfläche und wähle **Als Hintergrund verwenden**.
2. Gib die dargestellten Orte durch Kommas getrennt ein, etwa `{{char}}'s bedroom, {{char}}'s room`. In der Galerie eines Charakters steht `{{char}}` für diesen Charakter; in der einer Persona steht `{{user}}` für diese Persona. Lass das Feld leer, wenn das Bild keinen bestimmten Ort darstellt.

Bilder mit Ortsnamen funktionieren in jedem Chat mit diesem Charakter wie festgelegte Hintergründe für Orte. Sie stehen unter **Angeheftete Orte** in **Chat-Einstellungen → Hintergrund**. Eine Zuordnung, die du direkt im Chat festlegst, hat Vorrang vor einem Galeriebild mit demselben Namen.

## Deine Bibliothek und Unschärfe

Die Bilder, aus denen du wählst, liegen im selben Bereich **Backgrounds**. Alles zum Importieren, zu Tags, zum Umbenennen und Löschen, zum Regler **Background Blur** (Hintergrundunschärfe) und zum Standard-Hintergrund für neue Roleplay-Chats steht in [Chat-Hintergründe](../appearance/chat-backgrounds.md).

## Verwandte Anleitungen

- [Chat-Hintergründe](../appearance/chat-backgrounds.md): die Upload-Bibliothek und die Darstellungs-Einstellungen.
- [Szenen-Hintergründe](../media/scene-backgrounds.md): KI-Szenenbilder aus deiner Gallery.
- [Roleplay Mode: Erste Schritte](getting-started.md): die Roleplay-Bühne, Sprites und das HUD.
