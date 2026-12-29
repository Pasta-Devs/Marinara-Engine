# Text to speech (TTS) einrichten

Text to speech (TTS) liest Chat-Nachrichten und Spielerzählungen laut vor. In dieser Anleitung erfährst du, wie du es einschaltest, einen Sprachdienst und Stimmen wählst, die automatische Wiedergabe einrichtest und die Steuerung an einzelnen Nachrichten nutzt.

## Schnellstart

1. Klick in der oberen Leiste auf **Connections** und dann auf **Add**.
2. Klick bei den Typfiltern auf **Voice** (Stimme), wähl einen Dienst und füg deinen Key unter **API key** ein. Klick auf **Connect** (Verbinden).
3. Hake unter **Found in … — use it for:** die Option **Voice** an und klick auf **Done** (Fertig). Ein Voice-Modell zu wählen, schaltet die Sprachausgabe ein.
4. Klick auf dem Tab **Jobs** (Aufgaben) auf das Reglersymbol neben **Voice** und dann auf **Preview** (Vorschau), um eine Probe zu hören. In einem Chat klickst du unter einer Nachricht auf **More actions** (weitere Aktionen) und dann auf **Speak** (Vorlesen).

## Text to speech einschalten

Ein Modell für die Aufgabe **Voice** zu wählen, schaltet die Sprachausgabe ein. Dadurch wird noch nichts von selbst vorgelesen. Unter **More actions** jeder Nachricht erscheint **Speak**, und die Optionen für **Auto-play** werden sichtbar. Du wählst weiterhin, was wann vorgelesen wird.

1. Klick in der oberen Leiste auf **Connections** und öffne dann den Tab **Jobs** (Aufgaben). Such dort **Voice**.
2. Klick auf die Zeile und wähl ein Sprachmodell oder einen Sprachdienst. Die Zeile zeigt deine Auswahl.
3. Klick auf das Reglersymbol der Zeile, um die Stimmeinstellungen zu öffnen. Hast du noch kein Sprachkonto, klick in der Zeile auf **Add** oder füge wie im Schnellstart eines hinzu.
4. Um die Sprachausgabe auszuschalten, klick auf die Zeile und wähl **Turn voice off** (Sprachausgabe ausschalten). Die Zeile zeigt **Off** (Aus), und es wird nichts vorgelesen.

Ein Sprachdienst ist der Dienst, der das Audio erzeugt. Marinara unterstützt diese:

- **OpenAI-compatible**: jeder Server, der das TTS-Format von OpenAI nachbildet, oder bis zum 6. Januar 2027 OpenAI selbst.
- **OpenRouter**, **Mistral** und **NanoGPT**: Ein Konto, das du schon für Chats nutzt, kann auch sprechen. Welche Stimmen es gibt, hängt vom Dienst und vom Modell ab.
- **ElevenLabs**: der Sprachdienst von ElevenLabs.
- **PocketTTS**: ein kostenloser Sprachserver, den du auf deinem eigenen Rechner betreibst.
- **xAI Voice**: der Sprachdienst von xAI.
- **Built-in model (TTS)** (integriertes Modell): ein kostenloses Sprachmodell, das Marinara herunterlädt und selbst ausführt, auf einem Rechner, der es ausführen kann.

Marinara speichert Stimmen, Tempo und die übrigen Spracheinstellungen für jedes Konto getrennt, ebenso für **Local PocketTTS** (lokales PocketTTS) und **Built-in model (TTS)**, die kein Konto brauchen. Wechselst du zurück, kehrt die frühere Einrichtung zurück. Ein Dienst, den du noch nicht eingerichtet hast, startet mit Standardwerten.

Anfragen laufen über Marinaras eigenen Server. Dein API-Key wird verschlüsselt auf dem Server gespeichert. Nach dem Speichern zeigt das Feld nur die letzten vier Zeichen, und der vollständige Key geht nie an deinen Browser zurück.

<a id="use-an-audio-connection"></a><a id="use-a-voice-model-from-an-account"></a>

### Ein Voice-Modell aus einem Konto verwenden

