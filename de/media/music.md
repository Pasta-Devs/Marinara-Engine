# Music DJ: Spotify, YouTube und lokale Musik

**Music DJ** spielt Hintergrundmusik, die zu deiner Szene passt. In dieser Anleitung erfährst du, wie du Spotify, YouTube oder eigene Audiodateien einrichtest, den Musikplayer bedienst und Musik in Game mode und Conversation nutzt.

Music DJ spielt Songs, die es schon gibt. Wie Marinara neue Musik und Soundeffekte komponiert, erfährst du unter [Musik und Soundeffekte generieren](#generate-music-and-sound-effects).

## Was Music DJ ist

**Music DJ** ist ein optionaler Agent zum Herunterladen. Ein Agent ist ein Helfer, der im Hintergrund eines Chats mitläuft. Nach jeder Antwort kann Music DJ die Stimmung der Szene lesen und passende Musik spielen.

Bevor du loslegst: Öffne **Agents** (Agenten), wähle **Agent organizer** (Agentenverwaltung) und installiere **Music DJ**. Nach der Installation ist er aus. Du schaltest ihn für einen Chat ein wie jeden anderen Agenten. Er funktioniert in Roleplay-Chats, im Game mode über einen eigenen Schalter ([Music DJ im Game mode](#music-dj-in-game-mode)) und in Conversation über den Befehl **Music** ([Der Music-Befehl in Conversation](#the-conversation-music-command)).

Er spielt aus drei Quellen. Der optionale Agent **Procedural Music** bringt eine vierte mit, **Procedural**, die ihre eigene Musik komponiert.

| Quelle | Konto nötig | Kosten | Am besten für |
| --- | --- | --- | --- |
| **Spotify** | Eigenes Spotify-Konto, zum Abspielen außerdem Spotify Premium | Einrichtung kostenlos, Abspielen nur mit Premium | Echte, namentlich genannte Songs auf deinen eigenen Geräten |
| **YouTube** | Ein kostenloser Google-API-Key | Kostenlos | Wiedergabe ohne Login und ohne Premium |
| **Custom** | Keins | Kostenlos | Deine eigenen Audiodateien |

Die aktive Quelle zeigt der kleine **Music player** (Musikplayer), der oben in der Leiste angeheftet ist. Auf dem Handy und in schmalen Fenstern wird daraus ein kleines rundes, schwebendes Widget, das du verschieben kannst.

Eingerichtet wird Music DJ an einer einzigen gemeinsamen Stelle. Öffne rechts das Panel **Agents** und dann **Music DJ**. Du kannst auch auf das Zahnrad im Miniplayer klicken (Tooltip **Music DJ setup**).

### Musikquelle auswählen

Im Editor von **Music DJ** hat das Feld **Music player** für jede Quelle eine Schaltfläche: **Spotify**, **YouTube** und **Custom**. Eine Zeile darunter zeigt, welcher Player gerade aktiv ist, zum Beispiel „Visible player: Spotify. Saved provider: Spotify.“ Diese Auswahl gilt app-weit und wird nicht pro Chat gespeichert. Der Ordner, aus dem **Custom** spielt, kann sich aber je nach Chat oder Charakter unterscheiden. Siehe [Einen anderen Ordner für einen Chat oder Charakter nutzen](#use-a-different-folder-for-a-chat-or-character).

## Spotify einrichten

Spotify läuft über deine eigene, kostenlose Spotify-Entwickler-App. Du fügst nur eine **Spotify Client ID** ein. Ein Client Secret gibt es nicht.

1. Such im Editor von **Music DJ** das Feld **Spotify connection** (Spotify-Verbindung).
2. Öffne das **Spotify Developer Dashboard** über den Link in der App.
3. Lege eine neue App an und wähle „Web API“.
4. Trag bei den Redirect URIs der App genau die Weiterleitungsadresse ein, die Marinara in Schritt 3 des Einrichtungsfelds in der App anzeigt. Eine Weiterleitungsadresse ist die Adresse, an die Spotify dich nach dem Login schickt.
5. Kopiere die **Client ID** und füge sie in **Spotify Client ID** ein.
6. Speichere den Agenten und klick dann auf **Connect Spotify account** (Spotify-Konto verbinden).

Es öffnet sich ein Fenster für Spotify-Login und Berechtigung. Nach deiner Bestätigung zeigt es kurz eine Erfolgsseite und schließt sich. Marinara zeigt eine grüne Plakette **Connected to Spotify**. **Disconnect** (Trennen) löscht die gespeicherte Verbindung.

> **Hinweis:** Für Abspielen, Pausieren, Überspringen und Lautstärke ist Spotify Premium (der kostenpflichtige Tarif) nötig. Ein kostenloses Konto lässt sich verbinden. Tokens werden automatisch erneuert.

Wenn es nicht funktioniert hat: Auf einem anderen Rechner kann das Login-Fenster fehlschlagen (siehe unten). Prüf sonst, ob die Weiterleitungsadresse genau übereinstimmt.

### Spotify-Geräte

Spotify spielt über ein Gerät ab, etwa dein Handy, die Spotify-App auf dem Desktop oder einen Player in der App.

- Am Desktop klickst du auf das Laptop-Symbol im Miniplayer (**Enable Marinara player** oder **Use Marinara player**), um den Browser-Tab in ein Spotify-Gerät namens „Marinara Engine“ zu verwandeln. Das Streamen im Tab setzt Premium voraus.
- Auf dem Handy bevorzugt der Player das Spotify-Gerät des Handys. Die Musik läuft also auf dem Handy und nicht in einem Tab im Hintergrund.
- Erlaubt ein Gerät keine Fernsteuerung der Lautstärke, ersetzt **Use device volume** den Regler. Nutze dann die Lautstärketasten des Geräts.

### Spotify auf einem anderen Rechner

Spotify akzeptiert nur sichere `https://`-Weiterleitungsadressen oder die Loopback-Adresse `http://127.0.0.1` (derselbe Rechner). Läuft Marinara auf einem anderen Rechner über einfaches `http`, kann das Login-Fenster fehlschlagen. Zwei Lösungen:

- Öffne während des Verbindens „Browser couldn't reach the callback?“ unter **Connect Spotify account**. Kopiere die vollständige Adresse aus dem fehlgeschlagenen Fenster, füge sie in das Feld ein und klick auf **Complete connection** (Verbindung abschließen).
- Oder lege eine feste Weiterleitungsadresse als Umgebungsvariable fest (eine Servereinstellung, die beim Start gelesen wird):

```text
SPOTIFY_REDIRECT_URI=https://your-address/api/spotify/callback
```

Siehe die [Referenz zur Server-Konfiguration](../CONFIGURATION.md).

### Festlegen, wo Spotify Songs aussucht (Roleplay)

Läuft Music DJ in einem Roleplay-Chat, hat seine Karte eine Liste **Spotify source** (Spotify-Quelle).

- **Liked Songs**: zuerst aus deinen gespeicherten Titeln wählen.
- **Playlist**: innerhalb einer Playlist bleiben, die du in der Liste **Playlist** auswählst.
- **Artist**: im Umfeld eines Interpreten suchen, den du im Feld **Artist** einträgst.
- **Any Spotify**: den DJ die Spotify-Suche nutzen lassen, wenn sich eine Suche für die Szene eignet.

<a id="set-up-youtube"></a>

## YouTube einrichten

Der YouTube-Modus braucht einen kostenlosen YouTube-Data-API-Key. Ein API-Key ist ein geheimer Code, mit dem Marinara einen Dienst für dich nutzen darf. Ein YouTube-Login oder Premium ist nicht nötig.

1. Such im Editor von **Music DJ** das Feld **YouTube connection** (YouTube-Verbindung).
2. Öffne die **Google Cloud Console** über den Link in der App und lege ein Projekt an oder wähle eines aus.
3. Aktiviere die **YouTube Data API v3**.
4. Geh zu Credentials, Create credentials, API key.
5. Füge den Key in **YouTube Data API key** ein.
6. Klick auf **Save key** (Key speichern). Danach heißt die Schaltfläche **Update key**, und eine grüne Plakette „API key configured“ erscheint. **Remove** löscht den Key.

Lass den Key ohne Einschränkung, oder beschränke ihn ausschließlich nach API auf YouTube Data API v3. Beschränke ihn nicht nach HTTP-Referrer. Die Suche läuft auf dem Server, eine Referrer-Beschränkung würde sie also blockieren. Laut App reicht das kostenlose Kontingent (etwa 100 Suchen am Tag) für einen persönlichen DJ völlig aus. Diese Zahl stammt aus dem Text der App und kann sich ändern. Dein Key bleibt verschlüsselt auf dem Server.

## Eigene Musikdateien nutzen

Der Custom-Modus spielt Audiodateien von dem Rechner ab, auf dem Marinara läuft. Unterstützt werden `.mp3`, `.ogg`, `.wav`, `.flac`, `.m4a`, `.aac` und `.webm`.

Such im Editor von **Music DJ** den Bereich **Custom music library**. Er hat genau einen Schalter: **Use game assets music folder**.

- **On**: Der Custom-Modus liest Audiodateien, die du in Game assets hochgeladen hast, Marinaras Asset-Bibliothek für den Game mode. Über **Game assets music folder** wählst du einen Ordner. Trag `music` für die ganze Bibliothek ein oder einen Unterordner wie `music/combat`. **Open folder** öffnet ihn auf dem Server-Rechner.
- **Off**: Der Custom-Modus liest einen Ordner auf dem Server-Gerät. Mit **Select folder** öffnest du eine Ordnerauswahl auf dem Server-Rechner, oder du fügst den Pfad in **Default music folder on this device** ein. Jeder Chat ohne eigenen Ordner nutzt diesen Standardordner.

Für die Wiedergabe aus einem Ordner außerhalb von Game assets ist lokaler Zugriff auf dem Server nötig. Um einen eingetippten Ordnerpfad zu speichern, brauchst du denselben Zugriff wie für die Ordnerauswahl. Von einem anderen Gerät ohne Login oder Admin-Secret kann beides blockiert sein. Siehe [Fernzugriff: Anmeldung und IP-Allowlist](../REMOTE_ACCESS.md).

<a id="use-a-different-folder-for-a-chat-or-character"></a>

### Einen anderen Ordner für einen Chat oder Charakter nutzen

Ein Chat oder ein Charakter kann einen eigenen Musikordner haben, sodass jede Geschichte ihren eigenen Soundtrack bekommt. Aus dem Ordner eines Charakters spielt Music DJ in jedem Chat, in dem dieser Charakter der einzige Charakter ist.

1. Öffne den Chat und seine **Chat settings** (Chat-Einstellungen).
2. Ist in den **Music DJ**-Einstellungen der Player **Custom** ausgewählt, öffne **Apply to** (Anwenden auf) und wähle, wo der Ordner gespeichert wird.
3. Klick auf **Choose folder** (Ordner wählen) oder füge den Pfad in **Music folder on this device** ein.

| Apply to | Welche Chats den Ordner nutzen |
| --- | --- |
| **This chat** | Nur dieser Chat. Eine Verzweigung startet mit demselben Ordner und kann ihn ändern. |
| Der Name des Charakters | Jeder Chat, in dem dieser Charakter der einzige Charakter ist. Erscheint nur in einem Chat mit einem einzigen Charakter. |
| **All chats (default)** | Jeder Chat ohne eigenen Ordner. Das ist der Standardordner aus dem Editor von **Music DJ**. |

Music DJ nimmt den ersten Ordner, den er findet: den Ordner dieses Chats, dann den Ordner des Charakters, dann den Standardordner. Ein Gruppenchat nutzt nie den Ordner eines Charakters. Music DJ spielt auch dann aus dem Ordner eines Chats oder Charakters, wenn die Standardquelle Game assets ist.

Solange ein Chat aus Game assets spielt (er hat keinen eigenen Ordner auf diesem Gerät), zeigt **This chat** zusätzlich das Feld **Game assets music folder**. Trag einen Unterordner von Game assets wie `music/combat` ein, um diesen Unterordner nur in diesem Chat abzuspielen. Lass das Feld leer, um den Standardordner zu nutzen.

**In use:** zeigt den Ordner, aus dem dieser Chat spielt, und woher er kommt: **This chat**, **From** mit dem Namen des Charakters oder **Default**.

- **Use default** (Standard verwenden) entfernt den Ordner dieses Chats. Der Chat spielt dann aus dem Ordner des Charakters oder aus dem Standardordner.
- **Unlink from** (Trennen von) mit dem Namen des Charakters entfernt den Ordner des Charakters aus allen Chats.

Dieselbe Auswahl **Apply to** erscheint, wenn du Music DJ zu einem Chat hinzufügst. Der eigene Ordner eines Chats fehlt in Chat-Exporten, Einstellungsprofilen und Dateien aus **Export profile** (Profil exportieren). Agenten-Exporte lassen den Standardordner und die Charakterordner weg. Jeder Pfad zeigt auf Dateien auf diesem Server sodass der Pfad auf einem anderen Server nicht funktionieren würde.

## Den Musikplayer bedienen

Der **Music player** ist am Desktop eine Plakette in der oberen Leiste und auf dem Handy ein verschiebbares Widget. Zum Ein- oder Ausblenden öffnest du **Settings → General → App behavior** (Einstellungen → Allgemein → App-Verhalten) und schaltest **Music player** um. Standardmäßig ist er an. Solange weder Music DJ noch Procedural Music installiert ist, bleibt der Schalter aus und der Player ausgeblendet.

In einem frischen Profil startet die Quelle als **YouTube**. Ändern lässt sie sich über den runden Quellen-Umschalter am Player (Tooltip „Switch to ... player“), über die Schaltflächen **Music player** im Editor oder über die **Music DJ**-Einstellungen eines Chats.

Der Player zeigt Cover oder Vorschaubild des Titels sowie Titel und Interpret oder Kanal. Welche Bedienelemente es gibt, hängt von der Quelle ab.

- **Spotify**: Zufallswiedergabe, **Previous**, Play oder Pause, **Next**, Wiederholung, Lautstärke mit Stummschaltung, **DJ**, die Laptop-Schaltfläche **Marinara player** und das Zahnrad **Music DJ setup**. Ist Spotify nicht verbunden, steht im Player „Spotify not connected“. Klick auf das Zahnrad, um es zu verbinden.
- **YouTube**: Play oder Pause, ein Pfeil, der ein kleines 16:9-Videopanel öffnet, **Stop** sowie Lautstärke mit Stummschaltung.
- **Custom**: Play oder Pause, **Stop** und Lautstärke mit Stummschaltung.

Wenn die Android- oder die iPhone-App Marinara auf dem Gerät selbst ausführt, spielt YouTube nur, solange du den Player siehst. Der Player öffnet sich mit dem ersten Song unter der oberen Leiste. Er pausiert, wenn etwas ihn verdeckt, wenn du die App verlässt oder wenn du auf **Pause and hide video** (Video pausieren und ausblenden) klickst, und spielt weiter, sobald du ihn wieder siehst. Der Player in der iPhone-App hat keinen Lautstärkeregler, weil iOS die App die Lautstärke von YouTube nicht ändern lässt. Nutz die Lautstärketasten an deinem iPhone oder iPad.

## DJ Mari: Playlists von der KI

Die Schaltfläche **DJ** im Spotify-Miniplayer („DJ Mari composes a playlist for you!“) baut eine Playlist zu einem Thema. DJ Mari lässt dein verbundenes KI-Modell sie aus deiner Persona, deinem meistgenutzten Charakter und den jüngsten Chats aus allen Gesprächen zusammenstellen. Die gefundenen Songs landen in einer neuen Spotify-Playlist namens „DJ Mari“ plus dem heutigen Datum, deren Wiedergabe sofort startet.

Dafür braucht DJ Mari zwei Dinge.

- Ein Modell, das dem Agenten **Music DJ** zugewiesen ist. Ohne eines siehst du „Configure a model connection on the Music DJ agent before using DJ Mari.“ Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).
- Mindestens 25 passende Spotify-Songs. DJ Mari wählt bis zu 50 Songs. Bei weniger als 25 Treffern bittet DJ Mari dich, mehr Liked Songs hinzuzufügen und es erneut zu versuchen.

Klappt es, siehst du „DJ Mari playlist is ready“ mit einer Schaltfläche **Open playlist** (Playlist öffnen).

<a id="music-dj-in-game-mode"></a>

## Music DJ im Game mode

Der Game mode hat eigene Hintergrundmusik aus Game assets. Willst du stattdessen Music DJ nutzen, schalte in der Game-Einrichtung den Schalter **Music DJ** ein („Use the Music DJ for this game instead of local music assets“). Standardmäßig ist er aus. Die Game-Einrichtung fragt nur nach der **Music source** (Musikquelle) von Spotify. Dieselben Optionen **Spotify**, **YouTube** und **Custom** samt Feldern wie in Roleplay stehen in den **Chat settings** des Spiels auf der Karte **Music DJ**.

Mit Spotify stellt der Server nach jeder Szene aus deiner gewählten Quelle eine kurze Liste echter Songkandidaten zusammen, und die KI wählt einen Song aus dieser Liste. So kann sich die KI keinen Song ausdenken. Der Game mode spielt immer einen Song in Schleife. Für eine neue Auswahl zur aktuellen Szene öffnest du **Game controls** (Spielsteuerung) und wählst **Retry Music DJ**. Siehe [Die Bedienelemente des Spiels](../game/getting-started.md#the-games-controls).

<a id="the-conversation-music-command"></a>

## Der Music-Befehl in Conversation

In Conversation lässt sich Music DJ nicht als Agent hinzufügen. Charaktere spielen Songs stattdessen über den Befehl **Music** ab.

1. Öffne den Bereich **Commands** (Befehle) des Chats und schalte den Hauptschalter **Commands** ein.
2. Schalte **Music** ein („Let characters play songs through the active music player“).

Dann kann ein Charakter einen Song für Spotify nennen oder einen Titel für YouTube beschreiben, und Marinara spielt ihn über die aktive Quelle ab. Music DJ muss installiert sein, aber in keinem Chat eingeschaltet. Der Befehl braucht nur ein verbundenes Spotify oder einen gespeicherten YouTube-Key. Ist Spotify nicht verbunden oder fehlt die Wiedergabeberechtigung, bewirkt ein Spotify-Song-Befehl nichts und zeigt keinen Fehler an.

<a id="generate-music-and-sound-effects"></a>

## Musik und Soundeffekte generieren

Marinara kann auch ohne Music DJ neue Instrumentalmusik und Soundeffekte komponieren. Der Game mode und Gacha Forge erzeugen beides, und die **Sound cues** (Sound-Cues) in Roleplay erzeugen Soundeffekte. Dafür brauchst du ein Konto vom Typ **Music & sound effects** (Musik und Soundeffekte) von ElevenLabs, SunoAPI oder deinem eigenen kompatiblen Server. Um eines hinzuzufügen, öffne **Connections → Add account** (Verbindungen → Konto hinzufügen) und klick auf **Music**. Siehe [Ein Konto für Musik und Soundeffekte hinzufügen](../connections/connecting-to-a-provider.md#adding-a-music--sound-effects-account) und [Generierte Soundeffekte und Musik](../game/game-assets.md#generated-sound-effects-and-music).

<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

### Game-Musik und Soundeffekte auf einem kompatiblen Audioserver

1. Klick unter **Verbindungen → Konto hinzufügen** auf **Musik** und dann auf **Eigener Musikserver**. Gib die **Serveradresse** und den Schlüssel ein und klick auf **Verbinden**. Der Modell-Editor des Kontos öffnet sich. Um stattdessen ein vorhandenes Konto für **Musik & Soundeffekte** zu ändern, öffne es mit **Modell bearbeiten** und wähle **Eigener kompatibler Server**.
2. Prüfe Adresse und Schlüssel und gib das Modell für deinen Musik- oder Soundeffektserver ein.
3. Setze **API-Format der Generierung** und trag die Endpunktpfade ein, die dein Server bereitstellt. Bei leerem Pfad bleibt diese Fähigkeit nicht verfügbar.
4. Schalte **Musikgenerierung**, **Soundeffektgenerierung** oder beides ein.
5. Wähle dieses Konto in der Game-Einrichtung oder den Audioeinstellungen des Spiels. Lass dein Sprachkonto separat in den Stimmeinstellungen der Aufgabe **Stimme** ausgewählt (siehe [Text to speech (TTS) einrichten](tts-setup.md)).

Endpunktpfade werden an die Base URL des Kontos angehängt. Für `http://localhost:8002/v1` nimm `chat/completions`, um `/v1/chat/completions` zu erreichen. Lokale HTTP-Endpunkte brauchen `TTS_LOCAL_URLS_ENABLED=true` in `.env`.

Zwei API-Formate werden unterstützt:

- **Prompt-JSON → MP3-Audio** sendet `{ "model": "your-model", "prompt": "the requested sound", "duration": 5, "response_format": "mp3" }` und erwartet MP3-Bytes. Game-Musik nutzt die Dauer des Kontexttitels (standardmäßig 120 Sekunden). Soundeffekte fordern 5 Sekunden an. Für NanoGPT nimm die Adresse `https://api.nano-gpt.com/api/v1` und den Endpunktpfad `audio/speech`. NanoGPT bekommt den Prompt in dem Feld, das der Dienst ausliest, und hat kein Feld für die Länge. Wie lang ein Titel wird, bestimmt deshalb das Modell, etwa `google/lyria-4`.
- **Chat Completions → eingebettetes Audio (ACE-Step-kompatibel)** sendet `model`, einen Nutzer-Eintrag in `messages`, `stream: false` und `audio_config` mit `duration`, `instrumental: true` und `format: "mp3"`. Es nimmt eingebettete MP3-Daten aus `choices[0].message.audio` an: entweder ein ACE-Step-Audio-URL-Array mit einer Base64-Daten-URL oder ein Objekt mit Base64-`data`. Siehe die [Schnittstellenbeschreibung der ACE-Step-kompatiblen API](https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/Openrouter_API_DOC.md). Entfernte Ergebnis-URLs und asynchrone Auftrags-APIs werden nicht unterstützt.

Schalte nur ein, was dein Server implementiert. Ein OpenAI-kompatibler Sprachendpunkt allein bedeutet nicht, dass er Musik oder Soundeffekte unterstützt. Ein Dienst wie Infermatic muss eines dieser Formate bereitstellen oder einen Adapter liefern. Für die native Generierung über ElevenLabs oder SunoAPI nutze diese Quelle unter **Musik & Soundeffekte**. Siehe die [Kontenreferenz](../connections/providers-reference.md#music--sound-effects).

Generierte Kontextmusik wird einmal pro Gebiet oder Begegnungsstufe komponiert und wiederverwendet. Wiederholte Soundeffekte nutzen den Audio-Cache. Nach einem Generierungsfehler bleibt das zwischengespeicherte Audio verfügbar, und du kannst es erneut versuchen.

## Fehlerbehebung

- **Der Miniplayer fehlt**: Schalte **Music player** unter **Settings → General → App behavior** ein.
- **Spotify spielt nichts ab**: Die Wiedergabe braucht Spotify Premium und ein aktives Spotify-Gerät. Öffne die Desktop-App auf einem Gerät oder klick am Desktop auf **Enable Marinara player**.
- **Das Spotify-Login-Fenster schlägt auf einem anderen Rechner fehl**: Nutze das Einfügefeld unter „Browser couldn't reach the callback?“ oder setze `SPOTIFY_REDIRECT_URI` auf dem Server.
- **Die YouTube-Suche schlägt fehl**: Prüf, ob die **YouTube Data API v3** für dein Projekt aktiviert und der Key nicht nach HTTP-Referrer beschränkt ist. Ist das Tageskontingent erreicht, versuch es am nächsten Tag oder nimm einen anderen Key.
- **Über Fernzugriff spielt eigene Musik aus einem Geräteordner nicht ab, oder ein eingetippter Ordnerpfad lässt sich nicht speichern**: Beides braucht lokalen Zugriff auf dem Server. Siehe [Fernzugriff: Anmeldung und IP-Allowlist](../REMOTE_ACCESS.md).
- **Ein Chat spielt Musik aus dem falschen Ordner**: Prüf **In use:** in den **Music DJ**-Einstellungen des Chats. Der Ordner aus **This chat** übersteuert den Ordner des Charakters. Klick also auf **Use default**, um wieder den Ordner des Charakters zu nutzen.
- **Der Song-Befehl eines Charakters bewirkt in Conversation nichts**: Verbinde Spotify oder speichere einen YouTube-Key, und prüf, ob die Schalter **Commands** und **Music** an sind.

## Verwandte Anleitungen

- [Referenz der herunterladbaren Agenten](../agents/built-in-agents.md)
- [Agenten: KI-Helfer für deine Chats](../agents/agents-overview.md)
- [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md)
- [Game assets](../game/game-assets.md)
- [Conversation mode: Erste Schritte](../conversation/getting-started.md)
