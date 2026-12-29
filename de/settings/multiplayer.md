# Mehrspieler

Teile eine neue Sitzung in Conversation, Roleplay oder Game Mode mit Freunden. Jeder betreibt seine eigene Marinara-Installation. Nur der Host braucht ein KI-Konto für Antworten. Du kannst für die Einrichtung einen vorhandenen Chat verwenden, aber seine Nachrichten, Notizen und Erinnerungen bleiben privat.

> **Warnung:** Spiele nur mit Menschen, denen du vertraust. Der Host kann deine Netzwerkadresse sehen, geteilte Inhalte aufbewahren und an seine KI-Dienste senden. Teile niemals Anmeldedaten, API-Schlüssel oder persönliche Informationen und installiere weder Dateien noch Erweiterungen oder Clients von einem Host.

## Mehrspieler einschalten

1. Setze `MULTIPLAYER_ENABLED=true` in der Marinara-Datei `.env` jedes Spielers. Nur der exakte Wert `true` funktioniert. Wo du die Datei findest, erfährst du unter [Die .env-Datei bearbeiten](../CONFIGURATION.md#edit-the-env-file).
2. Starte jede Marinara-Installation neu.
3. Öffne **Einstellungen → Erweitert → Mehrspieler**. Lies die Warnung und wähle **Mehrspielermodus aktivieren**.

Mehrspieler ist standardmäßig aus. Diese Schritte machen die Steuerungen verfügbar. Eine Verbindung entsteht erst, wenn du hostest oder beitrittst.

<a id="prepare-the-hosts-https-address"></a>

## Die HTTPS-Adresse des Hosts vorbereiten

Wähle einen Namen, den die Engines deiner Gäste erreichen können, und einen separaten Raum-Port, etwa `7861`. Erlaube deinen Spielern in deiner Firewall den Zugriff auf diesen Port. Halte den normalen Marinara-Port privat. Marinara leitet keine Ports für dich weiter.

Der Host braucht für diesen Namen ein Zertifikat einer Stelle, der die Engines der Gäste vertrauen. Wenn deine vorhandenen `SSL_CERT` und `SSL_KEY` beide Anforderungen bereits erfüllen und `MULTIPLAYER_SSL_CERT` und `MULTIPLAYER_SSL_KEY` leer sind, spring zu [Einen Raum hosten](#host-a-room).

Wenn du beispielsweise Tailscale nutzt, verbinde alle Computer, auf denen Marinara läuft, mit demselben privaten Tailscale-Netzwerk. Aktiviere MagicDNS und HTTPS in den [DNS-Einstellungen von Tailscale](https://tailscale.com/docs/how-to/set-up-https-certificates). Beim Ausstellen eines Zertifikats wird der vollständige Gerätename des Hosts in ein öffentliches Protokoll eingetragen.

1. Öffne auf dem Host ein Terminal in einem privaten Ordner. Ersetze `host.example.ts.net` durch den vollständigen Tailscale-Namen des Hosts und führe den [Zertifikatsbefehl](https://tailscale.com/docs/reference/tailscale-cli#cert) aus.

   ```bash
   tailscale cert --cert-file=room.crt --key-file=room.key host.example.ts.net
   ```

2. Setze beide Pfade in der `.env`-Datei des Hosts. Ersetze die Beispiele durch die vollständigen Pfade zu deinen Dateien. Behalte den privaten Schlüssel auf dem Host.

   ```text
   MULTIPLAYER_SSL_CERT=/path/to/room.crt
   MULTIPLAYER_SSL_KEY=/path/to/room.key
   ```

3. Starte Marinara auf dem Host neu. Verwende denselben vollständigen Namen in der Raumadresse, zum Beispiel `https://host.example.ts.net:7861`.

Diese beiden Einstellungen gelten nur für den Raum. Sind beide leer, nutzt der Raum `SSL_CERT` und `SSL_KEY`. Ist nur eine gesetzt, lässt sich kein Raum hosten. Erneuere das Zertifikat, bevor es abläuft. Starte Marinara neu und sende eine neue Einladung, wenn sich das Zertifikat ändert.

<a id="host-a-room"></a>

## Einen Raum hosten

1. Wähle **Gemeinsame Sitzung erstellen** oder **Gemeinsam spielen**. Prüfe die Einrichtung, deinen Anzeigenamen und den Persona-Text, den du teilst.
2. Gib **Deine Mehrspieler-HTTPS-Adresse** und ein separates Raumpasswort ein. Verwende mindestens 12 Zeichen. Leerzeichen am Anfang und Ende zählen nicht.
3. Wähle **Hosten starten**. Das öffnet den Raum-Port.
4. Öffne **Spieler** und wähle **Einladungscode kopieren**. Sende den Code an deine Gäste. Sende das Passwort getrennt davon.
5. Prüfe jede Anfrage unter **Spieler**. Prüfe den Charakter des Spielers und wähle **Freigeben**, um den Raumverlauf zu teilen.

Einladungen laufen nach 30 Minuten ab. **Einladung ersetzen** und **Einladung widerrufen** verhindern, dass neue Gäste den alten Code nutzen. Um einen zugelassenen Gast zu trennen, wähle **Spieler entfernen**. Eine Gastsitzung dauert bis zu 12 Stunden.

## Einem Raum beitreten

1. Öffne **Sitzung beitreten** in deiner eigenen Marinara-Installation. Füge den Code unter **Einladungscode** ein und wähle **Einladung prüfen**.
2. Prüfe den Raumnamen. Vergleiche den **Host-Fingerabdruck** über einen vertrauenswürdigen Kanal mit dem Host. Marinara prüft die Zertifikatskette, den Hostnamen und den Fingerabdruck, bevor es dein Passwort sendet.
3. Gib das Raumpasswort ein und prüfe den Anzeigenamen und den Persona-Text, den du teilst.
4. Wähle **Beitritt anfragen**. Der Raum öffnet sich, sobald der Host dich freigibt.

Wenn die Einladung nicht funktioniert, prüfe [Raumadresse und Zertifikat](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems). Mit der Termux-APK kannst du keinem Raum als Gast beitreten, und Marinara auf dem Handy selbst hat keinen Mehrspielermodus.

<a id="play-game-mode-as-a-party"></a>

## Game Mode als Gruppe spielen

1. Prüfe als Host die Gruppe unter **Spieler** und wähle **Spiel starten**. KI-Gefährten sind optional.
2. Öffne als Gast **Spielstatus**, um deinen Charakter, deine Tasche, Gruppenquests und entdeckte Orte zu prüfen. Wähle einen Gegenstand, eine Fähigkeit, ein Ziel oder eine vorgeschlagene Aktion, um sie deinem Entwurf hinzuzufügen. **Würfeln** beginnt einen bearbeitbaren Wurf in einem leeren Entwurf.
3. Öffne vor dem Übermitteln **Charakter**, um deinen **Charakterbogen** zu bearbeiten oder **Deine Tasche** zu verwalten. Siehe [Deinen Charakter verwalten](#manage-your-character).
4. Wähle **Aktion übermitteln** oder **Passen**. Der Host kann auch über **Game-Bildschirm** mitspielen. Mit **Aktion bearbeiten** änderst du deinen Zug, solange die Gruppe noch entscheidet.

Der Game Master wertet die Runde aus, sobald alle bereit sind. Neue Spieler und Persona-Änderungen werden in der nächsten Runde wirksam. Wenn jemand die Verbindung verliert, kann der Host warten, für diesen Spieler **Passen festhalten** oder **Spieler entfernen** wählen.

Der Host steuert automatische Antworten, **Sitzung pausieren** und **Sitzung fortsetzen**. Das Standardlimit beträgt 100 Generierungszüge pro Hosting-Sitzung. Ein Gruppenzug oder die Spieleinrichtung kann mehrere Modellaufrufe auslösen.

Hält eine Runde mittendrin an, wartet das Spiel auf den Host. **Runde erneut versuchen** verwendet die übermittelten Aktionen erneut, wenn der Game Master noch nicht geantwortet hat. Andernfalls startet **Sitzung fortsetzen** die nächste Runde.

Wähle **Verlassen**, um dich als Gast zu trennen, oder **Hosten beenden**, um den Raum für alle zu beenden. Wenn du Mehrspieler ausschaltest oder deine Engine neu startest, endet ihre laufende Verbindung. Marinara verbindet sich nach einem Neustart nie automatisch erneut.

<a id="manage-your-character"></a>

### Deinen Charakter verwalten

Als Gast kannst du zwischen den Zügen Änderungen vornehmen, während die Gruppe entscheidet, was sie tut. Nachdem du übermittelt oder gepasst hast, warte auf die nächste Runde. Nutze während eines Kampfes die Kampfsteuerungen.

- Ändere unter **Charakterbogen** deine Beschreibung, Klasse, Fähigkeiten, Stärken oder Schwächen. Wähle **Bogen speichern**. Das ändert den Charakter in diesem Game.
- Wähle unter **Character progression** ein Feld und einen Wert und dann **Apply change**. Deine Möglichkeiten hängen vom Regelsatz und der Stufe deines Charakters ab.
- Wähle unter **Deine Tasche** einen Gegenstand. Du kannst ihn umbenennen oder einen Stapel aufteilen. Um einen einfachen Gegenstand zu teilen, setze die **Menge**, wähle einen Spieler und dann **Geben**. Um Ausrüstung weiterzugeben, lege sie zuerst ab und löse ihre Bindung. Wähle einen Spieler und dann **Offer**.
- Wenn dir jemand Ausrüstung anbietet, wähle **Accept gear** oder **Ablehnen**. Ein Gegenstand kann harmlos aussehen und trotzdem Schaden verursachen, wenn du ihn annimmst. Das Angebot verfällt, sobald einer von euch übermittelt oder passt.
- Die Spielregeln bestimmen, welche Gegenstände du ausrüsten, binden oder einschalten kannst. Diese Änderungen lassen deinen Zug offen.
- **Use and submit turn** verbraucht den Gegenstand oder eine Ladung sofort und teilt dem Game Master mit, was passiert ist. Diesen Zug kannst du danach nicht mehr bearbeiten. Um einen Zug zuerst zu beschreiben, wähle den Gegenstand stattdessen unter **Spielstatus**.

### Gemeinsam reisen und kämpfen

- Öffne unter **Spielstatus** die **Party map** und wähle einen entdeckten Ort. Das fügt deinem Entwurf einen Reisevorschlag hinzu. Am Ende der Runde entscheidet der Game Master, wohin die Gruppe geht.
- Warte im Kampf, bis dein Charakter am Zug ist. Wähle eine Aktion und folge den Aufforderungen, um ein Ziel oder ein Feld auszuwählen. Verlierst du die Verbindung, kann der Host übernehmen. Prüfe nach dem erneuten Beitritt, wer am Zug ist, bevor du handelst.
- Öffne **Party minigames**, um **Match the runes** oder **Pick the lock** zu spielen. Alle erhalten dieselbe Herausforderung für diese Runde. Starte bei einem **Quick-time event** den Timer, wenn du bereit bist. Wähle **Submit result as my action**, um dein Ergebnis an den Game Master zu senden. Das verbraucht deinen Zug.

<a id="share-a-scene"></a>

## Eine Szene teilen

1. Öffne im Raum **Shared scene**. Damit Spieler Vorschauen teilen können, wählt der Host **Allow guests to replace the shared scene**.
2. Wähle eine Bild- oder Audiodatei bis 24 MB. Der Host kann auch ein Video wählen. Prüfe die Vorschau vor dem Teilen. Audio dauert bis zu 5 Sekunden, und eine stumme Videoschleife umfasst die ersten 3 Sekunden.
3. Wähle **Share with everyone**. Jeder im Raum, auch später beigetretene Spieler, kann die Vorschau öffnen. Wähle **Abspielen**, um Audio zu hören oder eine Schleife zu starten.
4. Um die Vorschau zu entfernen, wählt der Absender oder Host **Clear for everyone**.

Die Originaldatei bleibt auf deinem Gerät. Die Engine des Hosts behält eine Vorschau, bis jemand sie ersetzt, löscht oder das Hosten beendet. Marinara lässt Vorschauen aus dem Chatverlauf und aus KI-Anfragen heraus.

<a id="what-works-in-a-shared-room"></a>

## Was in einem gemeinsamen Raum funktioniert

Alles läuft auf der Engine des Hosts. Ein Gast führt für den Raum nie einen Befehl oder Code auf seiner eigenen Engine aus. Erlaubt der Raum einen Befehl nicht, wird er nicht ausgeführt, und die Nachrichtenbox erklärt den Grund.

| Funktion | Im gemeinsamen Raum |
| --- | --- |
| Nachrichten und `/send` | Jeder Spieler kann Nachrichten senden. `/send` sendet ohne automatische Antwort. In Game Mode gehen Nachrichten in die Runde ein. |
| `/roll`, `/r`, `/dice` | Jeder Spieler kann würfeln. Das Ergebnis erscheint mit seinem Namen. In Game Mode zählt ein Wurf als Aktion dieses Spielers für die Runde. |
| Generieren und `/trigger` | Jeder Spieler kann in Conversation und Roleplay um eine Antwort bitten. Game Mode hat keinen separaten Auslöser: Die Runde wird ausgewertet, sobald alle bereit sind. |
| Andere Slash-Befehle | Nicht verfügbar. |
| Gruppenchats | Der Host wählt die KI-Charaktere. `{{user}}` bezeichnet die Persona des Hosts, nicht den Gast, der zuletzt gesprochen hat. |
| Conversation-Zeitpläne | Nur der Host führt sie aus. Sie pausieren, wenn 45 Sekunden lang kein Spieler gesehen wurde, und laufen nie in Game Mode. |
| Erinnerungen, Zeitplanänderungen, Reaktionen | Sie bleiben im Chat dieses Raums. Sie ändern nie die Erinnerungen eines Charakters in anderen Chats. |
| Roleplay-Notizen, Flüstern und Masken | Private Notizen bleiben privat. Eine Flüsternachricht sieht nur der Spieler, für den sie bestimmt ist, aber der Host speichert sie trotzdem. Gäste sehen von einer Maske nur die Formulierung, nie ihre Wahrheit. Agenten lesen weder Flüsternachrichten noch die Wahrheit hinter einer Maske. |
| Chatübergreifende Szenen und Browser-Erinnerungen | Nicht verfügbar. Beschreibe eine Szene im Chat oder nutze stattdessen Conversation-Zeitpläne. |
| Lorebooks | Nur die Lorebooks, die der Host an den Raum angehängt hat. Globale Lorebooks und Erinnerungen aus anderen Chats bleiben außen vor. |
| Tracker, Zusammenfassungen und Game-Zustand | Spieler sehen nur die öffentlichen Teile. Verborgene Gedankengänge, Debug-Prompts und private Notizen des Game Masters bleiben beim Host. |
| Game-Aktionen, Bögen und Taschen | Jeder Gast sieht seine eigenen Werte und seine Tasche, öffentliche Quests und entdeckte Orte. Siehe [Game Mode als Gruppe spielen](#play-game-mode-as-a-party). |
| Kampf | Der Host führt den Kampf aus. Jeder Gast steuert seinen eigenen Charakter und kann nur handeln, wenn er am Zug ist. |
| Antwortvorschläge und Würfel | Die Auswahl eines Antwortvorschlags (Conversation und Roleplay) oder die Würfelauswahl (alle Modi) füllt deinen Entwurf, damit du ihn vor dem Senden prüfen kannst. |
| Eigene Tools, Erweiterungen und Geräte | Ein Gast kann keinen Code eines anderen Spielers ausführen, keine Gerätefunktionen wie Haptik nutzen und keine Pakete über eine Einladung installieren. |

Jede Textnachricht kann bis zu 8.000 Zeichen enthalten. Es gibt keine feste Grenze für die Zahl der Personen oder KI-Charaktere, die beitreten. Ein großer Raum hängt aber vom Computer und Netzwerk des Hosts sowie vom Kontextfenster des Modells ab.

## Weitere Anleitungen

- [Einstellungen im Überblick](settings-overview.md#the-advanced-tab)
- [Server-Konfiguration – Referenz](../CONFIGURATION.md#optional-multiplayer)
- [Über HTTPS bereitstellen](../REMOTE_ACCESS.md#serving-over-https)
- [Fehlerbehebung: Verbindungs- oder Zugprobleme in Mehrspieler](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)
