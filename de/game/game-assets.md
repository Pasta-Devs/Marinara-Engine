# Game-Assets: Musik, Sound, Sprites und Hintergründe

Game-Assets sind die Mediendateien, die der Game Mode abspielt und anzeigt: Musik, Sound, Charakterbilder und Szenen-Hintergründe. Diese Anleitung zeigt, wie du das Starter-Set nutzt, eigene Dateien im **Asset Browser** hochlädst, einschränkst, welche Assets ein Spiel nutzen darf, und Soundeffekte und Musik generierst.

Der Game Mode liest die Bibliothek selbstständig aus. Musik, Umgebungsgeräusche und Hintergründe wählt er passend zur Szene, von Hand zuweisen musst du während des Spiels also nichts.

| Kategorie | Was sie ist |
| --- | --- |
| **Music** | Hintergrundmusik, die mit der Szene wechselt. |
| **Ambient** | Umgebungsgeräusche in Endlosschleife, etwa aus Natur, Stadt oder Innenräumen. |
| **Sound Effects** (SFX) | Kurze Geräusche für Menüs, Kampf und Erkundung. |
| **Sprites** | Charakter- und Objektbilder, die auf dem Bildschirm erscheinen. |
| **Backgrounds** | Szenenbilder hinter der Geschichte. |

## Das Starter-Set

Beim ersten Serverstart installiert Marinara eine kostenlose Starter-Bibliothek und frischt sie bei späteren Starts auf, wenn sich das mitgelieferte Set ändert. Sie enthält:

- Fünf **Music**-Titel für verschiedene Szenenstimmungen.
- **Ambient**-Schleifen in den Ordnern `nature`, `urban` und `interior`.
- **Sound Effects** für Menüs, Kampf und Erkundung.

Die Ordner **Backgrounds** und **Sprites** im Asset Browser sind anfangs leer. Charakter-Sprites liegen keine bei, ergänze also Bilder, die zu deinen eigenen Spielen passen. Für Hintergründe greift der Game Mode außerdem auf die Hintergrundbibliothek der App zurück. Bei einer Neuinstallation enthält sie 13 Starter-Bilder und ein schlichtes `Black.jpg`, und Spiele können sie ohne Upload nutzen. Lagen in diesem Ordner schon Bilder, wird nur `Black.jpg` wiederhergestellt. Generierte Szenenbilder und deine Uploads kommen dazu.

Alles mitgelieferte Audio steht unter CC0 (gemeinfrei, frei verwendbar). Die Credits zu jeder Datei stehen in einer Datei `CREDITS.md`, die zusammen mit den Assets auf der Festplatte liegt. In der App wird sie nicht angezeigt.

Mitgelieferte Dateien und Ordner sind geschützt. Im **Asset Browser** kannst du sie weder löschen noch verschieben, umbenennen und kopieren aber schon.

## Den Asset Browser öffnen

Der **Asset Browser** ist ein Dateimanager für Game-Assets. Öffne ihn über **Settings** (Einstellungen):

1. Öffne **Settings**.
2. Wechsle zum Tab **Imports**.
3. Such **Game Assets** und klick auf **Asset Browser**.

Oder öffne ihn aus einem Spiel:

1. Öffne einen Game-Chat.
2. Klick oder tipp auf die Schaltfläche **Game Assets** (das Ordnersymbol) nahe der oberen rechten Ecke des Chats. Am Computer oder Handy kannst du sie an eine andere Stelle ziehen.

Die Schaltfläche erscheint nur in Game-Chats. Sie öffnet **Game Assets** mit dem **Asset Browser** darin, am Computer als verschiebbares Fenster, am Handy als Panel über die ganze Breite. Hast du es mit **Put back in Chat Settings** (zurück in die Chat-Einstellungen) verschoben, öffne stattdessen den Abschnitt **Game Assets** in Chat Settings.