Hast du bereits ein Konto mit Sprachmodellen hinzugefügt (siehe [Unterstützte KI-Anbieter](../connections/providers-reference.md#audio)), musst du seine Daten nicht noch einmal eintragen. Seine Sprachmodelle erscheinen in der Auswahl für **Voice**.

1. Klick auf dem Tab **Aufgaben** auf **Voice** und wähl das Modell.
2. Klick auf das Reglersymbol der Zeile. Wähl deine Stimmen und die übrigen Einstellungen.

Marinara verwendet dann Adresse, Key, Modell und **Request timeout (seconds)** dieses Kontos, deshalb zeigen die Stimmeinstellungen diese Felder nicht. Der Key bleibt im Konto. Er wird weder in die Stimmeinstellungen kopiert noch an deinen Browser geschickt. Änderungen am Konto, etwa ein neuer Key, gelten sofort.

Stimmen, Tempo und die übrigen Spracheinstellungen werden für jedes Konto getrennt gespeichert. Zwei Konten derselben Art teilen sie nie.

Wird das gewählte Konto gelöscht oder lässt es sich nicht verwenden, zeigt die Zeile **The voice account is missing** (Das Sprachkonto fehlt), und es wird nichts gesprochen, bis du ein anderes Sprachmodell wählst. Marinara wechselt nie von selbst.

<a id="set-the-address-key-and-model"></a>

## Adresse, Key und Modell festlegen

Das Fenster **Add account** (Konto hinzufügen) fragt nur nach Key oder Adresse. Um sie später zu ändern, klick im Panel **Connections** am Konto auf **⋯** und dann auf **Edit account** (Konto bearbeiten).

1. Prüf **Address** (Adresse). Bei Diensten mit fester Adresse steht sie unter **More options** (weitere Optionen). Jeder Dienst trägt einen Standard ein (Tabelle unten). Ändere ihn nur für einen Proxy oder einen Server, den du selbst betreibst. Bei **OpenAI-compatible** kann die Adresse die `/v1`-Adresse des Servers sein oder seine vollständige Sprach-URL, die auf `/audio/speech` endet.
2. Prüf **API key**. Ein gespeicherter Key zeigt seine letzten vier Zeichen. Zum Ändern klickst du auf **Replace** (Ersetzen) und fügst den neuen Key ein.
3. Wähl das Modell oder tipp eine andere Modell-ID ein, die dein Dienst unterstützt.

| Sprachdienst | Standardadresse | Standardmodell | Standardstimme |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | keine, du musst eine wählen |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

> **Hinweis:** OpenAI schaltet `tts-1`, `tts-1-hd` und `gpt-4o-mini-tts` am 6. Januar 2027 ab und bietet für dieses Format kein anderes Modell an. Läuft deine Sprachausgabe über OpenAI selbst, wähl vorher einen anderen Sprachdienst. Dein eigener Server ist nicht betroffen und kann den Namen `tts-1` behalten. Siehe [Abschalttermine von OpenAI](https://developers.openai.com/api/docs/deprecations).

Bei **ElevenLabs** lädt die Modellliste die Sprachmodelle, die dein Konto nutzen kann. Wähle ein normales Sprachmodell. Modell-IDs mit `ttv` sind Voice-Design-Modelle, die keinen Text vorlesen können. Wählst du eines davon, scheitert die Wiedergabe mit einer Fehlermeldung, die dich auffordert, ein Sprachmodell zu verwenden.

### PocketTTS

PocketTTS ist nicht in Marinara eingebaut. Installiere [den offiziellen PocketTTS-Server](https://github.com/kyutai-labs/pocket-tts) separat und starte ihn mit `uvx pocket-tts serve`. Marinara lädt ihn weder herunter, noch verwaltet es ihn. Der offizielle Server verwendet `http://localhost:8000`. Lass **Address** auf diesem Wert, sofern du Host oder Port nicht geändert hast. Marinara erkennt die offizielle Multipart-API `/tts`. Eigene URLs für den [OpenAI-kompatiblen PocketTTS-Wrapper](https://github.com/teddybear082/pocket-tts-openai_streaming_server) funktionieren weiterhin.

<a id="your-own-speech-server"></a>

### Dein eigener Sprachserver

Nutze **Own speech server** (eigener Sprachserver) für einen Sprachserver, den du selbst betreibst und der das Sprachformat von OpenAI akzeptiert, etwa Kokoro oder AllTalk. Marinara installiert und startet ihn nicht.

1. Klick in der oberen Leiste auf **Connections** und dann auf **Add**.
2. Klick bei den Typfiltern auf **Voice** und dann auf **Own speech server**. Die Kachel trägt die Markierung **Self-hosted**.
3. Tipp die Adresse in **Server address** (Serveradresse) ein. Das kann die `/v1`-Adresse des Servers sein, etwa `http://localhost:8880/v1`, oder seine vollständige Sprach-URL, die auf `/audio/speech` endet.
4. Braucht der Server einen Key, füge ihn in **API key (optional)** ein. Klick auf **Connect**.
5. Hake unter **Found in … — use it for:** die Option **Voice** an und klick dann auf **Done**.

Eine Adresse, die auf `/audio/speech` endet, verwendet Marinara für die Sprachausgabe so, wie du sie eingetippt hast. Bei jeder anderen Adresse hängt Marinara `/audio/speech` an den Pfad an. Ein Query-String wie `?api-version=2` bleibt bei jeder Anfrage erhalten. Die Stimmenliste und die Modellliste kommen vom selben Server.

Wenn es nicht funktioniert hat: Ein Fehler mit „TTS provider unreachable“ bedeutet, dass Marinara den Server nicht erreichen konnte. Prüf, ob der Server läuft und ob **Server address** den richtigen Host und Port enthält.

<a id="request-timeout"></a>

### Zeitlimit für Anfragen

Marinara wartet bis zu 60 Sekunden auf jede gesprochene Zeile. Ein Sprachserver auf deinem eigenen Rechner, vor allem auf einem Laptop, kann für eine lange Zeile länger brauchen. Erhöhe **Request timeout (seconds)** unter **More** (Mehr) in **Voice settings** (Stimmeinstellungen; das Reglersymbol neben **Voice** auf dem Tab **Aufgaben**). Möglich sind 10 bis 3.600 Sekunden.

Ein Audio-Konto hat ein eigenes Feld **Request timeout (seconds)**, unter **Default voice** (Standardstimme) im Fenster **Edit model** (Modell bearbeiten) seines Modells und in **Voice settings**. Chats, die über ein Audio-Konto sprechen, auch über eines, das für die Aufgabe **Voice** gewählt ist, nutzen dieses Limit. Das Limit in **Voice settings** gilt für Sprachausgabe mit diesen Einstellungen, einschließlich **Preview**. Dauert eine Zeile zu lange, nennt die Fehlermeldung, wie viele Sekunden Marinara gewartet hat und welche Einstellung du erhöhen solltest.

## Stimmen wählen

Alle Sprechenden nutzen **Shared voice** (gemeinsame Stimme), bis du einem Charakter oder einer Persona eine eigene Stimme gibst. Beide Optionen stehen im Abschnitt **Who speaks** (Wer spricht) von **Voice settings**.

<a id="one-voice-for-all"></a>

### One voice for all

Wähle die Stimme in **Shared voice**. Um die echte Stimmenliste deines Dienstes zu laden, klick auf **Refresh voices from provider** (Stimmen vom Anbieter neu laden, das Symbol mit dem Kreispfeil). Bevor du verbunden bist, zeigt die App eine kurze eingebaute Liste, damit das Feld nicht leer bleibt. Für ElevenLabs gibt es keine eingebaute Liste. Geben ElevenLabs, NanoGPT, OpenRouter oder Mistral einen Fehler zurück, zeigt Marinara ihn an.

Manche Modelle von OpenRouter, etwa Fish S3 Pro, geben keine Stimmenliste an. Marinara sendet dann keine Stimme, und das Modell spricht mit seiner eigenen.

Der offizielle PocketTTS-Server hat keinen Endpunkt für eine Stimmenliste. Marinara zeigt deshalb seine eingebauten Stimmen und daneben ein Textfeld für einen anderen eingebauten Namen oder eine unterstützte Stimmen-URL. Kompatible Wrapper-Server können eine eigene Liste liefern und eigene IDs oder Pfade annehmen.

Bei **ElevenLabs** musst du eine Stimme wählen. Marinara lädt die gesamte Bibliothek des Kontos: persönliche, Workspace-, gespeicherte und Standardstimmen. Die Auswahl hat ein Suchfeld und zeigt, wie viele Stimmen geladen sind. Sie startet auf „Select an ElevenLabs voice“, und die Wiedergabe bleibt gesperrt, bis du eine echte Stimme wählst.

Werden keine ElevenLabs-Stimmen geladen, zeigt jede Stimmenauswahl stattdessen ein Feld für eine Stimm-ID. Das passiert, wenn der API-Key fehlt, die Anfrage scheitert oder das Konto keine Stimmen hat. Eine Stimm-ID ist der Code, den ElevenLabs jeder Stimme gibt. Um eine zu finden, öffne **My Voices** (Meine Stimmen) auf der ElevenLabs-Website, klick bei einer Stimme auf die drei Punkte und dann auf **Copy voice ID** (Stimm-ID kopieren).

> **Hinweis:** Die Standardstimmen (Default voices) von ElevenLabs funktionieren ab dem 31. Dezember 2026 nicht mehr. Wenn du eine davon gespeichert hast, wähl vorher eine andere Stimme. Marinara ändert gespeicherte Stimmen nicht. ElevenLabs listet die Standardstimmen und Vorschläge für Ersatz unter [What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices) auf.

### Selected per character or persona

1. Klick in **Character and persona voices** (Charakter- und Persona-Stimmen) auf **Add voice** (Stimme hinzufügen).
2. Wähle in der linken Liste einen Charakter oder eine Persona und in der rechten Liste eine Stimme.
3. Wiederhol das für jeden weiteren Eintrag.

Die Stimme eines Charakters kannst du auch im **Character editor** im Abschnitt **Stimme** festlegen. Diese Einstellung ändert denselben Eintrag wie **Voice settings**. Solange die Charaktere eine Stimme teilen, steht im Abschnitt **All characters share one voice right now.** Klick auf **Use a voice per character**, um umzuschalten, und wähl dann eine Stimme. Über **Open Text to speech settings** öffnest du **Voice settings**. **Refresh** (Aktualisieren) in **Character and persona voices** lädt die Stimmenliste neu. Leg deine Charaktere zuerst an. Gibt es noch keine, heißt die Schaltfläche **Create character** (Charakter erstellen).

Ein Charakter ohne eigene Stimme verwendet die Stimme einer Karte mit passendem Namen, etwa die des Originals einer AU-Kopie. Andernfalls nutzt er die gemeinsame Stimme. Siehe [Charaktere anlegen und bearbeiten](../characters/creating-and-editing-characters.md).

Eine Zeile, die mit dem Namen eines Charakters im Chat oder deiner Persona und einem Doppelpunkt beginnt, etwa `Lilya: I was hoping you'd stop by!`, wird mit der Stimme dieses Charakters vorgelesen. Name und Doppelpunkt selbst werden nicht vorgelesen. Der **Convo display name** eines Charakters funktioniert genauso.

### Erzählerstimme

Erzählung ist Text, den kein einzelner Charakter spricht, etwa eine Szenenbeschreibung oder die Zeilen eines Game Masters.

1. Schalte in **Narrator voice** (Erzählerstimme) die Option **Use separate narrator voice** (eigene Erzählerstimme verwenden) ein.
2. Lass **Narrator source** (Erzählerquelle) auf **Same as character voices** (wie die Charakterstimmen) oder wähl ein anderes Sprachmodell für die Erzählung.
3. Wähle eine Stimme.

Marinara verwendet die Erzählerstimme, wenn der Sprecher einer Zeile Narrator, GM, Game Master oder System ist, in Nachrichten in Roleplay und Conversation, für den Erzähltext, den **Roleplay speaker extractor** (Sprechererkennung in Roleplay) vom Dialog trennt, sowie bei Erzählung im Game mode ohne benannten Sprecher. Bei ElevenLabs wählst du hier eine Erzählerstimme. Lässt du das Feld leer, greift die Erzählung nur dann auf eine Ersatzstimme zurück, wenn eine globale Stimme gesetzt ist.

**Narrator source** listet die Sprachmodelle deiner Audio-Konten und die Sprachdienste, die die Auswahl für **Voice** mit **This device** (Dieses Gerät) kennzeichnet, etwa **Local PocketTTS** (Lokales PocketTTS) und, sobald ein eingebautes Sprachmodell heruntergeladen ist, **Built-in model (TTS)** (eingebautes Modell). Die Erzählung spricht dann über diese Quelle und die Stimme, die du darunter wählst, während Charaktere und Personas beim Haupt-Sprachmodell bleiben. So kann etwa das eingebaute Modell die Erzählung kostenlos vorlesen, während ElevenLabs die Dialoge liest. Lässt du die Stimme leer, nutzt die Erzählung die Standardstimme dieser Quelle. ElevenLabs hat keine eigene, wähl für ElevenLabs deshalb hier eine Stimme oder setz **Default voice** an seinem Modell. Ohne eine solche Stimme kehrt die Erzählung zum Modell der Charakterstimmen zurück.

Wird dieses Konto gelöscht oder wird diese Quelle nicht mehr angeboten, etwa nachdem das eingebaute Modell entfernt wurde, kehrt die Erzählung zum Modell der Charakterstimmen und zur Erzählerstimme zurück. **Voice settings** weist unter **Narrator source** darauf hin, bis du eine andere Quelle wählst.

<a id="random-npc-voices"></a>

### Zufällige NPC-Stimmen

Diese Einstellung gibt Nebencharakteren, die der Game mode mitführt, eine der Stimmen, die du anhakst. In Conversation hat sie keine Wirkung. In Roleplay wirkt sie nur, wenn **Roleplay speaker extractor** eingeschaltet ist, und zwar bei Sprechern ohne Stimme.

1. Schalte in **Random NPC voices** (zufällige NPC-Stimmen) die Option **Choose voices for random NPCs** (Stimmen für zufällige NPCs auswählen) ein. Marinara hakt dann die Stimmen an, die als männlich oder weiblich bekannt sind.
2. Hak in **Voices for male NPCs** (Stimmen für männliche NPCs) und **Voices for female NPCs** (Stimmen für weibliche NPCs) alle deine Stimmen an, die NPCs verwenden dürfen. Werden keine ElevenLabs-Stimmen geladen, gib dort eine Stimm-ID ein und klick auf **Add voice ID** (Stimm-ID hinzufügen).

Jede Liste beginnt mit den Stimmen, deren Geschlecht bekannt ist und zur Liste passt. Danach folgen die Stimmen mit unbekanntem Geschlecht, anfangs ohne Häkchen. Deine eigenen geklonten und selbst gestalteten Stimmen gehören oft dazu. Eine solche Stimme kannst du in beiden Listen anhaken. Ist von keiner Stimme bekannt, dass sie zum Geschlecht einer Liste passt, zeigt diese Liste alle Stimmen, und anfangs sind alle angehakt.

Ein mitgeführter NPC (Nicht-Spieler-Charakter) ohne eigene Stimme bekommt eine feste Zuteilung aus der passenden Liste und behält sie für die Sitzung. Ein NPC mit zugewiesener Stimme behält diese Stimme. NPCs mit unklarem Geschlecht wählen aus beiden Listen.

Um die Stimme eines einzelnen NPCs selbst zu wählen, nutze seine Zeile im Adventure journal. Siehe [NPC-Stimmen](../game/party-and-npcs.md#npc-voices).

## Audioformat und Tempo

**Audio format** (Audioformat) ist **MP3** (Standard), **WAV** oder **PCM (converted to WAV for playback)** (zur Wiedergabe in WAV umgewandelt). Nimm WAV oder PCM für lokale Server, die kein MP3 erzeugen können. Bei ElevenLabs ist das Steuerelement ausgeblendet, dort läuft immer MP3. Bei xAI Voice erscheint es, bleibt aber wirkungslos, weil xAI immer MP3 liefert. Kann ein Modell von OpenRouter oder Mistral das gewählte Format nicht erzeugen, fordert Marinara eines an, das es erzeugen kann.

Der Bereich des Reglers **Speed** (Tempo) hängt vom Sprachdienst ab:

| Sprachdienst | Bereich |
| --- | --- |
| OpenAI-compatible | 0,25- bis 4,0-fach |
| PocketTTS | 0,25 bis 4,0 bei kompatiblen Wrappern. Der offizielle Server steuert das Tempo selbst. |
| ElevenLabs | 0,7- bis 1,2-fach. Modelle von Eleven v3 und v4 haben keine Geschwindigkeitseinstellung, deshalb ist der Regler ausgeschaltet. |
| xAI Voice | 0,7- bis 1,5-fach |
| OpenRouter | Hängt vom Modell ab. Bei einem Modell ohne Geschwindigkeitseinstellung bleibt der Regler wirkungslos. |
| Mistral | Mistral hat keine Geschwindigkeitseinstellung, deshalb bleibt der Regler wirkungslos. |

Ein gespeichertes Tempo außerhalb des Bereichs wird auf den nächstliegenden erlaubten Wert begrenzt. Bei ElevenLabs gibt es zwei weitere Steuerelemente: **Language** (Sprache) erzwingt eine Sprache oder bleibt auf **Auto detect**, und **Stability** (Stabilität) reicht von ausdrucksstärker bis gleichmäßiger.

## Auto-play

Jeder Schalter für **Auto-play** liest eine Art neuer Nachricht vor, sobald deren Generierung fertig ist. Dafür muss die Aufgabe **Voice** ein Modell haben. Alle Schalter sind anfangs aus.

- **Roleplay messages**: neue Antworten in Roleplay.
- **Conversation messages**: neue Antworten in Conversation.
- **Game narration**: neue Erzähl- und Kampfzeilen im Game mode.
- **Progressive playback**: startet bei einer Antwort aus mehreren Zeilen sofort die erste Zeile, statt auf die ganze Antwort zu warten.
- **Only read dialogues**: liest nur zitierte oder markierte Sprechzeilen und überspringt reine Erzählung.

Die automatische Wiedergabe greift genau einmal, bei der neuesten Antwort, sobald sie fertig ist. Alte Nachrichten liest sie nicht erneut vor, wenn du einen Chat wieder öffnest oder scrollst.

In Roleplay beginnt die Vorbereitung der Sprachausgabe, sobald die Hauptantwort gespeichert ist. Schreibt ein aktivierter Agent wie Prose Guardian die Antwort um, wartet Marinara auf den endgültigen Text.

### Sound-Cues in Roleplay

Liest Auto-play oder **Speak** eine Roleplay-Antwort vor, wird jeder Sound aus **Sound cues** (Sound-Cues) dort abgespielt, wo der Charakter ihn geschrieben hat, zwischen zwei gesprochenen Zeilen. Steht ein Sound mitten in einer Zeile, wird die Zeile in zwei Teilen vorgelesen, mit dem Sound dazwischen. Die nächste Zeile wartet nicht, bis der Sound zu Ende ist.

- Wird ein Sound noch erzeugt, wartet das Vorlesen bis zu 20 Sekunden auf ihn. Schlägt die Generierung des Sounds fehl, geht das Vorlesen ohne ihn weiter.
- Ist **Only read dialogues** eingeschaltet, wird ein Sound in Erzähltext, der nicht vorgelesen wird, vor der nächsten gesprochenen Zeile abgespielt.
- Bei älteren Antworten wurde nicht gespeichert, an welche Stelle ihre Sounds gehören. Deshalb liest **Speak** diese Antworten ohne Sounds vor.

Liest nichts die Antwort vor, wird jeder Sound abgespielt, sobald er fertig ist.

<a id="whispers-to-your-persona"></a>

### Geflüster an deine Persona

Liest Auto-play oder **Speak** eine Roleplay-Antwort vor, wird [Geflüster](../roleplay/commands.md#whispers-and-secrets) an deine Persona dort vorgelesen, wo der Charakter es geschrieben hat, und zwar mit der Stimme des Charakters, der die Antwort geschickt hat. Auch eine Antwort, die nur aus Geflüster an deine Persona besteht, wird vorgelesen.

- Die Stimme bekommt die Anweisung zu flüstern. Wie das klingt, hängt vom Sprachmodell ab, und manche Modelle ignorieren die Anweisung.
- Ist **Only read dialogues** eingeschaltet, wird Geflüster ohne Anführungszeichen vollständig vorgelesen.
- **Roleplay speaker extractor** bekommt das Geflüster nicht. In **Voice script & takes** (Sprechtext und Aufnahmen) hat es trotzdem eine eigene Zeile, die du dort bearbeiten kannst.
- Geflüster an einen Charakter wird nie vorgelesen, auch nicht, wenn du **Reveal a secret** (ein Geheimnis aufdecken) gewählt hast.

### Textfilter und Emotionsanweisungen

Diese Filter gelten für die manuelle und die automatische Wiedergabe, einschließlich Game-Erzählung und Sprechererkennung in Roleplay. Codeblöcke, Emojis und Sticker werden standardmäßig übersprungen. Die anderen beiden Filter sind anfangs aus.

- **Skip text inside HTML and custom tags** (Text in HTML- und eigenen Tags überspringen): entfernt den eingeschlossenen Text, etwa einen verborgenen Block `<simulation>...</simulation>`. Sprecher-Tags für die Stimmenwahl bleiben erhalten.
- **Skip fenced code blocks** (abgegrenzte Codeblöcke überspringen).
- **Skip text inside square brackets** (Text in eckigen Klammern überspringen).
- **Skip emojis and stickers** (Emojis und Sticker überspringen): lässt Emojis, Emoji-Codes wie `:wave:` und Sticker weg. Eine Nachricht, die nur aus Emojis oder Stickern besteht, wird nicht vorgelesen.

Schalte **Roleplay speaker extractor** ein, damit **Enable emotion indicators** (Emotionshinweise aktivieren) erscheint. Damit kommen Sprechanweisungen hinzu, ohne dass sich der Wortlaut der Dialoge ändert. Sind die Emotionshinweise eingeschaltet, geht Text in eckigen Klammern an den Sprachdienst, auch wenn **Skip text inside square brackets** eingeschaltet ist. Das kann auch Notizen einschließen. Sollen Notizen in Klammern nicht vorgelesen werden, schalte die Emotionshinweise aus und lass das Überspringen eingeschaltet. Anweisungen wie `[Low, steady voice, restrained urgency]` bleiben vollständig, wenn eine lange Zeile aufgeteilt wird. Bekannte Sprecher- und Szenenmarkierungen werden weiterhin entfernt. Das Sprachmodell entscheidet, wie es jede Anweisung umsetzt. Ist für die Aufgabe **Voice** ein Modell gewählt und sind **Game narration** und die Emotionshinweise eingeschaltet, können auch Szenen-, Party- und Kampfdialoge im Game mode Anweisungen enthalten.

## Eine einzelne Nachricht vorlesen

Sobald für die Aufgabe **Voice** ein Modell gewählt ist, erscheint bei jeder Charakter- oder Erzählernachricht unter **More actions** die Schaltfläche **Speak** (ein Lautsprechersymbol).

- Klick auf **Speak**, um die Nachricht vorzulesen. Während das Audio geladen wird, zeigt die Schaltfläche einen Ladezustand.
- Ist **Roleplay speaker extractor** eingeschaltet, lässt **Speak** bei einer Roleplay-Antwort zuerst die Sprechererkennung ermitteln, wer welche Zeile sagt, sofern Auto-play das nicht schon erledigt hat. Das ist eine zusätzliche Anfrage, und während der Wartezeit zeigt die Schaltfläche den Ladezustand.
- Ein erneuter Klick während der Wiedergabe stoppt sie. Der Tooltip lautet dann **Stop speaking**.
- Eine Nachricht ohne lesbaren Text, etwa nur mit einem Bild oder, bei eingeschaltetem **Skip emojis and stickers**, nur mit Emojis und Stickern, zeigt **No dialogue to speak** und bleibt deaktiviert. Ist **Roleplay speaker extractor** eingeschaltet, bleibt **Speak** bei einer Roleplay-Antwort, die nur aus Emojis oder Stickern besteht, aktiviert, liest aber nichts vor.

In Roleplay hat **Voice controls** (Stimmsteuerung, das Kopfhörersymbol) unter **More actions** weitere Schaltflächen. Während eine Nachricht gesprochen wird, zeigt es **Pause speaking**, **Resume speaking** und **Restart speaking**. Dort liegt auch der Regler **Line volume** (Zeilenlautstärke) von 0 bis 100 Prozent (Standard 50). Er ist unabhängig vom Mischpult im Game mode und von der Anruflautstärke in Conversation.

Wenn es nicht funktioniert hat, sieh unter [Fehlerbehebung](#troubleshooting) nach.

## Zwischengespeicherte Clips

Marinara legt generiertes Audio in deinem Browser ab, damit dieselbe Zeile nicht zweimal generiert wird. Der Abschnitt **Cached clips** (zwischengespeicherte Clips) in **Voice settings** zeigt Anzahl und Gesamtgröße in Echtzeit. Klick auf **Export cached TTS clips** (zwischengespeicherte TTS-Clips exportieren, das Download-Symbol), um alle zwischengespeicherten Clips als einzelne Audiodateien zu sichern. Der Cache entfernt seine ältesten Clips von selbst. In Roleplay löscht **Clear cached voice** (zwischengespeicherte Stimme löschen) in **Voice controls** einer Nachricht die Clips dieser Nachricht. Eine Schaltfläche, die den ganzen Cache leert, gibt es nicht. Lösch deine Browserdaten, um ihn zu leeren.

## TTS in den einzelnen Chat-Modi

- **Roleplay** nutzt den Schalter **Roleplay messages** und die **Speak**-Steuerung. Siehe [Roleplay mode: Erste Schritte](../roleplay/getting-started.md).
- **Conversation** nutzt den Schalter **Conversation messages** und **Speak**, ohne **Voice controls**. Audioanrufe sind in [Audio- und Videoanrufe in Conversation](../conversation/calls.md) beschrieben.
- **Game mode** nutzt den Schalter **Game narration**. Sein Mischpult hat einen Kanal **TTS** neben **Master**, **Music**, **Sound effects** und **Ambient**. Er regelt die Lautstärke des gesprochenen Spiel-Audios und startet bei 100 Prozent. Siehe [Die Bedienelemente des Spiels](../game/getting-started.md#the-games-controls).

### Phonetic name (Aussprache in Anrufen)

Spricht die Stimme einen Charakter- oder Persona-Namen falsch aus, füge einen **Phonetic name** (phonetischer Name) hinzu und tipp ein, wie er klingen soll. Im **Character editor** liegt das Feld im Abschnitt **Stimme**. Im **Persona editor** steht es bei den Basisangaben. Der phonetische Name wird nur bei Audio- und Videoanrufen in Conversation und in der **Preview** des Abschnitts **Stimme** gesprochen. **Speak**, die automatische Wiedergabe und die Erzählung im Game mode ignorieren es.

<a id="troubleshooting"></a>

## Fehlerbehebung

- **Es wird nichts vorgelesen**: Prüf, ob **Voice** auf dem Tab **Aufgaben** nicht unter **Off** steht. Prüf dann den passenden Schalter für **Auto-play** oder nutze **Speak** an einer Nachricht.
- **Die Zeile Voice zeigt The voice account is missing**: Das Konto hinter dem Sprachmodell wurde gelöscht oder lässt sich nicht verwenden. Wähl ein anderes Sprachmodell. Siehe [Ein Voice-Modell aus einem Konto verwenden](#use-a-voice-model-from-an-account).
- **Keine Stimmen in der Liste**: Prüf, ob die Zeile **Voice** ein Modell und einen gültigen Key hat, und klick auf **Refresh voices from provider**. Der offizielle PocketTTS-Server nutzt Marinaras eingebaute Liste. Bei einem kompatiblen PocketTTS-Wrapper prüfst du, ob `<Address>/v1/voices` antwortet. Bei ElevenLabs kannst du stattdessen eine Stimm-ID eingeben. Siehe [One voice for all](#one-voice-for-all).
- **ElevenLabs spricht nicht**: Wähl eine echte Stimme, nicht den Platzhalter „Select an ElevenLabs voice“. Prüf, ob das Modell ein Sprachmodell ist und kein Voice-Design-Modell, dessen ID `ttv` enthält.
- **Eine Fehlermeldung sagt, dass die ElevenLabs-Stimme nicht mehr verfügbar oder ihre ID falsch ist**: ElevenLabs hat diese Stimme nicht. Wähl eine andere Stimme oder prüf die eingegebene ID.
- **Eine Zeile bricht mit „No audio after 60 s“ ab**: Der Sprachserver braucht mehr Zeit. Erhöhe **Request timeout (seconds)** an der Stelle, die die Fehlermeldung nennt. Siehe [Zeitlimit für Anfragen](#request-timeout).
- **Ein selbst gehosteter Server auf einer lokalen Adresse wird blockiert**: Schalte `TTS_LOCAL_URLS_ENABLED` in `.env` ein. Damit erreicht Marinara lokale oder private Adressen für ElevenLabs-artige Server. PocketTTS und OpenAI-kompatible Server, etwa ein **Own speech server**, brauchen das nicht. Siehe [Referenz zur Server-Konfiguration](../CONFIGURATION.md).
- **Schnell testen**: Klick in **Voice settings** auf **Preview**, um mit deinen aktuellen Einstellungen eine kurze Hörprobe abzuspielen.

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## Musik und Soundeffekte

Für die Generierung von Musik und Soundeffekten wird ein separates Konto für **Musik & Soundeffekte** verwendet, nicht die Aufgabe **Stimme**. Wie du eines einrichtest, auch mit einem eigenen kompatiblen Audioserver, steht unter [Musik und Soundeffekte generieren](music.md#generate-music-and-sound-effects).

<a id="gacha-forge-dialogue-and-audio"></a>

### Dialoge und Audio in Gacha Forge

Gacha Forge verwendet das für die Aufgabe **Voice** gewählte Konto und dessen Stimmenzuweisungen pro Charakter.

- Schalte **Read character dialogue** (Charakterdialoge vorlesen) ein, um Dialoge importierter Charaktere mit zugewiesener Stimme vorlesen zu lassen. Die Option steht bei einer neuen Welt im Einrichtungsschritt **Lore** (Hintergrundwissen) und bei einer bestehenden Welt in den eigenen Welteinstellungen von Gacha Forge. Generierte Einheiten ohne Engine-Charakter-ID, NPCs und Charaktere ohne Stimme bleiben stumm, solange du nicht auch **Voice other characters** (andere Charaktere vertonen, standardmäßig aus) neben dieser Option in den Welteinstellungen einschaltest. Das nutzt die Stimmen aus [Zufällige NPC-Stimmen](#random-npc-voices). Erzähltext und Gedanken bleiben immer stumm. Gacha Forge gibt einer Einheit nie allein wegen übereinstimmender Namen die Stimme eines anderen Charakters.
- Ein gewähltes Audio-Konto lässt sich verwenden, wenn die Aufgabe **Voice** nicht auf **Off** steht.
- Die mitgelieferte Game-Musik und die Soundeffekte brauchen kein Generierungskonto. Um neue Titel zu komponieren, schalte in Gacha Forge **Generate music and sound effects** (Musik und Soundeffekte generieren) ein und wähle unter **Audio connection** (Audioverbindung) ein Konto für Music & sound effects. Dieses Feld erscheint, wenn die Generierung eingeschaltet ist. Titel für Home, Kampf, Boss, Story-Szenen und Charaktergeschichten werden beim ersten Bedarf erzeugt und danach wiederverwendet. Diese Anfragen laufen über dein Konto bei dem jeweiligen Dienst. Siehe [Musik und Soundeffekte generieren](music.md#generate-music-and-sound-effects).
- Die Stummschaltung oben rechts schaltet Musik, Dialoge und Soundeffekte gemeinsam stumm. Die visuellen Einstellungen von Gacha Forge haben getrennte Lautstärkeregler für alle drei, auch bis auf null, und dazu die Pause beim automatischen Weiterblättern (standardmäßig **3 Sekunden**, nach dem Einblenden des Textes und einem möglichen gesprochenen Dialog). Entscheidungen warten weiterhin auf den Spieler. Gesprochene Dialoge werden abgebrochen, wenn du eine Szene verlässt. Beim Verlassen der Welt stoppt ihr Audio.

## Weiterführende Anleitungen

- [Audio- und Videoanrufe in Conversation](../conversation/calls.md)
- [Lippensynchronisation mit Sprachausgabe](../agents/avatars.md#lip-sync-with-text-to-speech) für 2D- und 3D-Avatare
- [Roleplay mode: Erste Schritte](../roleplay/getting-started.md)
- [Game mode: Erste Schritte](../game/getting-started.md)
- [Unterstützte KI-Anbieter](../connections/providers-reference.md)
- [Charaktere anlegen und bearbeiten](../characters/creating-and-editing-characters.md)
- [Referenz zur Server-Konfiguration](../CONFIGURATION.md)
