# Charaktere anlegen und bearbeiten

Eine Charakterkarte ist die Datei, die einen KI-Charakter definiert: wer er ist, wie er spricht, wie er aussieht und wie ein Chat mit ihm beginnt. Du schreibst sie im Character editor. Die KI liest die Kartenfelder bei jeder Antwort mit, deshalb ergeben klare, konkrete Formulierungen einen stimmigeren Charakter.

## Einen Charakter anlegen

1. Klick in der oberen Navigationsleiste auf **Characters** (Charaktere). Siehst du den Eintrag nicht, öffne zuerst **More** (Mehr).
2. Klick auf **Add** (Hinzufügen). Das Fenster **Create character** (Charakter erstellen) öffnet sich.
3. Gib in **Name \*** einen Namen ein. Ein Name ist Pflicht.
4. Klick auf den runden Avatar-Kreis, um ein Bild hinzuzufügen. Dieser Schritt ist optional.
5. Klick auf **Charakter erstellen**.

Die Karte wird mit leeren Feldern gespeichert, und der Character editor öffnet sich.

6. Öffne den Abschnitt **Personality & story** und schreib die **Beschreibung**: wer der Charakter ist. Öffne dann **Greetings & dialogue** und füge eine **Erste Nachricht** hinzu – damit beginnt ein Roleplay-Chat.
7. Klick in der Kopfzeile auf **Save** (Speichern).

Wenn du bereits eine Kartendatei hast, klick stattdessen auf **Import / Export** (Importieren / Exportieren). Siehe [Charakterkarten importieren und exportieren](import-export.md).

### Einen Chat mit deinem Charakter starten

Wähl den Charakter aus, wenn du einen Chat startest. Siehe [Roleplay mode: Erste Schritte](../roleplay/getting-started.md) oder [Conversation mode: Erste Schritte](../conversation/getting-started.md).

<a id="the-character-editor-at-a-glance"></a>

## Der Character editor im Überblick

Der Charakter-Editor ersetzt den Chatbereich durch eine ganzseitige Arbeitsfläche. Ein Seitenpanel listet seine Abschnitte in fünf Gruppen auf. Alle Abschnitte stehen auf einer Seite, durch die du scrollst, und ein Klick auf einen Abschnitt in der Liste bringt dich dorthin. Jeder Abschnitt in der Liste zeigt einen kurzen Status, etwa **Needs a name** oder **3 of 4**. Tippe oben in der Liste in **Find a setting**, um den Abschnitt mit einem bestimmten Feld zu finden. Auf einem schmalen Bildschirm klappt die Liste in ein Panel ein, das du über den Abschnittsnamen oberhalb des Formulars öffnest.

| Gruppe | Abschnitte |
| --- | --- |
| **Who they are** | **Basics**, **Personality & story** |
| **How they look** | **Aussehen**, **Farben**, **Bilder** |
| **How they talk** | **Greetings & dialogue**, **Player setup**, **Conversation**, **Stimme** |
| **Their world** | **Lorebook**, **Game stats** |
| **Behind the scenes** | **Prompts & scripts**, **Card details** |

Die Kopfzeile enthält die Bedienelemente, die du am häufigsten brauchst:

- Den Pfeil **Back** (Zurück), die Avatar-Kachel, ein Namensfeld und ein Feld für Titel oder Kommentar, gedacht für eine kurze Kennzeichnung wie `Modern AU version`. Eine Zeile darunter zeigt Ersteller und Version.
- **Save**. Die Schaltfläche ist inaktiv, bis du etwas änderst. Während sie arbeitet, zeigt sie **Uploading…** (ein Avatar wird hochgeladen), **Embedding…** (ein Lorebook wird der Karte hinzugefügt) oder **Saving…**.
- Den Stern **Favorite** (Favorit).
- Das Menü **…** (**Weitere Aktionen**) mit:
  - **Ask Professor Mari** (Professor Mari fragen). Damit fragst du Professor Mari zu dieser Karte.
  - **Export character** (Charakter exportieren). Siehe [Charakterkarten importieren und exportieren](import-export.md).
  - **Aus Kartendatei aktualisieren…** und bei einer Karte aus dem Card browser **Nach Update suchen**. Siehe [Einen vorhandenen Charakter aktualisieren](import-export.md#update-a-character-you-already-have).
  - **Zu Personas verschieben** verschiebt diese Karte zu deinen Personas. Siehe [Eine Karte zwischen Characters und Personas verschieben](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona** (Charakter als Persona importieren), das diese Karte in eine neue Persona kopiert. Siehe [Personas](personas.md).
  - **Duplicate character** (Charakter duplizieren).
  - **Delete character** (Charakter löschen).

Beim Verlassen des Editors werden deine Änderungen zuerst gespeichert. Schlägt das Speichern fehl, bleibt der Editor mit deinem Entwurf geöffnet, damit du es erneut versuchen kannst.

Abschnitte mit eigener Anleitung:

| Abschnitt | Anleitung |
| --- | --- |
| **Aussehen** (der Teil **Garderobe**) | [Garderobe: Outfits und Verwandlungen](wardrobe.md) |
| **Farben** und **Game stats** | [Charakterfarben und Roleplay-Werte](colors-and-stats.md) |
| **Bilder** | [Charakter-Sprites](sprites.md) und [Galerien für Charaktere und Personas](galleries.md). Siehe [Bilder](#images) weiter unten. |
| **Player setup** | [Player setup](interactive-onboarding.md) |
| **Conversation** | [Conversation-Mode-Profile](../conversation/profiles.md) |
| **Lorebook** | [Lorebooks mit Charakteren und Personas verknüpfen](../lorebooks/linking-to-characters.md) |

Die folgenden Teile behandeln die übrigen Abschnitte sowie Avatare und Versionsverlauf.

<a id="metadata-tab"></a>

<a id="basics"></a>

## Grundlagen

Der Abschnitt **Basics** enthält den Avatar und die Angaben, mit denen du eine Karte benennst und einsortierst. Die meisten gehen nicht an die KI.

- Der Avatar mit seinem Werkzeug für den Bildausschnitt. Siehe [Einen Avatar hinzufügen](#add-an-avatar).
- **Name**. Der angezeigte Name. In Prompts steht er als `{{char}}`, ein Platzhalter, den Marinara durch den Namen des Charakters ersetzt.
- **Creator**. Wer die Karte erstellt hat – für die Namensnennung, wenn du sie teilst.
- **Titel / Kommentar**. Eine kurze Bezeichnung wie `Modern AU version`, die unter dem Namen erscheint.
- **Andere Namen**. Spitznamen, vollständige Namen oder Titel, unter denen der Charakter auch bekannt ist, etwa `Clark Kent, Kal-El, Mr. Kent`. Trenn mehrere Namen mit Kommas und drück <kbd>Enter</kbd> oder klick auf **Hinzufügen**. In Roleplay-Chats können sie in der Namensfarbe erscheinen, und der Character Tracker verknüpft einen Charakter, den er unter einem dieser Namen verfolgt, mit der Karte. Siehe [Charakterfarben](colors-and-stats.md#the-three-colors).
- **Tags**. Gib Tags (Schlagwörter) in das Feld zum Hinzufügen ein und drück <kbd>Enter</kbd> oder klick auf **Add**. Mehrere Tags trennst du mit Kommas. Das Feld schlägt Tags vor, die deine Bibliothek bereits nutzt, die meistgenutzten zuerst. Ein einzelnes Tag entfernst du über sein X, alle zusammen über **Remove all**.
- **Talkativeness**. Ein Schieberegler von 0 bis 100 Prozent. Er legt fest, wie oft dieser Charakter in Gruppenchats spricht. Der Standard sind 50 Prozent.

<a id="card-tab"></a>

<a id="personality--story"></a>

## Persönlichkeit und Geschichte

Der Abschnitt **Personality & story** enthält die Felder, die festlegen, wie das Modell den Charakter sieht und spielt. Jedes Feld zeigt seine geschätzte Größe in Tokens (kleine Textstücke, die das Modell liest).

| Feld | Was du schreibst | Geht an die KI |
| --- | --- | --- |
| **Description** | Identität und Rolle des Charakters im Allgemeinen. | In jedem Prompt |
| **Personality** | Temperament, Sprechgewohnheiten, Verhaltensmuster. | Ja |
| **Backstory** | Vorgeschichte, Herkunft, wichtige Beziehungen. | Ja |
| **Scenario** | Der Standardrahmen für neue Chats mit diesem Charakter. | Ja |
| **Public face** (Öffentliches Profil) | Die Karte ohne private Angaben. | Nur wenn ein Makro oder eine Einstellung es anfordert |

**Public face** beschreibt, was andere über den Charakter sehen oder wissen können: Aussehen, Auftreten, Rolle, Ruf und Beziehungen, die kein Geheimnis sind. Lass Geheimnisse, Gedanken, private Vorgeschichte und Anweisungen zum Spielen des Charakters weg. Das Feld wird nie als Teil der Charakterkarte gesendet. Ein Prompt liest es nur dort, wo du das Makro `{{publicFace}}` einfügst, bei deiner Persona `{{personaPublicFace}}`. Siehe [Prompt-Makros](../prompts/macros.md#identity-character-and-persona-macros). In einem Individual-Gruppenchat in Roleplay sendet **Others' public faces** das Feld bei den Zügen der anderen Charaktere mit. Siehe [Weitere Individual-Einstellungen](../chats/group-chats.md#more-individual-settings). Ist die Quelle **Characters** oder **Persona** eines Agenten auf **Public face** gestellt, liest er es anstelle der Karte. Siehe [Weitere Einstellungen](../agents/custom-agents.md#other-settings). Ist **Send public faces** an, liest Impersonate in Roleplay das Feld anstelle der Karte. Siehe [Impersonate-Einstellungen](../chats/guided-and-impersonate.md#the-impersonate-settings). Bei deiner Persona sendet **Send public face** (Öffentliches Profil senden) in einem Roleplay-Chat das Feld anstelle der restlichen Persona-Karte. Siehe [Nur dein Public face senden](choosing-your-persona.md#send-only-your-public-face).

<a id="appearance"></a>

## Aussehen

Der Abschnitt **Aussehen** enthält das Feld **Aussehen** (äußere Merkmale, Kleidung, sichtbare Details) und die [Garderobe](#dress-a-character-with-the-wardrobe). Das Feld wird an die KI gesendet und auch zum Ausfüllen des KI-Avatar-Prompts verwendet.

**Aussehen** hat zwei Tabs: **Prosa** und **Bild-Tags**. **Prosa** enthält den eigentlichen Aussehenstext. **Bild-Tags** enthält kurze Tags für Bild-Prompts, etwa ein LoRA-Triggerwort (ein Schlüsselwort, das einen eigenen Bildstil aktiviert). Wenn du Tags eingibst, wird **Für Bild-Prompts verwenden** angehakt. Ein Punkt am Tab zeigt, dass sie verwendet werden. Solange das Kästchen angehakt ist und Tags eingetragen sind, nutzen Bild-Prompts diese genau wie geschrieben; die Prosa bleibt als Hintergrundinformation erhalten. Nimm den Haken heraus, um die Tags zu behalten, ohne sie zu verwenden: Bild-Prompts greifen dann auf **Prosa** zurück. Auch der KI-Avatar-Prompt wird anhand der Tags ausgefüllt. Der Erzähler sieht immer den Text unter **Prosa**. Der Abschnitt **Bilder** verlinkt über **Zu „Aussehen“** hierher. Der Tab **Bild-Tags** hat einen eigenen Zauberstab. Siehe [Bild-Tags mit dem Zauberstab erstellen](#image-tags-from-the-wand).

Unter den Tags führt **Negative tags** auf, womit der Charakter nie gezeichnet werden darf, etwa `bangs` bei einem Charakter, dessen langes Haar auf Bildern ständig einen Pony bekommt. Sie teilen sich **Für Bild-Prompts verwenden**: Auch das Eintippen hakt es an. Sind die Tags darüber leer, verwenden Bild-Prompts weiterhin die **Prosa**, dazu die negativen Tags. Wohin sie gehen, hängt vom Bild ab:

- **NovelAI mit seinen Figuren-Prompts**: in den eigenen negativen Prompt dieses Charakters, sodass die anderen Charaktere ihren Pony behalten.
- **Nur dieser Charakter im Bild** (eine Illustration, ein Selfie, ein Avatar, ein Tracker-Porträt): in den negativen Prompt des Bildes.
- **Mehrere Charaktere bei einem anderen Bildmodell**: nicht in den gemeinsamen negativen Prompt, der alle treffen würde. Der Illustrator hält diese Merkmale trotzdem aus dem Bild heraus.

Für den Illustrator gelten sie gemäß **Attach card appearance**. Siehe [Illustrator-Agent](../media/illustrator-agent.md).

<a id="images-tab"></a>

<a id="images"></a>

## Bilder

Der Abschnitt **Bilder** bündelt alles, was das Aussehen eines Charakters auf Bildern bestimmt. Mit den Schaltflächen oben springst du zum jeweiligen Teil:

- **Charakterbogen**: ein Referenzbild des Charakters. Klick auf **Verwalten**, um eins zu erstellen, hochzuladen oder auszuwählen. Schalte darunter **Use as reference for illustrations** (als Referenz für Illustrationen verwenden) ein, damit Marinara es in Illustrationen, Selfies und Clips anstelle des Avatars sendet. Siehe [Charakterbogen](sprites.md#character-sheet).
- **Selfie instructions** (Selfie-Anweisungen): optionale Vorgaben für die Conversation-Selfies dieses Charakters, etwa zum Kamerastil oder zum Gesichtsausdruck. Noodle und Slurp können sie ebenfalls nutzen, wenn du das in ihren Einstellungen einschaltest. Siehe [Selfies](../conversation/selfies.md).
- **Sprites**: Gesichtsausdrücke, Ganzkörper-Sprites und Anrufclips. Siehe [Charakter-Sprites](sprites.md).
- **Gallery** (Galerie): Bilder und Videos, die beim Charakter gespeichert sind. Siehe [Galerien für Charaktere und Personas](galleries.md).

Bei Personas hat der Abschnitt **Bilder** dieselben Teile, bis auf **Selfie-Anweisungen**.

## Begrüßungen und Dialog

Der Abschnitt **Greetings & dialogue** legt fest, wie ein Chat beginnt und wie der Charakter klingt:

- **First message**. Die Eröffnungsnachricht eines neuen Roleplay-Chats. Conversation- und Game-Chats beginnen ohne Begrüßung.
- **Alternate greetings**. Zusätzliche Eröffnungsnachrichten. Beim Start eines Roleplay-Chats kannst du auswählen, welche davon zum Einsatz kommt. Mit den Steuerelementen nach oben und unten sortierst du sie um, mit dem X entfernst du eine.
- **Example dialogue**. Beispielwechsel, die die Stimme des Charakters vermitteln. Trenn die Wechsel mit `<START>` und verwende `{{user}}` und `{{char}}` als Platzhalter.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Begrüßungen und Beispielnachrichten können Bilder aus der Galerie des Charakters anzeigen. Siehe [Ein Galeriebild in Nachrichten und Begrüßungen wiederverwenden](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). Zeigen Begrüßungen Bilder von anderen Websites, legt **Save images locally** (Bilder lokal speichern) eine Kopie in der Galerie ab. Siehe [Webbilder aus Begrüßungen speichern](galleries.md#save-web-images-from-greetings).

<a id="write-a-card-field-with-the-wand"></a>

## Ein Kartenfeld mit dem Zauberstab schreiben

Über **Zusammenfassung**, **Beschreibung**, **Persönlichkeit**, **Hintergrundgeschichte**, **Aussehen** (in beiden Tabs), **Szenario**, **Public face**, **Beispieldialog**, **Erste Nachricht** und jedem Feld **Alternative Begrüßung** gibt es eine Schaltfläche mit einem Zauberstab-Symbol. Ihr Tooltip nennt das Feld, das sie schreibt.

Bevor du anfängst: Richte eine funktionierende Textverbindung ein. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

1. Schreib Ideen, die erhalten bleiben sollen, in das Feld, etwa `smart, scientist, handsome`, oder lass es leer.
2. Füll andere Kartenfelder aus, die die KI als Referenz nutzen soll. Du musst vorher nicht speichern.
3. Klick auf den Zauberstab des Feldes. Marinara schreibt dieses Feld und nutzt deinen Text als Ausgangspunkt. Die Länge richtet sich danach, wie viel dein Text und die Karte hergeben. Hat das Feld ein bestimmtes Format, etwa Aufzählungspunkte oder Zeilen mit Beschriftung, oder verlangt sein Text eines, hält sich der Zauberstab daran.
4. Bearbeite das Ergebnis und klick dann auf **Save**. Willst du den früheren Text zurück, klick auf **Undo** (Rückgängig) in der Meldung, die erscheint, wenn der Zauberstab fertig ist.

Einige Zauberstäbe schreiben etwas anderes:

| Feld | Was der Zauberstab schreibt |
| --- | --- |
| **Zusammenfassung** | Ein oder zwei Sätze anhand des Namens der Karte und der Felder **Beschreibung**, **Persönlichkeit**, **Hintergrundgeschichte** und **Szenario**. Sie ersetzen den Text im Feld. |
| **Beispieldialog** | Zwei oder drei kurze beispielhafte Dialogwechsel. |
| **Erste Nachricht** und **Alternative Begrüßung** | Eine einzelne Eröffnungsnachricht von einem bis drei Absätzen, die deine Antwort offenlässt. In einem leeren Feld **Alternative Begrüßung** beginnt sie mit einer anderen Situation als deine übrigen Begrüßungen. |
| **Public face** | Den Rest der Karte ohne die privaten Teile. |
| **Bild-Tags** unter **Aussehen** | Eine Zeile mit Bild-Tags. Siehe [Bild-Tags mit dem Zauberstab erstellen](#image-tags-from-the-wand). |

Der Zauberstab verwendet das Modell mit der Aufgabe **Agents** (Agenten) in **Connections** (Verbindungen) oder, falls es keines gibt, das **Main**-Modell. Schlägt dieses Modell fehl, springt das ein, das du unter **If it fails** (falls es fehlschlägt) festgelegt hast.

Der Zauberstab ersetzt nur das gewählte Feld in deinem ungespeicherten Entwurf. Schlägt die Generierung fehl, bleibt dein Text erhalten. Bearbeitest du das Feld während des Wartens oder wechselst zu einer anderen Karte, überschreibt ein verspätetes Ergebnis deine Arbeit nicht. Auch **Undo** lässt ein Feld unverändert, das du nach dem Zauberstab bearbeitet hast. Für den Zauberstab brauchst du Professor Mari nicht.

<a id="image-tags-from-the-wand"></a>

### Bild-Tags mit dem Zauberstab erstellen

Der Zauberstab im Tab **Bild-Tags** unter **Aussehen** schreibt die Tags anhand des Aussehenstexts deiner Karte, vor allem des Feldes **Aussehen** selbst. Er hakt **Für Bild-Prompts verwenden** an.

- Bereits eingetragene Tags, die dein Aussehenstext nicht erklärt, etwa ein LoRA-Triggerwort, bleiben genau wie geschrieben am Anfang der Zeile stehen.
- Danach kommen die neuen Tags: `1girl`, `1boy` oder `1other`, dann dauerhafte Merkmale: Körper, Haare, Augen, Haut, Gesicht und besondere Kennzeichen. Bleiben keine Tags erhalten, beginnt die Zeile mit `1girl`, `1boy` oder `1other`.
- Die neuen Tags sind auf Englisch, kleingeschrieben und durch Kommas getrennt, in dem Stil, den Bildmodelle von Danbooru kennen (einer Anime-Bildseite, deren Tags viele Modelle gelernt haben).
- Die neuen Tags verwenden nur Merkmale, die deine Karte nennt. Kleidung, Gesichtsausdrücke, Posen und Orte bleiben weg, weil sie sich von Szene zu Szene ändern.

Die Tags stammen vom Modell, nicht aus einer Liste echter Danbooru-Tags. Ein Tag kann deshalb so formuliert sein, dass dein Bildmodell ihn nicht kennt. Prüf die Zeile und bearbeite sie vor dem Speichern.

<a id="add-an-avatar"></a>

## Einen Avatar hinzufügen

Ein Avatar ist das Bild, das im Chat und in deiner Bibliothek für den Charakter erscheint.

### Ein Bild hochladen

1. Klick auf die Avatar-Kachel in der Kopfzeile des Editors.
2. Wähl eine Bilddatei aus. Das neue Bild erscheint sofort.

Du kannst den Avatar auch im Abschnitt **Basics** hochladen, generieren, bearbeiten oder entfernen. Um ihn zuzuschneiden, klick dort auf das Bild, zieh das Quadrat oder seine Ecken und klick dann auf **Done** (Fertig).

### Einen Avatar per KI generieren

Bevor du anfängst: Füg eine Verbindung zur Bildgenerierung hinzu. Die Schaltfläche für den KI-Avatar erscheint nur, wenn du eine hast. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

1. Zeig mit der Maus auf die Avatar-Kachel und klick auf die Zauberstab-Schaltfläche. Das Fenster **Generate character avatar** öffnet sich.
2. Wähl eine **Image generation connection** (Verbindung zur Bildgenerierung).
3. Prüfe oder bearbeite den **Avatar-Prompt**. Er startet mit den **Bild-Tags** unter **Aussehen**, wenn **Für Bild-Prompts verwenden** angehakt ist und sie ausgefüllt sind. Andernfalls nutzt er **Aussehen**, dann **Beschreibung**, dann **Persönlichkeit** – das erste Feld, das Text enthält.
4. Hat die Karte bereits einen Avatar, kannst du **Use current avatar as a reference** ankreuzen. Hat sie einen [Charakterbogen](sprites.md#character-sheet), kannst du **Use the character sheet as a reference** (den Charakterbogen als Referenz verwenden) ankreuzen und den Prompt leer lassen.
5. Klick auf **Generate**. Für einen weiteren Versuch klick auf **Regenerate**.
6. Gefällt dir das Ergebnis, klick auf **Use avatar**.

Die Bildgröße stammt aus der Bildgröße **Porträts** in den Einstellungen zur Bildgenerierung. Standardmäßig sind das 1024 mal 1024. Ist **Bild- und Video-Prompts prüfen** an, erscheint vor jeder Anfrage ein Prüfschritt für den Prompt.

<a id="voice-tab"></a>

## Stimme

Der Abschnitt **Stimme** legt fest, wie der Charakter klingt, wenn Text to speech (Sprachausgabe) die Nachrichten des Charakters vorliest.

- **Stimme**. Die Stimme für diesen Charakter. Eine Änderung wird sofort gespeichert, ohne **Speichern**. Es ist dieselbe Einstellung wie in der Zeile dieses Charakters in den Einstellungen der Aufgabe **Stimme** unter **Verbindungen**. Lass das Feld leer, um die Standardstimme zu verwenden. Hat eine Karte mit passendem Namen eine Stimme – zum Beispiel, wenn diese Karte eine Kopie davon in einem alternativen Universum (AU) ist –, nennt das leere Feld diese Stimme, denn diese Karte verwendet sie ebenfalls.
- **Preview** (Vorschau). Spielt eine kurze Zeile mit dieser Stimme ab. Die Zeile nennt den Namen des Charakters oder, falls einer eingetragen ist, den **Phonetic name**.
- **Phonetic name**. Eine optionale Schreibweise, die nur die Aussprache korrigiert. Sie gehört zur Karte, klick also auf **Save**, um sie zu behalten.

Ist Text to speech aus oder teilen sich alle Charaktere eine Stimme, ersetzt ein kurzer Hinweis das Feld **Voice**. Bei einer gemeinsamen Stimme bietet der Hinweis **Use a voice per character** (eigene Stimme pro Charakter verwenden) an. **Open Text to speech settings** (Text-to-Speech-Einstellungen öffnen) öffnet die Einstellungen der Aufgabe **Voice** unter **Connections**. Siehe [Text to speech (TTS) einrichten](../media/tts-setup.md).

<a id="advanced-tab"></a>

## Prompts und Skripte

Der Abschnitt **Prompts & scripts** enthält Prompt-Steuerungen. Für einen normalen Charakter lässt du sie leer. Sie gelten in den Modi Conversation, Roleplay und Game. Ein Conversation- oder Game-Preset ändert den umgebenden Prompt, schaltet die Post-history instructions oder den Depth prompt des Charakters aber nicht ab.

- **System prompt**. Charakterspezifische Anweisungen, die über den Charakterblock des aktiven Presets, den Conversation-Charakterkontext oder die Game-Charakterkarte hinzukommen. Den Haupt-System-Prompt des Chats ersetzt er nicht.
- **Post-history instructions**. Text, der nach dem Chatverlauf steht, direkt bevor die KI schreibt, etwa „Stay in character“.
- **Depth prompt**. Text, der in den Chatverlauf eingefügt wird. **Depth** gibt an, wie viele Nachrichten weit zurück: 0 liegt direkt hinter der neuesten Nachricht. Der Standard ist 4. **Role** ist **System**, **User** oder **Assistant**. Der Standard ist System.

Der Abschnitt **Regex-Skripte** enthält Suchen-und-Ersetzen-Skripte für genau diesen einen Charakter. Siehe [Regex-Skripte](../extending/regex-scripts.md).

<a id="use-an-alternative-field-in-selected-chats"></a>

## Ein alternatives Feld in ausgewählten Chats verwenden

Ein alternatives Feld gibt demselben Charakter in ausgewählten Chats eine andere Beschreibung, ein anderes Aussehen, eine andere Vorgeschichte oder ein anderes Detail, während alle übrigen Chats beim Original bleiben. Unter **Beschreibung**, **Persönlichkeit**, **Hintergrundgeschichte**, **Szenario**, **Public face**, **Aussehen** und **Beispieldialog** steht jeweils **Add alternative field** (alternatives Feld hinzufügen).

1. Klick unter dem Feld, das du abwandeln willst, auf **Add alternative field**. Marinara kopiert den Text des Felds in eine neue Alternative.
2. Optional: Klick auf ihren Titel, etwa **Backstory alternative 1** (Hintergrundgeschichte – Alternative 1), und gib einen Namen wie `Young` ein. Namen dürfen bis zu 60 Zeichen lang sein. Lässt du den Namen leer, bleibt der nummerierte Titel.
3. Bearbeite die Alternative. Sie hat einen eigenen Zauberstab, der den Text und den Namen der Alternative als Ausgangsdetails nimmt und das Originalfeld nicht ändert. Fehlen Text und Name, schreibt er eine Fassung, die sich vom Original und von deinen anderen Alternativen unterscheidet.
4. Öffne **Active in 0 chats** (in 0 Chats aktiv) und kreuz die Chats an, die sie verwenden sollen. Aufgelistet werden nur Chats, in denen dieser Charakter vorkommt.
5. Klick auf **Save**.

Du kannst auch direkt im Chat wählen. Öffne **Chat settings** (Chat-Einstellungen) und klapp **Card field alternatives** (Alternativen für Kartenfelder) auf. Dort stehen die Persona des Chats und jeder Charakter im Chat, der Alternativen hat, mit einem Menü pro Feld. Wähl **Original** oder eine Alternative über ihren Namen. Die Karte wird sofort gespeichert, und die Auswahl gilt ab der nächsten Antwort. Gibt es im Chat keine Alternativen, ist der Abschnitt ausgeblendet.

Regeln:

- Ein Chat kann pro Feld nur eine Alternative verwenden. Kreuzt du einen Chat in einer anderen Alternative an oder wählst du in Chat settings eine andere, wandert er dorthin.
- Ohne angekreuzte Chats bleibt die Alternative für später inaktiv.
- Eine leere Alternative leert das Feld in ihren Chats.
- Eine Alternative für **Aussehen** hat eigene Tabs **Prosa** und **Bild-Tags**, mit eigenen **Negative tags**. In ihren Chats ersetzen ihre Tags und negativen Tags die der Karte. Sind ihre Tags leer oder nicht angehakt, verwenden Bild-Prompts die Prosa der Alternative, niemals die Tags der Karte. Eine neue Alternative kopiert auch die Tags der Karte. Ihr Tab **Bild-Tags** hat einen eigenen Zauberstab, der die Prosa und Tags der Alternative liest.
- Chatspezifische Überschreibungen für Szenario und Bildaussehen haben weiterhin Vorrang.
- Für **Summary** gibt es keine Alternativen. Solche, die du in einer früheren Marinara-Version angelegt hast, bleiben in der Karte und ihren Exporten, werden aber nirgends verwendet.
- Verlässt der Charakter einen Chat, pausiert die Zuordnung und wird wieder aktiv, wenn du den Charakter erneut hinzufügst.
- Kartenexport, Import, Duplizieren und die Umwandlung zwischen Charakteren und Personas behalten den alternativen Text, entfernen aber die Häkchen bei den Chats. Backups des gesamten Profils behalten die Häkchen.

Zum Entfernen einer Alternative klick auf ihren Papierkorb, bestätige mit **Delete** (Löschen) und klick dann auf **Save**. Ihre Chats verwenden danach wieder das Originalfeld. Das Originalfeld wird mit einer Alternative nie gelöscht.

<a id="dress-a-character-with-the-wardrobe"></a>

## Einen Charakter mit der Wardrobe einkleiden

Die **Garderobe** liegt unter dem Feld **Aussehen** im Abschnitt **Aussehen**. Sie enthält Outfits, die das Aussehen ergänzen, und Verwandlungen, die es ersetzen. So kann ein Chat das Aussehen eines Charakters ändern, ohne die ganze Karte zu kopieren. Unter **Chat-Einstellungen → Garderobe** wählst du, was ein Charakter trägt. Siehe [Garderobe: Outfits und Verwandlungen](wardrobe.md).

## Kartendetails

Der Abschnitt **Card details** enthält die Angaben, mit denen du den Überblick über eine Karte behältst und sie teilst. In Chats geht nichts davon an die KI.

- **Character ID**. Schreibgeschützt. Sie erscheint, sobald die Karte gespeichert ist. Mit **Copy** kopierst du sie.
- **Version**. Eine Versionsnummer, die du selbst festlegst, etwa `1.0`. Der Schalter **Automatische Versionierung** daneben behält frühere Versionen und erhöht diese Nummer, wenn sich die Karte ändert. Normales Speichern fügt nur dann eine Momentaufnahme zum Versionsverlauf hinzu, wenn dieser Schalter an ist.
- **Beschreibung auf Felder aufteilen**. Eine Schaltfläche, die beschriftete Textteile (Persönlichkeit, Aussehen, Vorgeschichte, Szenario, Regeln, Beispieldialog) aus **Beschreibung** in eigene Felder verschiebt. Du siehst zuerst eine kurze Zusammenfassung. Beim Übernehmen wird die Karte als neue Version gespeichert. Die Schaltfläche ist aus, solange **Beschreibung** leer ist.
- **Zusammenfassung**. Ein oder zwei Sätze über den Charakter, für dich gedacht. Sie erscheint auf dem Home-Bildschirm, in der Kartenvorschau und in Suchergebnissen. Ihr Zauberstab schreibt sie anhand der Karte. Siehe [Ein Kartenfeld mit dem Zauberstab schreiben](#write-a-card-field-with-the-wand).
- **Notizen des Erstellers**. Notizen zur Karte, etwa Tipps zur Verwendung. Sie gehen nie an die KI.
- Das Panel **Versionsverlauf**. Siehe [Versionsverlauf](#version-history).

<a id="version-history"></a>

## Versionsverlauf

Solange **Automatische Versionierung** an ist, kann jedes Speichern eine Momentaufnahme zu **Versionsverlauf** im Abschnitt **Card details** hinzufügen. Bis dahin steht dort `Previous card states will appear here after the next edit.` Ein Zähler zeigt, wie viele Momentaufnahmen gespeichert sind. Beim Aktualisieren des Charakters aus einer neueren Karte wird immer zuerst eine Momentaufnahme gespeichert, auch wenn der Schalter aus ist. Siehe [Einen vorhandenen Charakter aktualisieren](import-export.md#update-a-character-you-already-have).

So vergleichst du eine gespeicherte Version mit deiner aktuellen Karte:

1. Öffne den Abschnitt **Card details**.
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

In einem Roleplay-Chat kann ein optionaler Agent anhand der Szene kleine Änderungen an Kartenfeldern vorschlagen. Dann öffnet sich das Fenster **Review character card updates** (Kartenänderungen prüfen), und du entscheidest, was du behältst. Für jede vorgeschlagene Änderung gilt:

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
- [Garderobe: Outfits und Verwandlungen](wardrobe.md)
- [Charakterkarten importieren und exportieren](import-export.md)
- [Die Charakter-Bibliothek organisieren](library-organization.md)