Die Werkzeugleiste zeigt eine Brotkrumen-Navigation, die bei **Game Assets** beginnt, einen Umschalter zwischen **Grid view** (Kachelansicht) und **List view** (Listenansicht), **Upload** (Hochladen), **New** (Neu), **Rescan** (Neu einlesen), **Open in system folder** (Im Systemordner öffnen) und ein Suchfeld **Search in folder** (Im Ordner suchen). Auf breiteren Bildschirmen springst du über einen Ordnerbaum links zwischen den Kategorien.

## Eigene Assets hochladen

Marinara prüft jeden Upload gegen die Regeln unter [Dateitypen und Größen](#file-types-and-sizes). Nimm einen der beiden Wege.

### Upload über den Asset Browser

1. Öffne den **Asset Browser**.
2. Öffne einen der fünf Kategorie-Ordner oder einen Unterordner darin.
3. Klick auf **Upload** und wähle Dateien aus, oder zieh Dateien in den Dateibereich.

Du musst dich in einem Kategorie-Ordner befinden. Legst du Dateien auf der obersten Ebene ab, bittet dich die App, zuerst einen zu öffnen.

### Upload über Settings

1. Öffne **Settings** und wechsle zum Tab **Imports**.
2. Wähle in **Game Assets** unter **Type** (Typ) eine Kategorie: **Music**, **Ambient**, **Sound Effects**, **Sprites** oder **Backgrounds**.
3. Leg unter **Folder** (Ordner) das Ziel fest, oder behalte den Standard.
4. Klick auf **Choose Files** (Dateien auswählen) und wähle deine Dateien aus.
5. Klick auf **Upload to Server** (Auf den Server hochladen).

Hat es nicht funktioniert, listet die Fehlermeldung die erlaubten Dateitypen für diese Kategorie auf. Prüf bei Musik den Ordnerpfad (siehe [Die Ordnerregel für Musik](#the-music-folder-rule)).

Standardwerte für **Folder**:

| Typ | Standardordner |
| --- | --- |
| **Music** | `exploration/fantasy/calm` |
| **Ambient** | `nature` |
| **Sound Effects** | `exploration` |
| **Sprites** | `generic-fantasy` |
| **Backgrounds** | `custom` |

<a id="file-types-and-sizes"></a>

### Dateitypen und Größen

| Kategorie | Erlaubte Dateitypen |
| --- | --- |
| Music, Ambient, Sound Effects | MP3, OGG, WAV, FLAC, M4A, AAC, WebM |
| Sprites | PNG, JPG, JPEG, GIF, WebP, AVIF, SVG |
| Backgrounds | PNG, JPG, JPEG, GIF, WebP, AVIF |

Audio- und Bilddateien dürfen jeweils bis zu 50 MB groß sein, Textdateien bis zu 10 MB.

<a id="the-music-folder-rule"></a>

### Die Ordnerregel für Musik

Jeder Musiktitel muss in einem dreistufigen Pfad `state/genre/intensity` liegen, zum Beispiel `exploration/fantasy/calm`. Passt der Pfad nicht, schlägt der Upload fehl. An diesem Aufbau erkennt der Game Mode, wann er welchen Titel abspielt.

- State: `exploration`, `dialogue`, `combat`, `travel_rest`.
- Genre: `fantasy`, `horror`, `romance`, `mystery`, `scifi`, `modern`, `slice_of_life`, `adventure`, `drama`, `custom` oder die Familie eines Settings (siehe unten), zum Beispiel `wuxia`.
- Intensity: `calm`, `tense`, `intense`.

Für Ambient-, Soundeffekt-, Sprite- und Hintergrund-Ordner gilt keine solche Regel. Ihre Unterordner darfst du frei benennen.

## Assets organisieren

Am Computer führt ein Rechtsklick auf eine Datei oder einen Ordner zu den Aktionen, alternativ das Menü „...“.

| Dateiaktion | Was sie tut |
| --- | --- |
| **Rename** (Umbenennen) | Schlägt fehl, wenn der Name in diesem Ordner schon vergeben ist. |
| **Move** (Verschieben), **Copy** (Kopieren) | Legt die Datei über eine Ordnerauswahl in einen anderen Ordner. |
| **Delete** (Löschen), **Download** (Herunterladen) | Entfernt die Datei oder speichert sie auf deinem Gerät. |

| Ordneraktion | Was sie tut |
| --- | --- |
| **Create subfolder** (Unterordner anlegen) | Legt einen neuen Ordner darin an. |
| **Open in system folder** | Zeigt ihn im Dateimanager deines Computers. |
| **Delete folder** (Ordner löschen) | Liegen Dateien darin, kreuz zuerst **Delete everything inside** (Alles darin löschen) an. |

**New** in der Werkzeugleiste legt im aktuellen Ordner **New folder** (Neuer Ordner), **New text file** (Neue Textdatei) oder **New markdown file** (Neue Markdown-Datei) an. Für viele Dateien auf einmal setzt du Häkchen in ihren Kontrollkästchen. Eine Leiste zeigt, wie viele ausgewählt sind, mit **Select all** (Alle auswählen), **Move**, **Copy** und **Delete**. Große Ordner laden in Teilen, mit einer Schaltfläche **Load more** (Mehr laden).

Jeder Ordner kann eine kurze Notiz tragen. Klick auf den Beschreibungstext oder auf den Hinweis **Add description...** (Beschreibung hinzufügen), um eine zu schreiben. Die fünf Kategorie-Ordner haben feste Beschreibungen.

### Neu einlesen nach Änderungen von außen

Marinara führt intern eine Liste der Assets, damit der Game Mode sie schnell findet. Uploads über die App aktualisieren sie automatisch. Kopierst du außerhalb der App Dateien in den Game-Asset-Ordner auf deinem Computer, klick auf **Rescan**, um den Ordner neu einzulesen. **Rescan** findest du in der Werkzeugleiste des **Asset Browser** und in **Game Assets** unter **Settings**.

### Den Ordner am Computer öffnen

**Open in system folder** funktioniert nur, wenn du die App auf demselben Computer nutzt, auf dem der Server läuft. Auf Handy, Tablet oder einem anderen Computer sagt dir die App, dass sich Systemordner nur auf dem Gerät öffnen lassen, das Marinara hostet.

## Auswählen, welche Assets ein Spiel nutzen darf

Ein Game-Chat kann nur einen Teil deiner Asset-Ordner nutzen, etwa damit deine fröhliche Musik aus einem Horrorspiel herausbleibt.

1. Klapp während der Einrichtung im Schritt **Features** den Bereich **Adjust Game Assets for this Game** (Game-Assets für dieses Spiel anpassen) auf. Bei einem bestehenden Spiel öffnest du dessen Fenster **Game Assets**.
2. Klick auf **Game assets**. Die Schaltfläche heißt dann **Selecting**.
3. Über das kleine Statuselement an jedem Ordner nimmst du ihn auf oder schließt ihn aus.

Eine Leiste zeigt „All folders included“ oder wie viele Ordner ausgeschlossen sind. **Reset to all** (Alle wieder aufnehmen) nimmt wieder alles auf. Die Auswahl wird nur für diesen Chat gespeichert. Sie ändert, aus welchen Ordnern der Game Mode wählen darf, löscht oder versteckt aber keine Datei.

<a id="match-assets-by-meaning"></a>

## Assets nach Bedeutung zuordnen

Der Game Mode und die **Sound Cues** (Sound-Cues) in Roleplay wählen ein Asset anhand der Wörter in seinen Ordner- und Dateinamen. Eine Anfrage nach „crackling fire“ verfehlt deshalb eine Datei namens `hearth.ogg`. **Match assets by meaning** (Assets nach Bedeutung zuordnen) vergleicht zusätzlich die Bedeutung. Dafür nutzt die Funktion Embeddings: Zahlen, die ein Modell aus Text erzeugt, sodass Texte über dasselbe Thema nah beieinanderliegende Zahlen bekommen. Das klappt bei Musik, Umgebungsgeräuschen, Soundeffekten und Hintergründen.

**Bevor du anfängst:** Wähl in **Connections** (Verbindungen) ein Modell für die Aufgabe **Embeddings**, oder behalte **Marinara's own search** (Marinaras eigene Suche). Siehe [Embeddings](../connections/providers-reference.md#embeddings).

1. Öffne **Settings** und wechsle zum Tab **Imports**.
2. Schalte in **Game Assets** die Option **Match assets by meaning** ein.

Die Einstellung ist anfangs aus. Schaltest du sie ein, vektorisiert Marinara jede Datei mit Musik, Umgebungsgeräuschen, Soundeffekten und Hintergründen, erzeugt also für jede Datei einmal die Zahlen. Bei einer großen Bibliothek dauert das eine Weile, und bis es fertig ist, nutzt eine Szene unter Umständen noch die Zuordnung nach Wörtern. Danach werden nur neue oder geänderte Dateien vektorisiert, etwa nach einem Upload oder nach **Rescan**. Wechselst du das Modell der Aufgabe **Embeddings**, vektorisiert Marinara die Bibliothek erneut.

Marinara vergleicht eine Anfrage mit der Kategorie, den Ordnernamen, dem Dateinamen und den Ordnernotizen jedes Assets, bei einem generierten Sound auch mit seiner Beschreibung. Mit einem Embedding-Modell, das Bilder liest, etwa dem integrierten Nemotron-3.5-Embed-1B, wird ein Hintergrund auch anhand seines Bildinhalts verglichen. Ein wenig aussagekräftiger Dateiname fällt dadurch weniger ins Gewicht. Damit eine Datei gewählt wird, muss sie der Bedeutung nach nah genug liegen. Trifft das auf keine zu, entscheidet die Zuordnung nach Wörtern, wie bei ausgeschalteter Einstellung.

Wenn es nicht funktioniert hat: Teste dein Embedding-Modell mit **Test embedding** (Embedding testen) in seinem Konto. **Marinara's own search** läuft weder in Lite-Builds noch unter Android. Wähl dort ein Embedding-Modell, sonst wird nur nach Wörtern zugeordnet.

<a id="generated-sound-effects-and-music"></a>

## Generierte Soundeffekte und Musik

Der Game Mode kann Soundeffekte und Musik über ein Konto vom Typ **Music & Sound Effects** (Musik und Soundeffekte) generieren. Wähle ElevenLabs, SunoAPI oder einen eigenen kompatiblen Server. Jeder neue Sound oder Titel nutzt dieses Dienstkonto. Mitgeliefertes Audio bleibt ohne Generierung verfügbar.

**Bevor du anfängst:** Du brauchst ein Konto vom Typ **Music & Sound Effects**. Klick in **Connections → Add account** (Verbindungen → Konto hinzufügen) auf **Music** (Musik) und dann auf deinen Dienst. Siehe [Ein Konto für Musik und Soundeffekte hinzufügen](../connections/connecting-to-a-provider.md#adding-a-music--sound-effects-account). Hast du kein solches Konto, hat die Karte **Game Audio** im Einrichtungsassistenten eine Schaltfläche **Add account**, die dasselbe Fenster öffnet.

So änderst du das Konto später:

1. Öffne in **Connections** das Modell des Kontos mit **Edit model** (Modell bearbeiten).
2. Wähle den Dienst, trag seinen Key ein und wähle die Modelle für Musik und Soundeffekte. SunoAPI-Musik braucht außerdem eine öffentliche HTTPS-Callback-URL. Ein eigener Server braucht seine Endpunktpfade.
3. Schalte **Sound-effect generation** (Soundeffektgenerierung), **Music generation** (Musikgenerierung) oder beides ein.
4. Speichere das Konto. Siehe [Anbietereinrichtung und Grenzen](../connections/providers-reference.md#music--sound-effects).

Schalte die Funktion dann beim Anlegen eines Spiels ein:

1. Such im Schritt **Features** des Einrichtungsassistenten die Karte **Game Audio**.
2. Wähle in der Kontoauswahl dein Konto aus, oder behalte **Use the default Music & Sound Effects account** (Standardkonto für Musik und Soundeffekte verwenden).
3. Lass **Sound effects** (Soundeffekte) und **Music** eingeschaltet, oder schalte aus, was du nicht möchtest.

Jeder Schalter setzt voraus, dass die passende Funktion im gewählten Konto eingeschaltet ist. Ein Audio-Konto nur für Sprachausgabe wird nicht zur Generierung verwendet.

Während des Spiels:

- **Sound effects.** Nach GM-Zügen fordert Marinara beim Dienst kurze Geräusche an, die zur Szene passen.
- **Music.** Marinara komponiert für jeden Ort, den die Party besucht, und für jede Art von Kampf, etwa einen Bosskampf, einen Instrumentaltitel von etwa zwei Minuten. Jeder Titel wird einmal erzeugt und wiederverwendet. Der Titel eines neuen Ortes beginnt erst bei einem späteren Szenenwechsel, damit die Musik nicht mitten in eine Szene hineinplatzt. Der Titel eines Kampfes wird eingeblendet, sobald er fertig ist.

Generierte Sounds und Titel werden bei deinen Game-Assets gespeichert, damit derselbe Sound nicht zweimal erzeugt wird. Ein generierter Sound behält außerdem die Beschreibung, aus der er entstanden ist. Der Game Mode und die **Sound Cues** in Roleplay können ihn dann auch für eine spätere, anders formulierte Anfrage wählen. Spielt **Music DJ** die Musik für das Spiel, generiert der Game Mode keine Musik.

## Eigener Musikordner für den Music DJ

**Music DJ** ist ein Hilfs-Agent, der während eines Spiels Musik abspielen kann. Im Modus Custom spielt er Titel aus einem Ordner deiner Wahl. Aktivierst du **Music DJ** für einen Chat, zeigen seine Einstellungen **Apply to** (Anwenden auf). Darüber speicherst du den Ordner für diesen Chat, für den einzigen Charakter des Chats oder für alle Chats. **In use:** zeigt den Ordner, aus dem der Chat spielt. Mit **All chats (default)** nimmt die Quelle **Game Assets** einen Pfad innerhalb deiner Game-Assets an, etwa `music` oder `music/combat`. Wie ein Chat oder Charakter einen eigenen Ordner bekommt, erfährst du unter [Einen anderen Ordner für einen Chat oder Charakter nutzen](../media/music.md#use-a-different-folder-for-a-chat-or-character).

Der vollständige Editor von **Music DJ** hat einen Bereich **Custom Music Library** (Eigene Musikbibliothek). **Use Game Assets music folder** (Musikordner aus den Game-Assets verwenden) wechselt zwischen zwei Modi:

- An: Das Feld **Game Assets music folder** liest einen Ordner innerhalb deiner Game-Assets. **Open Folder** (Ordner öffnen) öffnet ihn auf dem Server-Rechner.
- Aus: **Default music folder on this device** spielt Musik aus jedem Ordner auf dem Rechner, auf dem der Server läuft. Klick auf **Select Folder** (Ordner auswählen) oder füge den Pfad ein.

Für einen Ordner außerhalb der App braucht es erweiterte Rechte. Auf demselben Rechner wie der Server klappt das ohne zusätzliche Einrichtung. Von einem anderen Gerät oder per Fernzugriff musst du zuerst den Admin-Zugang einrichten. Siehe [Fernzugriff](../REMOTE_ACCESS.md). Alles Weitere zum Musikplayer findest du unter [Music DJ](../media/music.md).

## Verwandte Anleitungen

- [Music DJ: Spotify, YouTube und lokale Musik](../media/music.md)
- [Unterstützte KI-Anbieter](../connections/providers-reference.md)
- [Game Mode: Erste Schritte](getting-started.md)
- [Fernzugriff: Anmeldung und IP-Allowlist](../REMOTE_ACCESS.md)
