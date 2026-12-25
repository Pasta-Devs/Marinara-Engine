# Charaktere anlegen und bearbeiten

Eine Charakterkarte ist die Datei, die einen KI-Charakter definiert: wer er ist, wie er spricht, wie er aussieht und wie ein Chat mit ihm beginnt. Du schreibst sie im Character Editor. Die KI liest die Kartenfelder bei jeder Antwort mit, deshalb ergeben klare, konkrete Formulierungen einen stimmigeren Charakter.

## Einen Charakter anlegen

1. Klick in der oberen Navigationsleiste auf **Characters** (Charaktere). Siehst du den Eintrag nicht, öffne zuerst **More** (Mehr).
2. Klick auf **New** (Neu, das Plus-Symbol). Das Fenster **Create Character** (Charakter erstellen) öffnet sich.
3. Gib in **Name \*** einen Namen ein. Ein Name ist Pflicht.
4. Klick auf den runden Avatar-Kreis, um ein Bild hinzuzufügen. Dieser Schritt ist optional.
5. Klick auf **Create** (Anlegen).

Die Karte wird mit leeren Feldern gespeichert, und der Character Editor öffnet sich.

6. Öffne den Tab **Card** und schreib die **Description**: wer der Charakter ist. Füg unter **Dialogue & Greetings** eine **First Message** hinzu – damit beginnt ein Roleplay-Chat.
7. Klick in der Kopfzeile auf **Save** (Speichern).

Wenn du bereits eine Kartendatei hast, klick stattdessen auf **Import** (Importieren). Siehe [Charakterkarten importieren und exportieren](import-export.md).

### Einen Chat mit deinem Charakter starten

Wähl den Charakter aus, wenn du einen Chat startest. Siehe [Roleplay Mode: Erste Schritte](../roleplay/getting-started.md) oder [Conversation Mode: Erste Schritte](../conversation/getting-started.md).

## Der Character Editor im Überblick

Der Character Editor ersetzt den Chatbereich durch einen seitenfüllenden Arbeitsbereich. Auf einem breiten Bildschirm bilden die Tabs eine Schaltflächenreihe in der Kopfzeile. Bei einigen mittleren Bildschirmbreiten zeigen die Schaltflächen nur ihre Symbole. Zeige mit dem Mauszeiger auf eine Schaltfläche, um ihren Namen zu sehen. Auf einem schmalen Bildschirm findest du sie in einem Menü unter dem Namen. Die Tabs lauten der Reihe nach **Metadata**, **Card**, **Player Setup**, **Convo**, **Lorebook**, **Images** (Bilder), **Colors**, **Voice**, **Stats** und **Advanced**. Jeder Tab springt zu seinem Abschnitt in einem langen Formular, du kannst also auch einfach scrollen.

Die Kopfzeile enthält die Elemente, die du am häufigsten brauchst:

- Den Pfeil **Back** (Zurück), die Avatar-Kachel, ein Namensfeld und ein Feld für Titel oder Kommentar, gedacht für eine kurze Kennzeichnung wie `Modern AU version`. Eine Zeile darunter zeigt Ersteller und Version.
- **Save**. Die Schaltfläche ist inaktiv, bis du etwas änderst. Während sie arbeitet, zeigt sie **Uploading…** (ein Avatar wird hochgeladen), **Embedding…** (ein Lorebook wird der Karte hinzugefügt) oder **Saving…**.
- Den Stern **Favorite** (Favorit).
- Das Menü **…** (**More actions**, Weitere Aktionen) mit:
  - **Ask Professor Mari** (Professor Mari fragen). Damit fragst du Professor Mari zu dieser Karte.
  - **Export character** (Charakter exportieren). Siehe [Charakterkarten importieren und exportieren](import-export.md).
  - **Move to Personas** (zu den Personas verschieben) legt dieselbe Karte bei deinen Personas ab. Siehe [Eine Karte zwischen Characters und Personas verschieben](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona** (Charakter als Persona importieren), das diese Karte in eine neue Persona kopiert. Siehe [Personas](personas.md).
  - **Duplicate character** (Charakter duplizieren).
  - **Delete character** (Charakter löschen).

Beim Verlassen des Editors werden deine Änderungen zuerst gespeichert. Schlägt das Speichern fehl, bleibt der Editor mit deinem Entwurf geöffnet, damit du es erneut versuchen kannst.

Tabs mit eigener Anleitung:

| Tab | Anleitung |
| --- | --- |
| **Player Setup** | [Player Setup](interactive-onboarding.md) |
| **Convo** | [Conversation-Mode-Profile](../conversation/profiles.md) |
| **Lorebook** | [Lorebooks mit Charakteren und Personas verknüpfen](../lorebooks/linking-to-characters.md) |
| **Images** | [Charakter-Sprites](sprites.md) und [Galerien für Charaktere und Personas](galleries.md). Siehe [Tab „Images“](#images-tab). |
| **Colors** und **Stats** | [Charakterfarben und Roleplay-Werte](colors-and-stats.md) |

Die Abschnitte unten behandeln **Metadata**, **Card**, **Images**, **Voice** und **Advanced**, dazu Avatare und den Versionsverlauf.


<a id="images-tab"></a>

## Tab „Images“

Der Tab **Images** (Bilder) bündelt alles, was das Aussehen eines Charakters auf Bildern bestimmt. Mit den Schaltflächen oben springst du zum jeweiligen Abschnitt:

- **Character Sheet** (Charakterbogen): ein Referenzbild des Charakters. Klick auf **Manage** (Verwalten), um eins zu erstellen, hochzuladen oder auszuwählen. Schalte **Use as reference image** (als Referenzbild verwenden) ein, damit Marinara es bei der Bildgenerierung dem Avatar vorzieht. Siehe [Charakterbogen](sprites.md#character-sheet).
- **Selfie instructions** (Selfie-Anweisungen): optionale Vorgaben für die Conversation-Selfies dieses Charakters, etwa zum Kamerastil oder zum Gesichtsausdruck. Noodle und Slurp können sie ebenfalls nutzen, wenn du das in ihren Einstellungen einschaltest. Siehe [Selfies](../conversation/selfies.md).
- **Sprites**: Gesichtsausdrücke, Ganzkörper-Sprites und Anrufclips. Siehe [Charakter-Sprites](sprites.md).
- **Gallery** (Galerie): Bilder und Videos, die beim Charakter gespeichert sind. Siehe [Galerien für Charaktere und Personas](galleries.md).

Bei Personas hat der Tab **Images** dieselben Abschnitte, bis auf **Selfie instructions**.

<a id="metadata-tab"></a>

## Tab „Metadata“

Der Tab **Metadata** enthält Angaben zu Identität und Organisation. Sie helfen dir, eine Karte zu sortieren, zu teilen und nachzuverfolgen. Die meisten gehen nicht an die KI.

- **Character ID**. Schreibgeschützt. Sie erscheint, sobald die Karte gespeichert ist. Mit **Copy** kopierst du sie.
- **Name**. Der angezeigte Name. In Prompts steht er als `{{char}}`, ein Platzhalter, den Marinara durch den Namen des Charakters ersetzt.
- **Andere Namen**. Spitznamen, vollständige Namen oder Titel, unter denen der Charakter auch bekannt ist, etwa `Clark Kent, Kal-El, Mr. Kent`. Trenn mehrere Namen mit Kommas und drück <kbd>Enter</kbd> oder klick auf **Hinzufügen**. In Roleplay-Chats können sie in der Namensfarbe erscheinen, und der Character Tracker verknüpft einen Charakter, den er unter einem dieser Namen verfolgt, mit der Karte. Siehe [Charakterfarben](colors-and-stats.md#the-three-colors).
- **Creator**. Wer die Karte erstellt hat – für die Namensnennung, wenn du sie teilst.
- **Version**. Eine Versionsnummer, die du selbst festlegst, etwa `1.0`. Der Schalter **Automatic versioning** (automatische Versionierung) daneben behält frühere Versionen und erhöht diese Nummer, wenn sich die Karte ändert. Der Versionsverlauf speichert nur Momentaufnahmen, solange dieser Schalter an ist.
- **Talkativeness**. Ein Schieberegler von 0 bis 100 Prozent. Er legt fest, wie oft dieser Charakter in Gruppenchats spricht. Der Standard sind 50 Prozent.
- **Tags**. Gib Tags (Schlagwörter) in das Feld zum Hinzufügen ein und drück <kbd>Enter</kbd> oder klick auf **Add**. Mehrere Tags trennst du mit Kommas. Das Feld schlägt Tags vor, die deine Bibliothek bereits nutzt, die meistgenutzten zuerst. Ein einzelnes Tag entfernst du über sein X, alle zusammen über **Remove All**.
- **Creator Notes**. Private Notizen, die nie an die KI gehen.

**Split description into fields** (Beschreibung in Felder aufteilen) ist eine Schaltfläche unter **Version**. Sie verschiebt gekennzeichneten Text (Persönlichkeit, Aussehen, Vorgeschichte, Szenario, Regeln, Beispieldialog) aus **Description** in eigene Felder. Zuerst siehst du eine kurze Zusammenfassung. Übernimmst du sie, wird die Karte als neue Version gespeichert. Die Schaltfläche ist inaktiv, solange **Description** leer ist.

Das Panel **Version history** (Versionsverlauf) liegt ebenfalls auf diesem Tab. Siehe [Versionsverlauf](#version-history).

<a id="card-tab"></a>

## Tab „Card“

Der Tab **Card** ist der zentrale Schreibbereich. Über die Sprunglinks oben erreichst du jeden Abschnitt, und jedes Feld hat einen laufend aktualisierten Zeichenzähler.

| Feld | Was du schreibst | Geht an die KI |
| --- | --- | --- |
| **Summary** | Ein kurzer Überblick für deine Bibliothek und die Kartenvorschau. | Nein |
| **Description** | Identität und Rolle des Charakters im Allgemeinen. | In jedem Prompt |
| **Personality** | Temperament, Sprechgewohnheiten, Verhaltensmuster. | Ja |
| **Backstory** | Vorgeschichte, Herkunft, wichtige Beziehungen. | Ja |
| **Appearance** | Aussehen, Kleidung, optische Details. Dient außerdem als Grundlage für einen KI-Avatar-Prompt. | Ja |
| **Scenario** | Der Standardrahmen für neue Chats mit diesem Charakter. | Ja |
| **Public Face** (Öffentliches Profil) | Die Karte ohne private Angaben. | Nur wenn ein Makro oder eine Einstellung es anfordert |

**Public Face** beschreibt, was andere über den Charakter sehen oder wissen können: Aussehen, Auftreten, Rolle, Ruf und Beziehungen, die kein Geheimnis sind. Lass Geheimnisse, Gedanken, private Vorgeschichte und Anweisungen zum Spielen des Charakters weg. Das Feld wird nie als Teil der Charakterkarte gesendet. Ein Prompt liest es nur dort, wo du das Makro `{{publicFace}}` einfügst, bei deiner Persona `{{personaPublicFace}}`. Siehe [Prompt-Makros](../prompts/macros.md#identity-character-and-persona-macros). In einem Individual-Gruppenchat in Roleplay sendet **Others' Public Faces** das Feld bei den Zügen der anderen Charaktere mit. Siehe [Weitere Individual-Einstellungen](../chats/group-chats.md#more-individual-settings). Ist die Quelle **Characters** oder **Persona** eines Agenten auf **Public Face** gestellt, liest er es anstelle der Karte. Siehe [Weitere Einstellungen](../agents/custom-agents.md#other-settings). Ist **Send Public Faces** an, liest Impersonate in Roleplay das Feld anstelle der Karte. Siehe [Impersonate-Einstellungen](../chats/guided-and-impersonate.md#the-impersonate-settings). Bei deiner Persona sendet **Send Public Face** (Öffentliches Profil senden) in einem Roleplay-Chat das Feld anstelle der restlichen Persona-Karte. Siehe [Nur dein Public Face senden](choosing-your-persona.md#send-only-your-public-face).

**Aussehen** hat zwei Tabs: **Prosa** und **Bild-Tags**. **Prosa** enthält den eigentlichen Aussehenstext. **Bild-Tags** enthält kurze Tags für Bild-Prompts, etwa ein LoRA-Triggerwort (ein Schlüsselwort, das einen eigenen Bildstil aktiviert). Wenn du Tags eingibst, wird **Für Bild-Prompts verwenden** angehakt. Ein Punkt am Tab zeigt, dass sie verwendet werden. Solange das Kästchen angehakt ist und Tags eingetragen sind, nutzen Bild-Prompts diese genau wie geschrieben; die Prosa bleibt als Hintergrundinformation erhalten. Nimm den Haken heraus, um die Tags zu behalten, ohne sie zu verwenden: Bild-Prompts greifen dann auf **Prosa** zurück. Auch ein KI-Avatar-Prompt wird aus den Tags vorbereitet. Der Erzähler sieht immer den Text unter **Prosa**. Der Tab **Bilder** verlinkt über **Zu „Aussehen“** hierher. Der Tab hat einen eigenen Zauberstab. Siehe [Bild-Tags mit dem Zauberstab erstellen](#image-tags-from-the-wand).

Unter den Tags führt **Negative tags** auf, womit der Charakter nie gezeichnet werden darf, etwa `bangs` bei einem Charakter, dessen langes Haar auf Bildern ständig einen Pony bekommt. Sie teilen sich **Für Bild-Prompts verwenden**: Auch das Eintippen hakt es an. Sind die Tags darüber leer, verwenden Bild-Prompts weiterhin die **Prosa**, dazu die negativen Tags. Wohin sie gehen, hängt vom Bild ab:

- **NovelAI mit seinen Figuren-Prompts**: in den eigenen negativen Prompt dieses Charakters, sodass die anderen Charaktere ihren Pony behalten.
- **Nur dieser Charakter im Bild** (eine Illustration, ein Selfie, ein Avatar, ein Tracker-Porträt): in den negativen Prompt des Bildes.
- **Mehrere Charaktere bei einem anderen Bildmodell**: nicht in den gemeinsamen negativen Prompt, der alle treffen würde. Der Illustrator hält diese Merkmale trotzdem aus dem Bild heraus.

Für den Illustrator gelten sie gemäß **Attach Card Appearance**. Siehe [Illustrator-Agent](../media/illustrator-agent.md).

Der Abschnitt **Dialogue & Greetings** legt fest, wie ein Chat beginnt und wie der Charakter klingt:

- **First Message**. Die Eröffnungsnachricht eines neuen Roleplay-Chats. Conversation- und Game-Chats beginnen ohne Begrüßung.
- **Alternate Greetings**. Zusätzliche Eröffnungsnachrichten. Beim Start eines Roleplay-Chats kannst du auswählen, welche davon zum Einsatz kommt. Mit den Steuerelementen nach oben und unten sortierst du sie um, mit dem X entfernst du eine.
- **Example Dialogue**. Beispielwechsel, die die Stimme des Charakters vermitteln. Trenn die Wechsel mit `<START>` und verwende `{{user}}` und `{{char}}` als Platzhalter.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Begrüßungen und Beispielnachrichten können Bilder aus der Galerie des Charakters anzeigen. Siehe [Ein Galeriebild in Nachrichten und Begrüßungen wiederverwenden](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Zeigen Begrüßungen Bilder von anderen Websites, legt **Save images locally** (Bilder lokal speichern) eine Kopie in der Galerie ab. Siehe [Webbilder aus Begrüßungen speichern](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

### Ein Kartenfeld mit dem Zauberstab schreiben

Über **Zusammenfassung**, **Beschreibung**, **Persönlichkeit**, **Hintergrundgeschichte**, **Aussehen** (in beiden Tabs), **Szenario**, **Public Face**, **Beispieldialog**, **Erste Nachricht** und jedem Feld **Alternative Begrüßung** gibt es eine Schaltfläche mit einem Zauberstab-Symbol. Ihr Tooltip nennt das Feld, das sie schreibt.

Bevor du anfängst: Richte eine funktionierende Textverbindung ein. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

1. Schreib Ideen, die erhalten bleiben sollen, in das Feld, etwa `smart, scientist, handsome`, oder lass es leer.
2. Füll andere Kartenfelder aus, die die KI als Referenz nutzen soll. Du musst vorher nicht speichern.
3. Klick auf den Zauberstab des Feldes. Marinara fordert 100–300 Wörter für dieses Feld an und nutzt deinen Text als Ausgangspunkt. Für Beispieldialog werden beispielhafte Dialogwechsel angefordert. **Erste Nachricht** und jede **Alternative Begrüßung** fordern eine einzelne Eröffnungsnachricht an, die deine Antwort offenlässt. Für **Public Face** gibt es keine Wortvorgabe: Der Zauberstab schreibt den Rest der Karte ohne die privaten Teile um, sodass die Länge deiner Karte folgt. Im Tab **Bild-Tags** unter **Aussehen** wandelt der Zauberstab das Aussehen der Karte stattdessen in eine Zeile mit Bild-Tags um. Siehe [Bild-Tags mit dem Zauberstab erstellen](#image-tags-from-the-wand).
4. Bearbeite das Ergebnis und klick dann auf **Save**.

Der Zauberstab verwendet deine Standard-Textverbindung für Agenten oder, falls es keine gibt, deine Standard-Textverbindung. Eine eingerichtete Ausweichverbindung für Agenten gilt weiterhin.

Der Zauberstab ersetzt nur das gewählte Feld in deinem ungespeicherten Entwurf. Schlägt die Generierung fehl, bleibt dein Text erhalten. Bearbeitest du das Feld während des Wartens oder wechselst zu einer anderen Karte, überschreibt ein verspätetes Ergebnis deine Arbeit nicht. Für den Zauberstab brauchst du Professor Mari nicht.

<a id="image-tags-from-the-wand"></a>

#### Bild-Tags mit dem Zauberstab erstellen

Der Zauberstab im Tab **Bild-Tags** unter **Aussehen** schreibt die Tags anhand des Aussehenstexts deiner Karte, vor allem des Feldes **Aussehen** selbst. Er hakt **Für Bild-Prompts verwenden** an.

- Bereits eingetragene Tags, die dein Aussehenstext nicht erklärt, etwa ein LoRA-Triggerwort, bleiben genau wie geschrieben am Anfang der Zeile stehen.
- Danach kommen die neuen Tags: `1girl`, `1boy` oder `1other`, dann dauerhafte Merkmale: Körper, Haare, Augen, Haut, Gesicht und besondere Kennzeichen. Bleiben keine Tags erhalten, beginnt die Zeile mit `1girl`, `1boy` oder `1other`.
- Die neuen Tags sind auf Englisch, kleingeschrieben und durch Kommas getrennt, in dem Stil, den Bildmodelle von Danbooru kennen (einer Anime-Bildseite, deren Tags viele Modelle gelernt haben).
- Die neuen Tags verwenden nur Merkmale, die deine Karte nennt. Kleidung, Gesichtsausdrücke, Posen und Orte bleiben weg, weil sie sich von Szene zu Szene ändern.

Die Tags stammen vom Modell, nicht aus einer Liste echter Danbooru-Tags. Ein Tag kann deshalb so formuliert sein, dass dein Bildmodell ihn nicht kennt. Prüf die Zeile und bearbeite sie vor dem Speichern.

## Einen Avatar hinzufügen

Ein Avatar ist das Bild, das im Chat und in deiner Bibliothek für den Charakter erscheint.

### Ein Bild hochladen

1. Klick auf die Avatar-Kachel in der Kopfzeile des Editors.
2. Wähl eine Bilddatei aus. Das neue Bild erscheint sofort.

Sobald ein Charakter einen Avatar hat, erscheint auf dem Tab **Metadata** ein Zuschneidewerkzeug für den Avatar. Damit verschiebst oder zoomst du das Bild innerhalb seines Kreises oder entfernst den Avatar.

### Einen Avatar per KI generieren

Bevor du anfängst: Füg eine Verbindung zur Bildgenerierung hinzu. Die Schaltfläche für den KI-Avatar erscheint nur, wenn du eine hast. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

1. Zeig mit der Maus auf die Avatar-Kachel und klick auf die Zauberstab-Schaltfläche. Das Fenster **Generate Character Avatar** öffnet sich.
2. Wähl eine **Image Generation Connection** (Verbindung zur Bildgenerierung).
3. Prüfe oder bearbeite den **Avatar-Prompt**. Er startet mit den **Bild-Tags** unter **Aussehen**, wenn **Für Bild-Prompts verwenden** angehakt ist und sie ausgefüllt sind. Andernfalls nutzt er **Aussehen**, dann **Beschreibung**, dann **Persönlichkeit** – das erste Feld, das Text enthält.
4. Hat die Karte bereits einen Avatar, kannst du **Use current avatar as a reference** ankreuzen.
5. Klick auf **Generate**. Für einen weiteren Versuch klick auf **Regenerate**.
6. Gefällt dir das Ergebnis, klick auf **Use Avatar**.

Die Bildgröße stammt aus der Bildgröße **Portraits** in den Einstellungen zur Bildgenerierung. Standardmäßig sind das 1024 mal 1024. Ist **Expose media prompts before sending** an, erscheint vor jeder Anfrage ein Prüfschritt für den Prompt.

## Tab „Voice“

Der Tab **Voice** (Stimme) legt fest, wie der Charakter klingt, wenn Text to Speech (Sprachausgabe) ihn vorliest.

- **Voice**. Die Stimme für diesen Charakter. Eine Änderung wird sofort gespeichert, ohne **Save**. Es ist dieselbe Einstellung wie in der Zeile dieses Charakters in den Einstellungen der Aufgabe **Voice** unter **Connections**. Lass das Feld leer, um die Standardstimme zu verwenden. Hat eine Karte mit passendem Namen eine Stimme – etwa das Original einer AU-Kopie –, nennt das leere Feld diese Stimme, denn diese Karte verwendet sie ebenfalls.
- **Preview** (Vorschau). Spielt eine kurze Zeile mit dieser Stimme ab. Die Zeile nennt den Namen des Charakters oder, falls einer eingetragen ist, den **Phonetic name**.
- **Phonetic name**. Eine optionale Schreibweise, die nur die Aussprache korrigiert. Sie gehört zur Karte, klick also auf **Save**, um sie zu behalten.

Ist Text to Speech aus oder teilen sich alle Charaktere eine Stimme, ersetzt ein kurzer Hinweis das Feld **Voice**. Bei einer gemeinsamen Stimme bietet der Hinweis **Use a voice per character** (eigene Stimme pro Charakter verwenden) an. **Open Text to Speech settings** (Text-to-Speech-Einstellungen öffnen) öffnet die Einstellungen der Aufgabe **Voice** unter **Connections**. Siehe [Text to Speech (TTS) einrichten](../media/tts-setup.md).

## Tab „Advanced“

Der Tab **Advanced** enthält Prompt-Steuerungen. Für einen normalen Charakter lässt du sie leer. Sie gelten in den Modi Conversation, Roleplay und Game. Ein Conversation- oder Game-Preset ändert den umgebenden Prompt, schaltet die Post-History Instructions oder den Depth Prompt des Charakters aber nicht ab.

- **System Prompt**. Charakterspezifische Anweisungen, die über den Charakterblock des aktiven Presets, den Conversation-Charakterkontext oder die Game-Charakterkarte hinzukommen. Den Haupt-System-Prompt des Chats ersetzt er nicht.
- **Post-History Instructions**. Text, der nach dem Chatverlauf steht, direkt bevor die KI schreibt, etwa „Stay in character“.
- **Depth Prompt**. Text, der in den Chatverlauf eingefügt wird. **Depth** gibt an, wie viele Nachrichten weit zurück: 0 liegt direkt hinter der neuesten Nachricht. Der Standard ist 4. **Role** ist **System**, **User** oder **Assistant**. Der Standard ist System.

Der Abschnitt **Regex Scripts** enthält Suchen-und-Ersetzen-Skripte für genau diesen einen Charakter. Siehe [Regex-Skripte](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Ein alternatives Feld in ausgewählten Chats verwenden

Ein alternatives Feld gibt demselben Charakter in ausgewählten Chats eine andere Beschreibung, ein anderes Aussehen, eine andere Vorgeschichte oder ein anderes Detail, während alle übrigen Chats beim Original bleiben. Unter jedem der acht Kartenfelder steht **Add Alternative Field** (alternatives Feld hinzufügen).

1. Klick unter dem Feld, das du abwandeln willst, auf **Add Alternative Field**. Marinara kopiert den Text des Felds in eine neue Alternative.
2. Optional: Klick auf ihren Titel, etwa **Backstory alternative 1** (Hintergrundgeschichte – Alternative 1), und gib einen Namen wie `Young` ein. Namen dürfen bis zu 60 Zeichen lang sein. Lässt du den Namen leer, bleibt der nummerierte Titel.
3. Bearbeite die Alternative. Sie hat einen eigenen Zauberstab, der den Text der Alternative als Ausgangsdetails nimmt und das Originalfeld nicht ändert.
4. Öffne **Active in 0 chats** (in 0 Chats aktiv) und kreuz die Chats an, die sie verwenden sollen. Aufgelistet werden nur Chats, in denen dieser Charakter vorkommt.
5. Klick auf **Save**.

Du kannst auch direkt im Chat wählen. Öffne **Chat Settings** (Chat-Einstellungen) und klapp **Card Field Alternatives** (Alternativen für Kartenfelder) auf. Dort stehen die Persona des Chats und jeder Charakter im Chat, der Alternativen hat, mit einem Menü pro Feld. Wähl **Original** oder eine Alternative über ihren Namen. Die Karte wird sofort gespeichert, und die Auswahl gilt ab der nächsten Antwort. Gibt es im Chat keine Alternativen, ist der Abschnitt ausgeblendet.

Regeln:

- Ein Chat kann pro Feld nur eine Alternative verwenden. Kreuzt du einen Chat in einer anderen Alternative an oder wählst du in Chat Settings eine andere, wandert er dorthin.
- Ohne angekreuzte Chats bleibt die Alternative für später inaktiv.
- Eine leere Alternative leert das Feld in ihren Chats.
- Eine Alternative für **Aussehen** hat eigene Tabs **Prosa** und **Bild-Tags**, mit eigenen **Negative tags**. In ihren Chats ersetzen ihre Tags und negativen Tags die der Karte. Sind ihre Tags leer oder nicht angehakt, verwenden Bild-Prompts die Prosa der Alternative, niemals die Tags der Karte. Eine neue Alternative kopiert auch die Tags der Karte. Ihr Tab **Bild-Tags** hat einen eigenen Zauberstab, der die Prosa und Tags der Alternative liest.
- Chatspezifische Überschreibungen für Szenario und Bildaussehen haben weiterhin Vorrang.
- Alternativen für **Summary** bleiben Metadaten und gehen nicht an die KI.
- Verlässt der Charakter einen Chat, pausiert die Zuordnung und wird wieder aktiv, wenn du den Charakter erneut hinzufügst.
- Kartenexport, Import, Duplizieren und die Umwandlung zwischen Charakteren und Personas behalten den alternativen Text, entfernen aber die Häkchen bei den Chats. Backups des gesamten Profils behalten die Häkchen.

Zum Entfernen einer Alternative klick auf ihren Papierkorb, bestätige mit **Delete** (Löschen) und klick dann auf **Save**. Ihre Chats verwenden danach wieder das Originalfeld. Das Originalfeld wird mit einer Alternative nie gelöscht.

<a id="dress-a-character-with-the-wardrobe"></a>

## Einen Charakter mit der Wardrobe einkleiden

Die **Wardrobe** (Garderobe) liegt auf dem Tab **Card** direkt unter **Appearance**. Sie enthält Erscheinungsbilder, die ein Chat anlegen kann, ohne das gesamte Aussehen zu kopieren:

- Ein **Outfit** ergänzt das Aussehen. In Chats, die es tragen, liest die KI nach dem Aussehen `Outfit (name): …`.
- Eine **Verwandlung** ersetzt das Aussehen, etwa eine Werwolfgestalt, eine verstärkte Form oder eine Verkleidung. Die KI liest statt des Aussehens `Form (name): …`, und das Standard-Outfit wird dabei abgelegt. Ein im Chat gewähltes Outfit kann weiterhin darüber getragen werden.

Ein Eintrag ohne Prosa zählt trotzdem. Die KI liest stattdessen seine Kurzbeschreibung oder, wenn es keine gibt, seine angehakten Bild-Tags, etwa `Outfit (Pyjamas): striped flannel pyjamas`. Gibt es auch die nicht, liest sie `Current outfit: name`. Eine Verwandlung ohne Prosa ersetzt das Aussehen nicht: Aussehen und Standard-Outfit der Karte bleiben erhalten, und die Zeile der Verwandlung folgt danach. Ein Erscheinungsbild, das nur aus einem Namen und einem Sprite-Ordner besteht, geht also nicht verloren.

Nichts ändert sich, bis ein Chat einen Eintrag auswählt. Das normale Spiel bleibt also gleich. Die einzige Ausnahme ist ein **Standard-Outfit**, siehe unten.

1. Klick auf **Add outfit** (Outfit hinzufügen) oder **Add transformation** (Verwandlung hinzufügen).
2. Optional: Klick auf seinen Titel, etwa **Outfit 1**, und gib einen Namen wie `Pyjamas` ein. Namen dürfen bis zu 60 Zeichen haben.
3. Optional: Gib unter **Description** eine einzeilige Kurzbeschreibung mit bis zu 120 Zeichen ein, etwa `white terry bathrobe`. Sie steht in **Chat Settings › Wardrobe** unter dem Menü des Eintrags, und der Character Tracker liest sie, um den Eintrag auszuwählen. Die Geschichte sieht sie in der kurzen Erinnerung `<current_wardrobe>`, solange der Eintrag getragen wird oder ein Schlüsselwort-Tag auf ihn hinweist (siehe **Schlüsselwort-Tags** unten).
4. Schreib auf dem Tab **Prose** (Prosa), wie der Eintrag aussieht, oder notier ein paar Stichwörter und lass ihn vom Zauberstab fertigstellen (siehe **Einen Eintrag mit dem Zauberstab fertigstellen** unten). Du kannst jederzeit zwischen **Outfit** und **Transformation** (Verwandlung) wechseln. Das **?** neben dem Schalter erklärt beides.
5. Optional: Öffne **Image tags** (Bild-Tags) und ergänze Tags und **Negative tags** für Bild-Prompts, wie beim Aussehen.
6. Optional: Wähl unter **Sprites** einen Sprite-Ordner, etwa `Pyjamas`. Das Menü listet Ordner für Gesichtsausdrücke und Ganzkörper-Sprites. Ein Ordner für Gesichter und ein Ganzkörper-Ordner mit demselben Namen bilden eine Auswahl. Ein Ordner mit nur einer Art ist entsprechend gekennzeichnet, etwa `Beach (full-body only)`. Ordner legst du auf dem Tab **Images** unter **Sprites** an.
7. Optional: Öffne **Images** und klick auf **Add image** (Bild hinzufügen), um bis zu vier Bilder des Erscheinungsbilds mit je einer Bildunterschrift hinzuzufügen. Mit **Generate with AI** (Mit KI generieren) lässt du eines zeichnen (siehe **Ein Bild eines Eintrags generieren** unten).
8. Optional: Gib unter **Tags** Bezeichnungen wie `date, sportswear` ein und drück Enter oder klick auf **Add**. Die Liste unter dem Feld schlägt Tags aus den anderen Einträgen der Karte vor. Klick auf ein Tag, um es zu einem **Schlüsselwort** zu machen: Es leuchtet und zeigt einen Schlüssel. Siehe **Schlüsselwort-Tags** unten.
9. Optional, nur bei Outfits: Klick auf den Stern neben der Schaltfläche zum Löschen, um es zum **Standard-Outfit** der Karte zu machen. Nur ein Outfit kann der Standard sein; markierst du ein anderes mit dem Stern, wechselt der Standard.
10. Klick auf **Save**.

**Einen Eintrag mit dem Zauberstab fertigstellen**: Der Zauberstab am Ende der Zeile mit **Prose** und **Image tags** eines offenen Eintrags überarbeitet diesen Eintrag. Er legt keinen neuen an. Leg einen Eintrag an, notier etwa den Namen `outfit a for beach` und eine Zeile Prosa und klick dann auf den Zauberstab. Unter **Prose** schreibt er den Namen, die **Description** und die Prosa aus den bisherigen Angaben zum Eintrag. Als Vorlage dienen **Description** und **Appearance** der Karte. Bei einem Outfit beschreibt er nur, was der Charakter trägt und bei sich hat. Bei einer Verwandlung beschreibt er das gesamte veränderte Aussehen. Ein fertig formulierter Name wie `Beach bikini set` bleibt erhalten. Einen vorläufigen Namen ersetzt der Zauberstab. Unter **Image tags** schreibt er die Tags des Eintrags. Bei einem Outfit sind das Tags für die Kleidung, da die Tags der Karte den Körper schon beschreiben. Bei einer Verwandlung sind es Tags für das gesamte Aussehen, die die Tags der Karte ersetzen. Vorhandene Tags, die aus dem Eintragstext nicht hervorgehen, etwa ein LoRA-Trigger, bleiben ganz vorn. **Negative tags** lässt der Zauberstab unverändert. Er verwendet dieselbe Verbindung wie der Zauberstab der Karte (siehe [Ein Kartenfeld mit dem Zauberstab schreiben](#write-a-card-field-with-the-wand)) und ändert nur deinen ungespeicherten Entwurf. Wenn du diese Felder bearbeitest, während der Vorgang läuft, oder zu einer anderen Karte wechselst, überschreibt ein verspätetes Ergebnis deine Arbeit nicht.

**Ein Bild eines Eintrags generieren**: Klick unter **Images** des Eintrags auf **Generate with AI**. Der Avatar-Generator öffnet sich mit einem Bildausschnitt von Kopf bis Fuß, damit das ganze Outfit zu sehen ist. Der Prompt entspricht dem, was ein Chat senden würde, in dem nur dieser Eintrag getragen wird: **Appearance** gefolgt vom Outfit oder nur die Verwandlung. Verwendet die Karte Bild-Tags, kommt der Prompt als Bild-Tags samt den zugehörigen negativen Tags. Der Generator bietet den Avatar der Karte als Referenz für die Ähnlichkeit an. Klick auf **Add to Pictures** (Zu Bildern hinzufügen), um das Ergebnis zu den Bildern des Eintrags hinzuzufügen. Dort kannst du eine Bildunterschrift eingeben oder **Avatar while worn** aktivieren.

**Das Standard-Outfit** trägt der Charakter in einem Chat, der kein Outfit auswählt, etwa seine übliche Kleidung. Es wirkt wie ein gewähltes Outfit: Die KI liest es nach dem Aussehen, und seine Bild-Tags, sein Sprite-Ordner und seine Referenzbilder gelten. Es hält sich aber im Hintergrund: Ein gewähltes Outfit wird der KI nach dem Chatverlauf noch einmal genannt, damit der Erzähler es nicht vergisst. Das Standard-Outfit nicht, damit die Geschichte die Kleidung frei ändern kann. Ein anderes Outfit im Chat ersetzt es; mit **Default (name)** kehrt es zurück. **None** (keine) legt das Outfit vollständig ab, auch das Standard-Outfit, sodass der Chat das Aussehen der Karte so liest, wie es geschrieben steht. Auch eine getragene Verwandlung mit Prosa legt das Standard-Outfit ab, denn sie bringt ihr eigenes Aussehen mit, bekleidet oder nicht. Das Menü listet das Standard-Outfit außerdem unter seinem eigenen Namen: Wählst du es dort, wird es als vollständiges Outfit samt Erinnerung getragen und bleibt unter jeder Verwandlung an.

**Schlüsselwort-Tags** weisen auf Outfits und Verwandlungen hin, die der Charakter besitzt, aber gerade nicht trägt, wenn die Geschichte in ihre Richtung geht. Nennt eine der letzten beiden Nachrichten ein Schlüsselwort (als ganzes Wort, unabhängig von Groß- und Kleinschreibung), listet die Notiz `<current_wardrobe>` diesen Eintrag mit seiner Kurzbeschreibung auf, etwa `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` oder `Forms Miyu can take that fit the scene, to use only if the story calls for one`. Sie listet pro Charakter und Zug höchstens drei Einträge. Treffen mehr zu, etwa mehrere Outfits mit `casual`, wechseln sie sich ab. Bereits getragene Einträge werden nie aufgelistet, und die Tags selbst erreichen die KI nie.

Um zu wählen, was ein Charakter in einem Chat trägt, öffne **Chat Settings** und klapp **Wardrobe** auf. Jeder Charakter und die Persona mit Garderobeneinträgen bekommen ein Menü **Outfit** und, wenn die Karte eine Verwandlung hat, ein Menü **Form** (Gestalt). Wähl **None**, um das Outfit abzulegen, oder **Original**, um die Verwandlung aufzuheben. Hat die Karte ein Standard-Outfit, bietet das Menü außerdem **Default (name)**. Das trägt ein Chat, bis du etwas anderes auswählst; dasselbe Outfit steht auch unter seinem Namen als vollständige Auswahl in der Liste. Solange eine Verwandlung mit Prosa gewählt ist, startet das Menü stattdessen bei **None**, weil die Verwandlung das Standard-Outfit ablegt, das sonst im Hintergrund gilt. Jedes Menü hebt nur seine eigene Auswahl auf. Die Karte gilt also wieder so, wie sie geschrieben steht, sobald beide Auswahlen aufgehoben sind. Die Auswahl wird im Chat gespeichert, nicht auf der Karte, und gilt ab der nächsten Antwort.

Der Character Tracker kann Outfit und Gestalt für dich ändern. Schalte in seinen Einstellungen unter **Wardrobe** die Option **Change outfits and forms from the story** (Outfits und Gestalten aus der Geschichte ändern) ein. Zieht ein Charakter in einer Antwort andere Kleidung an oder verwandelt er sich, wählt der Tracker das passende Outfit oder die passende Gestalt aus dessen Garderobe. Eine kurze Notiz nennt die Änderung. Er kann auch ein Outfit ablegen, wenn die Kleidung keinem Outfit entspricht (etwa ein Bademantel nach dem Duschen): Der Charakter trägt dann, was der Tracker in sein Feld **Outfit** schreibt, ebenfalls ohne Standard-Outfit. Nennt er das Standard-Outfit, wird es wieder im Hintergrund angelegt oder, über einer Verwandlung mit Prosa, ausdrücklich ausgewählt. Endet eine Verwandlung, kehrt die ursprüngliche Gestalt zurück. Für die Persona schaltest du dieselbe Einstellung in **Persona Stats** ein. Der Agent ändert dann Outfit und Gestalt der Persona auf dieselbe Weise. Ist die Persona zugleich einer der Chat-Charaktere, übernimmt das der Character Tracker. Passt ein Name zu keinem Eintrag, bleibt die Auswahl unverändert. Sperr im Tracker das Feld **Outfit** eines Charakters, um dessen Outfit beizubehalten, oder das Feld **Appearance**, um dessen Gestalt beizubehalten. Der Erzähler sieht das neue Outfit ab der nächsten Antwort. Ein Swipe oder eine neu generierte Antwort macht die Änderung nicht rückgängig. Wähl das Outfit in **Wardrobe** erneut, wenn du es zurückhaben möchtest.

So verwenden Bild-Prompts die Garderobe:

- Nutzt die Karte **Image tags**, folgen die angehakten Tags eines Outfits darauf. Ohne angehakte Tags wird stattdessen seine Prosa ergänzt. Seine **Negative tags** kommen zu denen der Karte hinzu.
- Die angehakten Tags und negativen Tags einer Verwandlung ersetzen die der Karte. Ohne sie verwenden Bild-Prompts die Prosa der Verwandlung, nie die Tags der Karte. Eine Verwandlung ohne Prosa und ohne angehakte Tags behält die Tags der Karte.
- Was die Szene beschreibt, einschließlich der Outfit-Zeile des Character Trackers, hat weiterhin Vorrang vor der Garderobe.

So verwenden Sprites die Garderobe: Sobald ein Chat einen Eintrag mit einem Sprite-Ordner trägt, zeigt er die Sprites dieses Ordners sowie die Sprites des gleichnamigen Ordners der anderen Art (Gesichtsausdrücke oder Ganzkörper). Auch die **Expression Engine** wählt daraus. Bei einem Outfit kommt ein fehlender Gesichtsausdruck aus deinen nicht einsortierten Sprites oder andernfalls aus einem anderen Ordner. Eine Verwandlung zeigt nur die Sprites ihres eigenen Ordners. Nur wenn dieser keine Gesichter oder keine Ganzkörper-Sprites enthält, kommen die jeweiligen Sprites aus dem übrigen Bestand. Werden eine Verwandlung und ein Outfit zusammen getragen, hat der Ordner der Verwandlung Vorrang. Ein gelöschter Ordner gilt als kein Ordner. Ein 2D-Avatar aus Sprites folgt demselben Ordner, und ein gespeichertes PNGTuber-Setup zeigt für jedes Gesicht die Variante dieses Ordners, sofern er eine hat.

So verwendet der Erzähler die Garderobe: In einem Chat, in dem etwas getragen wird, endet der Prompt nach dem Chatverlauf mit einer kurzen Notiz `<current_wardrobe>`. Sie nennt jede getragene Verwandlung und jedes Outfit in einer kurzen Zeile: die Kurzbeschreibung oder andernfalls den Anfang der Prosa, etwa `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`. Das gilt für die Charaktere und die Persona. Die Notiz sagt, dass eine Gestalt das Aussehen des Charakters ändert und ein Outfit die darin beschriebene Kleidung ersetzt. Das vollständige Erscheinungsbild bleibt im Aussehen. Einträge, auf die **Schlüsselwort-Tags** hinweisen, folgen danach. Chats, die nichts tragen und bei denen kein Schlüsselwort trifft, bekommen die Notiz nicht. Um sie in Roleplay anderswo zu platzieren, füg deinem [Preset](../prompts/presets.md) einen Marker **Current Wardrobe** (aktuelle Garderobe) hinzu und zieh ihn dorthin. Blend den Marker aus, um die Notiz wegzulassen.

Solange ein Eintrag nicht getragen wird, bleibt sein Ordner aus der einfachen Auswahl der Expression Engine heraus: Ein bloßes `neutral` zeigt dein nicht einsortiertes `neutral`, nicht das `neutral_white` des Outfits. Die Engine sieht diese Sprites weiterhin und kann eines über seinen vollständigen Namen auswählen. Auch ein Gesichtsausdruck, den nur dieser Ordner hat, wird weiterhin verwendet. Ordner, mit denen kein Eintrag verknüpft ist, funktionieren wie bisher. Unter **Images › Sprites** zeigt ein verknüpfter Ordner ein Badge wie **Outfit · White Raven**. Klick darauf, um diesen Eintrag in der Wardrobe zu öffnen. Im Eintrag öffnet **Show White Raven in Sprites** (White Raven in Sprites anzeigen) unter der Ordnerauswahl den Ordner.

So verwenden Referenzbilder die Garderobe: Mit **Send Avatar References** (Avatar-Referenzen senden) senden Illustrator, Selfies und Clips (außer einem Clip, der vom Avatar ausgeht) die Referenzbilder eines getragenen Outfits nach dem Avatar oder Character Sheet und das erste Referenzbild einer getragenen Verwandlung an deren Stelle. Ein Bild mit ausgeschaltetem **Reference for image generation** (Referenz für die Bildgenerierung) wird nie gesendet (siehe unten). Beim Illustrator folgen sie **Reference pictures go to**, sodass auch sein Prompt-Autor sie sehen kann (siehe [Illustrator](../media/illustrator-agent.md)). Selfies senden sie immer an das Bildmodell, wie den Avatar. Das eigene Bild jedes Charakters kommt zuerst; Outfit-Bilder füllen die verbleibenden Plätze. Ein Bilddienst, der das Bild aus seiner ersten Referenz aufbaut, etwa Stability AI, bekommt nur das erste Referenzbild einer Verwandlung. Ein Clip, dessen erstes Bild der Avatar ist, sendet keine Garderobenbilder: Er beginnt mit dem Avatar oder, wenn es keinen gibt, mit einem Sprite. Beim Neugenerieren eines Bildes werden dieselben Bilder erneut gesendet, soweit die dafür verwendete Verbindung sie annimmt. Eine Verbindung, die von ihrer ersten Referenz ausgeht, bekommt nur die Verwandlungsbilder. Exportierte Karten enthalten die Bilder. Hake bei NovelAI V5 unter einem Outfit-Bild **Only the outfit** (nur das Outfit) an, wenn jemand anderes die Kleidung auf dem Bild trägt: NovelAI übernimmt dann die Kleidung, nicht das Gesicht dieser Person (siehe [Bildanbieter](../media/image-providers.md)).

**Ein Bild als Avatar**: Öffne die **Images** eines Outfits oder einer Verwandlung. Du kannst auch auf das runde Bild in der Zeile des Eintrags klicken, um sie zu öffnen. Hake unter einem Bild **Avatar while worn** (Avatar beim Tragen) an. Um den Bildausschnitt wie bei einem Avatar festzulegen, klick auf **Adjust crop** (Bildausschnitt anpassen). In einem Chat, der diesen Eintrag trägt, ersetzt das Bild den Avatar des Charakters oder der Persona. Es erscheint neben Nachrichten (auch älteren), in der Chat-Kopfzeile und in den Porträts des Trackers. Die Karte behält ihren eigenen Avatar: Die Bibliothek zeigt den normalen, und jeder andere Chat folgt seiner eigenen Garderobenauswahl. Eine getragene Verwandlung entscheidet. Sie zeigt ihr eigenes markiertes Bild oder den normalen Avatar, wenn sie keines hat, auch wenn das darunter getragene Outfit eines hat. Einige Dinge haben weiterhin Vorrang: Ausdrucks-Sprites, wo sie Avatare ersetzen (**Expression Avatars**, **Use expression sprites for tracker portraits**), und ein im Tracker gesetztes Szenenporträt. Die Chatliste und Benachrichtigungen behalten den normalen Avatar.

**Avatar oder Referenz, pro Bild**: Jedes Bild hat außerdem **Reference for image generation**, standardmäßig an. Nimm das Häkchen bei einem Bild heraus, das nur als Avatar dienen soll: Es geht dann nie an die Bildgenerierung. Beides ist unabhängig. Ein klares Porträt kann also der Avatar sein, während ein Charakterbogen mit mehreren Ansichten als Referenz dient. Bei einer Verwandlung ersetzt ihr erstes als Referenz markiertes Bild den Avatar oder Character Sheet bei der Bildgenerierung.

So werden Tags verwendet: Sie kennzeichnen Einträge für dich und für Agenten (ohne die Reihenfolge zu ändern) und werden nie an die KI oder an Bild-Prompts gesendet. Ein eingeklappter Eintrag zeigt seine Tags unter dem Namen. Ein Eintrag nimmt bis zu 20 Tags mit je bis zu 40 Zeichen auf. Ein Tag, das sich nur in der Groß- und Kleinschreibung von einem vorhandenen unterscheidet, wird verworfen. Agentenpakete können Einträge mit ihren Tags auflisten und einen anhand eines Tags auswählen, etwa ein mit `date` markiertes Outfit. Sie können auch die Tags eines Eintrags ändern, ohne den Rest der Karte anzutasten. Auch **Professor Mari** kann sie lesen und schreiben.

Presets können das Outfit über `{{outfit}}` und `{{personaOutfit}}` einzeln platzieren. Die Makros sind leer, wenn nichts getragen wird. Das Aussehen enthält das Outfit bereits, die meisten Presets brauchen also keines davon.

Um einen Eintrag zu entfernen, klick auf seine Papierkorb-Schaltfläche, bestätige **Delete** und klick dann auf **Save**. Chats, die ihn ausgewählt hatten, tragen ihn nicht mehr. Ihre andere Auswahl bleibt erhalten.

<a id="version-history"></a>

## Versionsverlauf

Solange **Automatische Versionierung** an ist, kann jedes Speichern eine Momentaufnahme zu **Versionsverlauf** auf dem Tab **Metadaten** hinzufügen. Bis dahin steht dort `Previous card states will appear here after the next edit.` Ein Zähler zeigt, wie viele Momentaufnahmen gespeichert sind. Beim Aktualisieren des Charakters aus einer neueren Karte wird immer zuerst eine Momentaufnahme gespeichert, auch wenn der Schalter aus ist. Siehe [Einen vorhandenen Charakter aktualisieren](import-export.md#update-a-character-you-already-have).

So vergleichst du eine gespeicherte Version mit deiner aktuellen Karte:

1. Öffne den Tab **Metadata**.
2. Klick unter **Version history** auf eine gespeicherte Version. Ein Vergleichsfenster stellt die Kartenfelder nebeneinander und markiert jedes geänderte Feld.

So kehrst du zu einer älteren Version zurück:

1. Öffne das Vergleichsfenster für diese Version oder klick in der Liste auf ihr Wiederherstellen-Symbol.
2. Klick auf **Restore this version** (diese Version wiederherstellen) und bestätige.

Marinara speichert zuerst deine aktuelle Karte im Versionsverlauf (außer sie entspricht dieser Version bereits), damit du später zurückwechseln kannst.

Weitere Steuerelemente im Panel:

- Das Stift-Symbol ändert die Kartenversionsnummer einer Momentaufnahme, ohne sie wiederherzustellen.
- Das Papierkorb-Symbol löscht eine Momentaufnahme. Deine aktuelle Karte ändert sich dabei nicht.
- **Reset** (Zurücksetzen) löscht alle gespeicherten Momentaufnahmen und setzt die Kartenversion auf 1.0. Marinara bittet dich um Bestätigung, und du kannst es nicht rückgängig machen. **Reset** ist inaktiv, solange du ungespeicherte Änderungen hast.

## Von Agenten vorgeschlagene Kartenänderungen prüfen

In einem Roleplay-Chat kann ein optionaler Agent anhand der Szene kleine Änderungen an Kartenfeldern vorschlagen. Dann öffnet sich das Fenster **Review Character Card Updates** (Kartenänderungen prüfen), und du entscheidest, was du behältst. Für jede vorgeschlagene Änderung gilt:

- **Approve** übernimmt sie, erhöht die Versionsnummer und fügt einen Eintrag im Versionsverlauf hinzu.
- **Regenerate** lässt den Agenten einen neuen Versuch machen.
- **Reject** verwirft sie.

Hat sich der Text seit dem Vorschlag geändert, warnt dich die App, bevor sie dich die Änderung erzwingen lässt. Wie du diese Agenten ein- oder ausschaltest, steht unter [Agenten: KI-Helfer für deine Chats](../agents/agents-overview.md).

## Wenn es nicht funktioniert hat

- **Der Zauberstab tut nichts oder schlägt fehl.** Prüf, ob du eine funktionierende Textverbindung hast. Dein Entwurf wird bei einem Fehler nie überschrieben.
- **Keine Schaltfläche für den KI-Avatar.** Füg zuerst eine Verbindung zur Bildgenerierung hinzu.
- **Professor Mari lässt sich nicht löschen.** Sie ist ein eingebauter Charakter, den Marinara bei jedem Start zurücksetzt. Siehe [Professor Mari, deine Assistentin in der App](../home/professor-mari.md).

## Verwandte Anleitungen

- [Personas](personas.md)
- [Charakterkarten importieren und exportieren](import-export.md)
- [Die Charakter-Bibliothek organisieren](library-organization.md)
