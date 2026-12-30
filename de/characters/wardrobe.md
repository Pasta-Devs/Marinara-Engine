# Garderobe: Outfits und Verwandlungen

In dieser Anleitung erfährst du, wie die Garderobe Looks speichert, die du in einem Chat auf einen Charakter oder eine Persona anwenden kannst, ohne das ganze Feld **Aussehen** zu kopieren: Alltagskleidung, einen Badeanzug, eine Werwolfgestalt oder eine Verkleidung. Nichts ändert sich, bis du in einem Chat einen Eintrag auswählst. Die einzige Ausnahme ist ein [Standard-Outfit](#set-a-default-outfit).

Es gibt zwei Arten von Einträgen:

- Ein **Outfit** ergänzt das Aussehen. In Chats, die es tragen, liest die KI das Aussehen, gefolgt von `Outfit (name): …`.
- Eine **Verwandlung** ersetzt das Aussehen, etwa durch eine Werwolfgestalt, eine verstärkte Form oder eine Verkleidung. Die KI liest `Form (name): …` statt des Aussehens, und auch das Standard-Outfit wird entfernt. Ein Outfit, das du im Chat wählst, kann weiterhin zusammen mit der Verwandlung getragen werden.

Du kannst auch einen Eintrag ohne Prosa verwenden. Die KI liest stattdessen seine Kurzbeschreibung oder, falls diese fehlt, seine angekreuzten Bild-Tags, etwa `Outfit (Pyjamas): striped flannel pyjamas`, oder `Current outfit: name`, wenn er nichts davon hat. Eine Verwandlung ohne Prosa ersetzt das Aussehen nicht: Das Aussehen der Karte und das Standard-Outfit bleiben, gefolgt von der Zeile zur Verwandlung. Ein Eintrag, der nur einen Namen und einen Sprite-Ordner hat, funktioniert trotzdem.

## Ein Outfit oder eine Verwandlung hinzufügen

Die **Garderobe** befindet sich unter dem Feld **Aussehen** im Abschnitt **Aussehen** des Charakter- oder Persona-Editors. Siehe [Charaktere erstellen und bearbeiten](creating-and-editing-characters.md).

1. Klick auf **Outfit hinzufügen** oder **Verwandlung hinzufügen**.
2. Optional: Klick auf den Titel, etwa **Outfit 1**, und gib einen Namen wie `Pyjamas` ein. Namen dürfen bis zu 60 Zeichen lang sein.
3. Optional: Gib eine einzeilige **Beschreibung** wie `white terry bathrobe` mit bis zu 120 Zeichen ein. Sie erscheint unter dem Menü des Eintrags in **Chat-Einstellungen → Garderobe**, und der Character Tracker liest sie, um den Eintrag auszuwählen. Der Erzähler sieht sie im kurzen Hinweis `<current_wardrobe>`, solange der Eintrag getragen wird oder wenn ein [Schlüsselwort-Tag](#bring-up-an-item-with-keyword-tags) ihn ins Spiel bringt.
4. Beschreibe im Tab **Prosa**, wie der Eintrag aussieht, oder tippe ein paar Wörter ein und lass den Zauberstab den Rest schreiben. Siehe [Einen Eintrag mit dem Zauberstab fertigstellen](#finish-an-item-with-the-wand). Du kannst jederzeit zwischen **Outfit** und **Verwandlung** wechseln; das **?** neben dem Schalter erklärt beide.
5. Optional: Öffne **Bild-Tags** und ergänze Tags und **Negative tags** (negative Tags) für Bild-Prompts, wie beim Aussehen.
6. Optional: Wähle unter **Sprites** einen Sprite-Ordner, etwa `Pyjamas`. Das Menü listet Ordner für Gesichtsausdrücke und Ganzkörper-Sprites auf; ein Gesichts- und ein Ganzkörper-Ordner mit demselben Namen bilden eine Auswahl. Hat ein Ordner nur eine Art, steht das dabei, etwa `Beach (full-body only)`. Erstelle Ordner im Abschnitt **Bilder** unter **Sprites**. Siehe [Charakter-Sprites](sprites.md#folders-and-selection).
7. Optional: Öffne **Bilder** und klick auf **Bild hinzufügen**, um bis zu vier Bilder des Looks mit je einer Bildunterschrift hinzuzufügen, oder auf **Mit KI generieren**, um eines zeichnen zu lassen. Siehe [Ein Bild eines Eintrags generieren](#generate-a-picture-of-an-item).
8. Optional: Gib unter **Tags** Bezeichnungen wie `date, sportswear` ein und drücke <kbd>Enter</kbd> oder klick auf **Hinzufügen**. Die Liste unter dem Feld schlägt Tags von anderen Einträgen der Karte vor. Klick auf ein Tag, um es als Schlüsselwort zu verwenden: Es leuchtet und zeigt einen Schlüssel. Siehe [Einen Eintrag durch Schlüsselwort-Tags ins Spiel bringen](#bring-up-an-item-with-keyword-tags).
9. Optional, nur für Outfits: Klick auf den Stern neben der Löschschaltfläche, um es zum Standard-Outfit der Karte zu machen. Nur ein Outfit kann der Standard sein; markierst du ein anderes mit dem Stern, wird dieses zum Standard.
10. Klick auf **Speichern**.

Eine Garderobe fasst bis zu 100 Einträge.

Um einen Eintrag zu entfernen, klick auf seinen Papierkorb, bestätige mit **Löschen** und klick dann auf **Speichern**. Chats, die ihn gewählt haben, tragen ihn nicht mehr; ihre andere Auswahl aus der Garderobe bleibt erhalten.

<a id="wear-an-item-in-a-chat"></a>

## Einen Eintrag in einem Chat tragen

1. Öffne **Chat-Einstellungen** und klappe **Garderobe** auf.
2. Suche den Charakter oder die Persona. Alle mit Garderobeneinträgen bekommen ein Menü **Outfit** und, wenn die Karte eine Verwandlung hat, ein Menü **Gestalt**.
3. Wähle einen Eintrag. Wähle **Keines**, um das Outfit abzulegen, oder **Original**, um die Verwandlung aufzuheben.

Hat die Karte ein Standard-Outfit, enthält das Menü **Standard (name)**. Das trägt ein Chat, bis du etwas anderes wählst. Das Menü führt dasselbe Outfit außerdem unter seinem eigenen Namen auf; damit [wird es als vollständiges Outfit getragen](#set-a-default-outfit). Solange eine Verwandlung mit Prosa gewählt ist, zeigt das Menü statt des Standards **Keines**, weil die Verwandlung das Standard-Outfit entfernt. Jedes Menü löscht nur seine eigene Auswahl. Leere also beide, um das ursprüngliche Aussehen der Karte zurückzubekommen. Die Auswahl wird im Chat gespeichert, nicht auf der Karte, und gilt ab der nächsten Antwort.

<a id="let-the-character-tracker-change-outfits"></a>

### Den Character Tracker Outfits wechseln lassen

Der Character Tracker kann Outfit und Gestalt für dich wechseln. Schalte in seinen Einstellungen unter **Garderobe** die Option **Outfits und Gestalten anhand der Geschichte wechseln** ein. Wenn ein Charakter sich in einer Antwort umzieht oder verwandelt, wählt der Tracker das passende Outfit oder die passende Gestalt aus dessen Garderobe. Ein kurzer Hinweis sagt dir, was sich geändert hat.

- Der Tracker kann ein Outfit auch entfernen, etwa wenn der Charakter etwas trägt, das kein Outfit beschreibt, wie einen Bademantel nach dem Duschen. Der Charakter trägt dann das, was der Tracker in sein Feld **Outfit** schreibt, und auch das Standard-Outfit wird entfernt.
- Wählt der Tracker das Standard-Outfit, wird es wieder zum [Standard](#set-a-default-outfit). Ist eine Verwandlung mit Prosa aktiv, wird das Outfit stattdessen als vollständige Auswahl getragen. Endet eine Verwandlung, kehrt der Charakter in seine ursprüngliche Gestalt zurück.
- Der Character Tracker ändert die Persona nie. Schalte dafür dieselbe Einstellung in **Persona Stats** ein; dieser Agent wechselt Outfit und Gestalt der Persona auf dieselbe Weise. Eine Persona, die zugleich zu den Charakteren des Chats gehört, bleibt dem Character Tracker überlassen.
- Nennt der Tracker einen Eintrag, den es nicht gibt, bleibt die aktuelle Auswahl bestehen.
- Sperre im Tracker das Feld **Outfit** eines Charakters, um dessen Outfit beizubehalten, oder das Feld **Aussehen**, um dessen Gestalt beizubehalten.

Der Erzähler sieht das neue Outfit ab der nächsten Antwort. Ein Swipe (eine alternative Antwort) oder eine neu generierte Antwort macht den Wechsel nicht rückgängig; wähle das Outfit in der **Garderobe** erneut, wenn du es zurückhaben möchtest. Siehe [Herunterladbare Agenten – Referenz](../agents/built-in-agents.md).

<a id="set-a-default-outfit"></a>

## Ein Standard-Outfit festlegen

Das Standard-Outfit trägt der Charakter in einem Chat, der kein Outfit auswählt, etwa seine übliche Kleidung. Klick zum Festlegen auf den Stern eines Outfits.

Ein Standard-Outfit funktioniert wie ein gewähltes Outfit: Die KI liest es nach dem Aussehen, und seine Bild-Tags, sein Sprite-Ordner und seine Referenzbilder gelten. Es gibt einen Unterschied: Ein gewähltes Outfit wird für die KI auch nach dem Chatverlauf wiederholt, damit der Erzähler es nicht vergisst. Das Standard-Outfit wird nicht wiederholt, sodass die Charaktere in der Geschichte ihre Kleidung frei wechseln können.

- Wählst du im Chat ein anderes Outfit, ersetzt es den Standard; **Standard (name)** bringt ihn zurück.
- **Keines** legt das Outfit vollständig ab, einschließlich des Standards. Der Chat liest dann das Aussehen der Karte so, wie es geschrieben wurde.
- Eine getragene Verwandlung mit Prosa entfernt auch das Standard-Outfit, weil die Verwandlung das gesamte Aussehen beschreibt, mit oder ohne Kleidung.
- Das Menü führt das Standard-Outfit auch unter seinem eigenen Namen auf: Wählst du es dort, wird es als vollständiges Outfit samt Erinnerung getragen und bleibt bei jeder Verwandlung an.

<a id="finish-an-item-with-the-wand"></a>

## Einen Eintrag mit dem Zauberstab fertigstellen

Der Zauberstab am Ende der Zeile mit **Prosa** und **Bild-Tags** eines geöffneten Eintrags schreibt diesen Eintrag um; er erstellt nie einen neuen. Lege einen Eintrag an, tippe ein paar Notizen ein, etwa den Namen `outfit a for beach` und eine Zeile Prosa, und klick dann auf den Zauberstab.

- Unter **Prosa** schreibt er Name, **Beschreibung** und Prosa aus dem bisher Vorhandenen, mit der Karte als Referenz. Er liest auch die Namen und Beschreibungen deiner anderen Einträge, damit er keinen davon wiederholt. Bei einem Outfit beschreibt der Zauberstab nur, was getragen und mitgeführt wird. Bei einer Verwandlung beschreibt er das gesamte veränderte Aussehen. Einen Namen, der fertig wirkt, wie `Beach bikini set`, behält er, einen vorläufigen ersetzt er.
- Unter **Bild-Tags** schreibt er die Tags des Eintrags: Kleidungstags für ein Outfit, weil die Tags der Karte den Körper bereits abdecken, und den ganzen Look für eine Verwandlung, deren Tags die der Karte ersetzen. Vorhandene Tags, die nicht aus dem Text des Eintrags stammen, etwa ein LoRA-Auslöser, bleiben am Anfang. **Negative tags** bleiben unverändert.

Er nutzt dieselbe Verbindung wie der Zauberstab der Karte (siehe [Ein Kartenfeld mit dem Zauberstab schreiben](creating-and-editing-characters.md#write-a-card-field-with-the-wand)) und ändert nur deine ungespeicherte Arbeitskopie. Willst du den früheren Stand des Eintrags zurück, klick auf **Undo** (Rückgängig) in der Meldung, die erscheint, wenn er fertig ist. Wenn du während des Durchlaufs diese Felder bearbeitest oder die Karte wechselst, überschreibt das verspätete Ergebnis deine Arbeit nicht.

<a id="generate-a-picture-of-an-item"></a>

## Ein Bild eines Eintrags generieren

Klick unter **Bilder** eines Eintrags auf **Mit KI generieren**. Der Avatar-Generator öffnet sich und ist darauf eingestellt, den Charakter von Kopf bis Fuß zu zeichnen, damit das ganze Outfit zu sehen ist. Sein Prompt wird so ausgefüllt, wie ihn ein Chat senden würde, der nur diesen Eintrag trägt: **Aussehen** mit dem Outfit danach oder nur die Verwandlung, als Bild-Tags, wenn die Karte sie verwendet, samt negativen Tags. Der Avatar und der [Charakterbogen](sprites.md#character-sheet) der Karte werden als Referenz für die Ähnlichkeit angeboten. Klick auf **Add to pictures** (zu den Bildern hinzufügen), um das Ergebnis zu den Bildern des Eintrags hinzuzufügen. Dort kannst du eine Bildunterschrift ergänzen oder **Avatar while worn** (Avatar beim Tragen) ankreuzen.

## Ein Bild beim Tragen als Avatar verwenden

1. Öffne **Bilder** eines Outfits oder einer Verwandlung. Du kannst auch auf das runde Bild in der Zeile des Eintrags klicken, um sie zu öffnen.
2. Kreuze unter einem Bild **Avatar while worn** an.
3. Optional: Klick auf **Zuschnitt anpassen**, um den Ausschnitt wie bei einem Avatar festzulegen.

In einem Chat, in dem der Eintrag getragen wird, ersetzt dieses Bild den Avatar des Charakters oder der Persona. Es erscheint neben Nachrichten (auch älteren), im Chat-Kopf und in den Porträts des Trackers. Die Karte behält ihren eigenen Avatar: Die Bibliothek zeigt den normalen, und jeder andere Chat verwendet seine eigene Garderobenauswahl.

- Eine getragene Verwandlung hat Vorrang vor dem Outfit. Der Chat zeigt das markierte Bild der Verwandlung oder, wenn sie keines hat, den normalen Avatar, selbst wenn das Outfit ein markiertes Bild hat.
- Ausdrucks-Sprites haben weiterhin Vorrang, wo sie Avatare ersetzen (**Ausdrucks-Avatare**, **Use expression sprites for tracker portraits** (Ausdrucks-Sprites für Tracker-Porträts verwenden)). Dasselbe gilt für ein im Tracker festgelegtes Szenenporträt.
- Die Chat-Liste und Benachrichtigungen behalten den normalen Avatar.

Jedes Bild hat außerdem **Reference for image generation** (Referenz für die Bildgenerierung), standardmäßig eingeschaltet. Entferne den Haken bei einem Bild, das nur als Avatar dienen soll: Es wird dann nie an die Bildgenerierung gesendet. Beides ist unabhängig, sodass ein klares Porträt der Avatar sein kann und ein Charakterbogen mit mehreren Ansichten die Referenz. Bei einer Verwandlung ersetzt das erste als Referenz markierte Bild den Avatar oder Charakterbogen bei der Bildgenerierung.

<a id="bring-up-an-item-with-keyword-tags"></a>

## Einen Eintrag durch Schlüsselwort-Tags ins Spiel bringen

Schlüsselwort-Tags bringen Outfits und Verwandlungen ins Spiel, die der Charakter besitzt, aber gerade nicht trägt, wenn die Geschichte sie relevant macht. Nennt eine der letzten beiden Nachrichten ein Schlüsselwort (als ganzes Wort, unabhängig von Groß- und Kleinschreibung), führt der Hinweis `<current_wardrobe>` diesen Eintrag mit seiner Kurzbeschreibung auf, etwa `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` oder `Forms Miyu can take that fit the scene, to use only if the story calls for one`.

Pro Runde werden höchstens drei Einträge je Charakter aufgeführt. Passen mehr, etwa mehrere Outfits mit `casual`, wechselt Marinara zwischen ihnen durch. Bereits getragene Einträge werden nie aufgeführt, und die Tags selbst erreichen die KI nie.

Tags, die keine Schlüsselwörter sind, kennzeichnen Einträge nur für dich und für Agenten. Sie ändern die Reihenfolge der Einträge nicht und werden nie an die KI oder an Bild-Prompts gesendet. Ein eingeklappter Eintrag zeigt seine Tags unter dem Namen. Ein Eintrag fasst bis zu 20 Tags mit jeweils bis zu 40 Zeichen; ein Tag, das sich nur in der Groß- und Kleinschreibung von einem vorhandenen unterscheidet, wird nicht hinzugefügt. Agentenpakete können Einträge mit ihren Tags auflisten und einen anhand eines Tags auswählen, etwa ein Outfit mit `date`. Sie können auch die Tags eines Eintrags ändern, ohne den Rest der Karte anzutasten. **Professor Mari** kann sie ebenfalls lesen und schreiben.

## Eine Garderobe importieren oder exportieren

Klick in der **Garderobe** auf **Import / Export** (Importieren / Exportieren), um **Import / Export wardrobe** (Garderobe importieren / exportieren) zu öffnen.

- **Export JSON** (JSON exportieren) lädt die Outfits und Verwandlungen der Karte als eine JSON-Datei herunter. Kreuze **Include N pictures** (N Bilder einschließen) an (N steht für die Anzahl der Bilder), um die Referenz- und Avatarbilder in die Datei aufzunehmen. Dadurch wird sie größer.
- **Import JSON** (JSON importieren) lädt Einträge aus einem Marinara-Garderobenexport, einer Slurp-Garderobe, einer Charakterkarten-JSON-Datei oder einer Liste von Outfits. Zieh Dateien auf das Feld oder füge JSON ein und klick dann auf **Preview items** (Einträge in der Vorschau ansehen). Kreuze die gewünschten Einträge an und klick auf **Import N items** (N Einträge importieren). Schalte **Replace current wardrobe** (aktuelle Garderobe ersetzen) ein, um deine Einträge zu ersetzen, statt die neuen dahinter anzufügen.

Einträge über der Grenze von 100 werden ausgelassen. Klick auf **Speichern**, um die importierten Einträge zu behalten.

## Wie die Garderobe verwendet wird

Dieser Abschnitt erklärt, wie die einzelnen Teile von Marinara einen getragenen Eintrag verwenden.

### Der Erzähler

In einem Chat, in dem etwas getragen wird, endet der Prompt nach dem Chatverlauf mit einem kurzen Hinweis `<current_wardrobe>`. Er nennt für die Charaktere und die Persona jede getragene Verwandlung und jedes Outfit in einer kurzen Zeile mit der Kurzbeschreibung oder, falls keine vorhanden ist, dem Anfang der Prosa (etwa `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`). Er erklärt, dass eine Gestalt das Aussehen des Charakters ändert und ein Outfit die darin beschriebene Kleidung ersetzt. Die vollständige Beschreibung bleibt im Aussehen. Als Nächstes folgen die durch Schlüsselwort-Tags erwähnten Einträge. Ein Chat, in dem nichts getragen wird und kein Schlüsselwort passt, erhält den Hinweis nicht.

Um den Hinweis in Roleplay an eine andere Stelle zu setzen, füge deinem [Preset](../prompts/presets.md) einen Marker **Current wardrobe** (aktuelle Garderobe) hinzu und zieh ihn dorthin. Blende den Marker aus, um den Hinweis wegzulassen. Presets können das Outfit mit `{{outfit}}` und `{{personaOutfit}}` auch einzeln platzieren. Sie sind leer, wenn nichts getragen wird. Das Aussehen enthält das Outfit bereits, daher brauchen die meisten Presets beide nicht.

### Bild-Prompts

- Verwendet die Karte **Bild-Tags**, folgen die angekreuzten Tags eines Outfits danach. Ohne angekreuzte Tags wird stattdessen seine Prosa ergänzt. Seine **Negative tags** werden denen der Karte hinzugefügt.
- Die angekreuzten Tags und negativen Tags einer Verwandlung ersetzen die der Karte. Ohne sie verwenden Bild-Prompts die Prosa der Verwandlung, nie die Tags der Karte. Eine Verwandlung ohne Prosa und ohne angekreuzte Tags behält die Tags der Karte bei.
- Die Szenenbeschreibung, einschließlich der Outfit-Zeile des Character Trackers, hat weiterhin Vorrang vor der Garderobe.

### Sprites

Solange ein Eintrag mit Sprite-Ordner getragen wird, zeigt der Chat die Sprites dieses Ordners. Er verwendet auch den gleichnamigen Ordner der anderen Art (Gesichtsausdrücke oder Ganzkörper). Auch die **Expression Engine** wählt daraus.

- Fehlt bei einem Outfit ein Gesichtsausdruck im Ordner, kommt er aus deinen nicht in Ordnern abgelegten Sprites oder sonst aus einem anderen Ordner.
- Eine Verwandlung zeigt nur Sprites ihres eigenen Ordners. Nur wenn der Ordner keine Ausdrucks-Sprites oder keine Ganzkörper-Sprites hat, verwendet Marinara deine anderen Sprites dieser Art.
- Werden eine Verwandlung und ein Outfit zugleich getragen, hat der Ordner der Verwandlung Vorrang. Ein gelöschter Ordner gilt als kein Ordner.
- Ein aus Sprites gebauter 2D-Avatar folgt demselben Ordner, und eine gespeicherte PNGTuber-Einrichtung zeigt für jedes Gesicht die Variante des Ordners, sofern vorhanden.

Solange ein Eintrag nicht getragen wird, verwendet die Expression Engine seinen Ordner nicht für einen einfachen Ausdrucksnamen: Ein einfaches `neutral` zeigt dein nicht in einem Ordner abgelegtes `neutral`, nicht das `neutral_white` des Outfits. Die Engine sieht diese Sprites weiterhin und kann eines über seinen vollständigen Namen wählen. Ein Gesichtsausdruck, den nur dieser Ordner hat, wird ebenfalls weiterhin verwendet. Ordner, mit denen kein Eintrag verknüpft ist, funktionieren wie bisher.

Unter **Bilder → Sprites** zeigt ein verknüpfter Ordner eine Kennzeichnung wie **Outfit · White Raven**. Klick darauf, um den Eintrag in der Garderobe zu öffnen. Im Eintrag öffnet **White Raven unter Sprites anzeigen** unter der Ordnerauswahl den Ordner.

<a id="reference-pictures"></a>

### Referenzbilder

Bei eingeschaltetem **Avatar-Referenzen senden** senden Illustrator, Selfies und Clips (außer Clips, die mit dem Avatar beginnen) die Referenzbilder eines getragenen Outfits nach dem Avatar oder Charakterbogen. Bei einer getragenen Verwandlung senden sie deren erstes Referenzbild anstelle des Avatars oder Charakterbogens. Ein Bild mit ausgeschaltetem **Reference for image generation** wird nie gesendet.

- Für Illustrator richten sie sich nach **Referenzbilder senden an**, damit auch sein Prompt-Schreiber sie sehen kann. Siehe [Illustrator](../media/illustrator-agent.md). Selfies senden sie immer wie den Avatar an das Bildmodell.
- Das eigene Bild jedes Charakters wird zuerst gesendet. Outfit-Bilder nutzen die verbleibenden Referenzplätze.
- Ein Bilddienst, der das Bild aus seiner ersten Referenz erstellt, etwa Arli AI, bekommt nur das erste Referenzbild einer Verwandlung.
- Ein Clip, dessen erstes Bild der Avatar ist, sendet keine Garderobenbilder: Er beginnt mit dem Avatar oder, falls keiner vorhanden ist, mit einem Sprite.
- Beim Neugenerieren eines Bildes werden dieselben Bilder erneut gesendet, sofern die dabei verwendete Verbindung sie annimmt. Eine Verbindung, die mit ihrer ersten Referenz beginnt, erhält nur die Verwandlungsbilder.
- Exportierte Karten enthalten die Bilder.
- Kreuze bei NovelAI V5 unter einem Outfit-Bild **Nur das Outfit** an, wenn jemand anderes die Kleidung darauf trägt: NovelAI übernimmt dann die Kleidung, nicht das Gesicht dieser Person. Siehe [Bildanbieter](../media/image-providers.md).

Bei ausgeschaltetem **Avatar-Referenzen senden** werden keine Garderobenbilder gesendet. Ein Charakterbogen mit eingeschaltetem **Use as reference for illustrations** (als Referenz für Illustrationen verwenden) geht weiterhin an Illustrationen und Selfies, außer solange eine Verwandlung mit Referenzbild getragen wird, denn der Bogen würde das falsche Aussehen zeigen.

## Verwandte Anleitungen

- [Charaktere erstellen und bearbeiten](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Charakter-Sprites](sprites.md)
- [Chat-Einstellungen](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
