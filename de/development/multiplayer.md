# Optionaler Mehrspielermodus

Die Arbeit an den ersten Räumen findest du in [#6790](https://github.com/Pasta-Devs/Marinara-Engine/issues/6790), das gemeinsame Spielen als Gruppe in [#10984](https://github.com/Pasta-Devs/Marinara-Engine/issues/10984). Dieses Dokument beschreibt die Grenzen der Implementierung und die erforderlichen Nachweise. Es behauptet weder, dass der Mehrspielermodus verfügbar ist, noch dass eine Plattform Tests bestanden hat.

<a id="smallest-architecture"></a>

## Kleinste Architektur

Ein Host besitzt einen neuen geteilten Chat, den gespeicherten Spielzustand und die KI-Verbindungen. Er wählt Menschen und KI-Charaktere ohne feste Teilnehmer- oder Kartenobergrenze. Conversation, Roleplay und Game behalten ihre Modi. Eine Einladung macht keinen alten privaten Verlauf öffentlich.

Der Transport nutzt einen eigenen HTTPS-Listener mit kleinen JSON-Aktionen und begrenztem Long Polling. Fastify, Node HTTPS und Zod sind bereits installiert. WebRTC würde Signalisierung, ICE/TURN-Konfiguration und Fragen zur Lebensdauer mobiler Host-Tabs hinzufügen; WebSocket bräuchte eine weitere Serverabhängigkeit und einen Streaming-Parser. Private geteilte Chats nutzen HTTPS, sodass beide Ergänzungen entfallen. Es ist der einzige Raumtransport. Der Listener registriert nur Raumoperationen, nie die normale Engine-API. Gäste verbinden sich direkt mit dem Host, ohne zentrales Relay. Einladungen geben keinem Teilnehmer Zugriff auf Dateien, Bibliotheken, Einstellungen, Zugangsdaten oder andere Chats des Gegenübers. Halte den normalen Engine-Verwaltungsport privat; nur der separate Raumport gehört in die Einladung.

Die eigene vertrauenswürdige Engine des Gasts verbindet sich mit dem Host. TLS muss Zertifikatskette und Hostnamen erfolgreich prüfen. Die Einladung legt zusätzlich den Fingerabdruck des Host-Zertifikats fest. Prüfe ihn, bevor du ein Passwort oder eine Persona sendest. Folge keinen Weiterleitungen, wechsle nicht zu HTTP, deaktiviere die Zertifikatsprüfung nicht und richte keine automatische Portweiterleitung im Router ein. Der Host kann für den Raum `MULTIPLAYER_SSL_CERT` und `MULTIPLAYER_SSL_KEY` setzen. Sind beide Werte leer, nutzt der Listener das vorhandene Paar aus `SSL_CERT` und `SSL_KEY`. Ist nur einer der beiden Werte gesetzt, kann der Host keinen Raum öffnen. Siehe [HTTPS einrichten](../settings/multiplayer.md#prepare-the-hosts-https-address).

Die Gastansicht nutzt den mitgelieferten vertrauenswürdigen Code in einer Sandbox mit opaker Origin, ohne Netzwerk, Downloads, Navigation, Speicher, native Bridge oder Verwaltungszugriff. Ein authentifizierter MessageChannel überträgt nur geprüfte Raumansichten und eine kleine, ausdrücklich festgelegte Auswahl an Aktionen. Das übergeordnete Fenster liefert lokale Anzeigeeinstellungen. Teilnehmer können keine Styles, keinen Code, keine abzurufenden URLs und keine beliebigen API-Aufrufe vorgeben. Eine geteilte Szene enthält eine feste Anzahl von Farb- oder Audiowerten. Auf Wunsch zeichnet der Empfänger die Pixel auf ein Canvas oder spielt die Audiodaten über Web Audio ab. Text von Teilnehmern erscheint als Text. Die vorhandenen Renderer für formatierte Chats bleiben außerhalb dieser Grenze. Der Android-Wrapper fügt in jeden Frame eine native Bridge ein. Er bleibt für Gäste gesperrt, bis es einen Kontext ohne Bridge gibt und dieser auf einem echten Gerät geprüft wurde.

<a id="trust-boundaries"></a>

## Vertrauensgrenzen

| Grenze | Durchsetzung |
| --- | --- |
| Lokaler Administrator zum Raumcontroller | Bestehende Prüfungen für Basic Auth, CSRF, Host und native lokale Authentifizierung bleiben erhalten. |
| Gast-Engine zum Teilnehmer-Listener | HTTPS, Fingerabdruckbindung, separates Raumpasswort, Aufnahmebestätigung, zufällige ablaufende Sitzungen und begrenzte Anfragen. |
| Teilnehmer zum vertrauenswürdigen Gast | Strikte versionierte Schemas auf beiden Empfangsseiten, begrenzte Raumansichten, opake Sandbox und restriktive CSP. |
| Teilnehmer zum Chat-/Spielzustand | Identität und Besitz aus der authentifizierten Sitzung ableiten; keine vom Teilnehmer gewählte Rolle, Route oder Generierungsanfrage annehmen. |
| Raum zu Generierung und Tools | Vom Host kontrollierte Operationszuordnung, bestehende Generierungssperre, ausdrückliche Raumregeln für Befehle/Tools und Game-Bereitschaftsbarriere. |
| Gemeinsamer Zustand zum Verlauf | Sichtbare Felder ausdrücklich erlauben; Zugangsdaten, Debug-Prompts, Denken, private Notizen, fremde Bibliotheken und versteckten GM-Zustand ausschließen. |

Auch ein authentifizierter Teilnehmer bleibt nicht vertrauenswürdig. Prompt-Text bleibt unverändert; Berechtigungen werden im Code durchgesetzt, nicht durch Escaping oder Aufforderungen an ein Modell, sicher zu handeln. Der Host und seine KI-Anbieter können geteilte Inhalte lesen. Wie jede direkte Verbindung zeigt diese Architektur dem Host die IP-Adresse der verbindenden Engine. Andere Bibliotheks- oder Gerätedaten des Gasts sind nicht Teil des Protokolls. Schutz vor jeder Browser- oder Betriebssystemlücke wird nicht versprochen.

<a id="activation-and-lifetime"></a>

## Aktivierung und Lebensdauer

`MULTIPLAYER_ENABLED=true` ist eine Voraussetzung, die einen Neustart erfordert. Fehlende, falsche oder ungültige Werte deaktivieren den Mehrspielermodus. Zusätzlich ist die Aktivierung in Settings nötig; keine der beiden Einstellungen startet Netzwerkverkehr. Hosten und Beitreten erfordern jeweils eine ausdrückliche Aktion. Ein Neustart stellt keinen laufenden Raum wieder her. Stop, Kick und Leave widerrufen die jeweiligen Zugangsdaten und verhindern spätere Aktionen oder verspätete Zustellungen.

Solange eine der beiden Freigaben fehlt, gibt es keine Sitzungsdurchsuchungen, Zertifikatsverfügbarkeitsprüfungen, Host-/Gast-Abfragen oder autonomen Raumaufgaben. Der Server liest die Aktivierungsflags, der Client speichert eine Verfügbarkeitsabfrage zwischen; ausdrückliche Settings-Aktionen können sie aktualisieren. Direkte API-Anfragen bei deaktivierter Funktion werden weiterhin abgelehnt. Die Bereinigung gespeicherter Sitzungen wartet bis zur Aktivierung und nimmt keinen Netzwerkverkehr wieder auf.

<a id="proof-before-enabling-the-feature"></a>

## Nachweise vor der Aktivierung

- Nachweisen, dass bösartiger Teilnehmertext im unterstützten Gastkontext weder ausgeführt wird noch Assets abruft, navigiert, herunterlädt, lokale APIs erreicht oder native Bridges aufruft.
- Nachweisen, dass deaktivierte Freigaben, nicht authentifizierte Aufnahme, Besitzrechte, private Zustandsansichten, begrenzter Verkehr und Widerruf im Zweifel sperren.
- Generierung, Befehle und Autonomie über einen Host-Koordinator wiederverwenden. Die Kompatibilitätstabelle pro Befehl mit ausdrücklichen Einschränkungen veröffentlichen.
- Nachweisen, dass zwei Game-Spieler erst nach beider Einreichung oder ausdrücklichem Passen genau eine Runde auslösen; Wiederholungen, Trennungen, Abbruch und Neustart dürfen Zustand nicht doppelt anwenden.
- Bestehende Einrichtung, Drawer, Sidebar und Eingabe auf Desktop und Mobilgeräten prüfen, einschließlich klarer Leave-/Stop- und Wiederherstellungsbedienung. Lücken bei echten Geräten festhalten.

Unvollständige Ausbaustufen bleiben deaktiviert. Alle drei Modi und ihre Sicherheitsgrenzen müssen fertig sein, bevor #6790 als abgeschlossen gilt.

<a id="command-and-feature-compatibility"></a>

## Befehls- und Funktionskompatibilität

Raumaktionen laufen über den authentifizierten Host-Koordinator. Diese Tabelle beschreibt die Grenze, nicht die Erlaubnis, beliebige Befehle beim Gegenüber auszuführen. Abgelehnte Befehle werden im Eingabefeld erklärt und nie vom Gast ausgeführt.

| Funktion | Aufrufer und Ausführung | Geteiltes Ergebnis und Rundenregel |
| --- | --- | --- |
| Menschliche Nachrichten, `/send` | Aufgenommener Teilnehmer; der Host erstellt eine zugeordnete Benutzernachricht. `/send` unterdrückt eine automatische Antwort. | Öffentlicher Text. Conversation/Roleplay koordinieren angenommene Beiträge sequenziell mit der Generierung; bei Auslastung behält der Absender seinen Entwurf. Game sendet nur über die Rundensammlung. |
| `/roll`, `/r`, `/dice` | Aufgenommener Teilnehmer; vorhandener begrenzter Engine-Würfelparser und Würfler laufen auf dem Host. | Zugeordnetes Textergebnis. In Game bleibt ein Wurf die eingereichte Aktion dieses Spielers bis zum Rundenabschluss. |
| Generieren, `/trigger` | Aufgenommener Teilnehmer; ein gespeicherter exklusiver Host-Generierungsauftrag und die vorhandene Generierungssperre. | Gefilterte gespeicherte KI-Erzählung. Game lehnt unabhängige Trigger ab; nur Bereitschaft löst die Rundenauswertung aus. |
| Andere Slash-Befehle | Erst verfügbar, wenn ihre Raumberechtigung geprüft und ausdrücklich ergänzt wurde. | Keine Systemrollen-Einfügung, Identitätsübernahme, Navigation/Bearbeitung privater Chats, Galeriearbeit, Geräteaktion oder beliebige lokale Befehlsausführung. |
| Gruppenantworten | Vom Host ausgewählte zugelassene KI-Besetzung und bestehende sequenzielle/Smart/manuelle Generierung. | KI-Identität bleibt von menschlichen Persona-Snapshots getrennt. `{{user}}` verwendet die geprüfte Host-Persona, nie den zuletzt sprechenden Gast. |
| Conversation-Zeitpläne und Autonomie | Bestehender Server-Scheduler, Kandidaten-/Absichtslogik, Abkling- und Auslastungsverzögerungen; Ausführung über denselben Raumauftrag. | Kein Gast-Scheduler. Gestoppte/pausierte Räume und Game generieren nicht über Timer. Wird 45 Sekunden lang keine menschliche Ansicht oder aufgenommene Gegenstelle gesehen, pausiert die Raumautonomie. |
| Conversation `schedule_update`, `memory`, `react` | Bestehende Engine-Handler unter den Raumregeln. | Zeitplan-/Gedächtnisänderungen bleiben im Raum; Reaktionen müssen diesen Chat betreffen und dürfen kein eigenes Bild-Asset enthalten. Keine globalen Charaktergedächtnis- oder Präsenzupdates. |
| Roleplay-Notizen, Erinnerungen, Würfe, Flüstern und Masken | Bestehende Befehlsauswertung und Host-Handler; zugelassene Teilnehmer-IDs bestimmen die Empfänger. | Private Notizen bleiben privat. Flüstern erscheint nur im gefilterten Snapshot des Empfängers; der Host besitzt weiterhin die gespeicherten Daten. Die Wahrheit hinter einer Maske verlässt den Host nie: Die Snapshots der Gäste enthalten nur ihre Formulierung. Agenten des Raums lesen nie Flüstern oder die Wahrheit hinter einer Maske, da jeder Teilnehmer ihre Ausgaben sieht. |
| Chatübergreifende Szenen und Browsererinnerungen | Eingeschränkt, weil der normale Ablauf verknüpfte private Chats erstellt/öffnet oder einen browserlokalen Timer nutzt. | Beschreibe Szenen im geteilten Verlauf; nutze vom Host koordinierte Conversation-Zeitpläne für autonome Nachrichten. Kein empfangener Befehl erzeugt einen privaten Chat oder eine lokale Erinnerung. |
| Lorebooks und Erinnerungen | Vom Host geprüfte angehängte/raumeigene Bücher und raumlokale Conversation-Erinnerungen. | Nur Prompt-Kontext, keine Bibliotheksexporte. Implizite globale Bücher, verknüpfte private Chats und globale Kartenerinnerungen bleiben ausgeschlossen. |
| Engine-Tracker, Würfel, Zustand, Zusammenfassungen und Variablen | Ausdrückliche Positivlisten im echten Tool-/Agenten-Executor, nicht nur in Modell-Prompts. | Sichere öffentliche Felder dürfen erscheinen; rohe Agentenausgaben, verstecktes Denken, Debug-Prompts und private GM-Felder bleiben verborgen. Game-Effekte bleiben an den Rundenauftrag gebunden. |
| Aktionen, Auswahlen, Proben, Inventar und Bögen in Game Mode | Der Host richtet das Spiel ein und startet es mit den vorhandenen Generierungsabläufen. Die Engine speichert deterministische Effekte nach dem Zug genau einmal. | Der Host kann seinen Zug im Game-Bildschirm oder im Raum absenden. Gäste sehen ihre eigenen Werte und ihre Tasche sowie öffentliche Quests, entdeckte Orte und die für sie sichtbaren Optionen. Die Auswahl eines Gegenstands, einer Fähigkeit, eines Ziels oder eines Vorschlags füllt den Entwurf. Der Server wartet weiterhin, bis jeder erforderliche Spieler eine Aktion einreicht oder passt. |
| Charakteränderungen durch Gäste | Außerhalb des Kampfes kann ein Gast mit eigenem Platz den Text seiner eigenen Karte ändern, bevor er seinen Zug abschickt oder passt. | Der Host prüft die Runde, den Besitzer der Karte und die Version, die der Gast gesehen hat. Der Spieler kann auch Felder für die Charakterentwicklung und das Regelwerk auswählen. Der Host berechnet die verfügbaren Optionen neu, prüft die Auswahl und kontrolliert, wem der Charakter gehört. Spieleridentität und verdiente XP bleiben unter seiner Kontrolle. |
| Tasche und Ausrüstung von Gästen | Derselbe Gast kann einen Stapel umbenennen oder aufteilen, Ausrüstung anlegen, binden oder aktivieren und gewöhnliche Gegenstände an andere Spieler weitergeben. | Der Host prüft den Besitzer der Tasche und die Version des Gegenstands, wendet die Spielregeln an und speichert einen Beleg. Eine Wiederholung überträgt keinen weiteren Gegenstand. Nur der im Angebot genannte Empfänger kann die Ausrüstung annehmen. Der Host prüft den ursprünglichen Stapel und wendet Berührungsschaden auf den Empfänger an. Das Angebot verfällt, sobald einer der beiden Spieler seinen Zug abschickt. |
| **Use and submit turn** (verwenden und Zug abschicken) | Ein Spieler nutzt einen Gegenstand aus seiner eigenen Tasche nach den Vorgaben des Regelwerks. | Der Host speichert den Effekt, den verbrauchten Gegenstand oder die verbrauchte Ladung und den Zug des Spielers zusammen. Der Game Master erhält das Ergebnis, sobald alle bereit sind. Andere Gäste sehen den Zug ohne die privaten Ergebnisse. Der Zug mit dem Verbrauch bleibt im Chat, auch wenn der Host den Spieler entfernt oder die Sitzung beendet. |
| Kämpfe in Classic, Tactical und nach Regelwerk | Der Host leitet den Kampf. Jeder Gast steuert im laufenden Kampf des Raums den Charakter, der seinem Platz zugeordnet ist. | Der Gast sieht das Spielfeld und die erlaubten Züge seines Charakters. Verliert ein Spieler die Verbindung, kann der Host für ihn einspringen. Der Server prüft bei jedem Befehl den Kampf, den Zug und den Besitzer des Charakters. |
| Antwortvorschläge und Würfel | In Conversation und Roleplay können Gäste eine vorgeschlagene Antwort auswählen. Die Würfelauswahl funktioniert in allen drei Modi. | Beide Bedienelemente bereiten Text vor, den der Spieler vor dem Absenden prüfen kann. |
| Gruppenkarte und Aufgaben mit Zeitlimit | Der Bildschirm des Spielers zeigt nur entdeckte Orte und die für ihn sichtbaren Aufgaben. | Die Zielauswahl bereitet einen Entwurf vor. Bei Aufgaben mit Zeitlimit und Minispielen für die Gruppe sendet der Client die vom Spieler gemeldeten Ergebnisse erst, wenn der Spieler sie abschickt. |
| Szenenvorschauen | Der Host kann eine Vorschau teilen und entscheiden, ob Gäste sie ersetzen dürfen. Der Absender oder der Host kann sie entfernen. | Der Host hält eine Vorschau im Arbeitsspeicher. Sie enthält ein Bild mit 224 × 126 Pixeln, neun Einzelbilder mit 72 × 40 Pixeln oder 80.000 Mono-Audiosamples. Die empfangende Engine öffnet nie eine Datei eines anderen Teilnehmers. |
| Eigene Tools, Game Experiences und Geräteintegrationen | Der Host ermittelt die installierten Regelwerke und stellt die unterstützten Optionen bereit. | Gäste können keinen Code anderer Teilnehmer ausführen, auf keine nativen Befehle zugreifen, über eine Einladung keine Pakete installieren und in einem Conversation-Spiel keinen privaten Platz eines anderen Spielers übernehmen. |

Im Verlauf für das Modell stehen die Namen der Spieler bei ihren Nachrichten. Der Host verknüpft die Charakterbögen bei der Einrichtung mit den Teilnehmer-IDs. Entstehen dabei zwei nicht zugewiesene Bögen mit demselben Spielernamen, erstellt ein neuer Versuch die mehrdeutigen Einträge neu und behält die bereits zugewiesenen Bögen. Der Host übernimmt Änderungen an Inventar, Gruppe und Trackern während des reservierten Zugs, auch wenn der Game-Bildschirm geschlossen ist.

Gast-Clients der Version 1 mit erweiterter Ansicht senden `X-Marinara-Adventure: 1`. Ohne diesen Header lässt der Host die erweiterten Abenteuerdaten, Vorschläge, Szene, Ausrüstungsangebote, Bedienelemente der Tasche und neuen Kampffelder weg. Ältere Clients lehnen unbekannte Felder ab. Der Header bestimmt nur die Struktur der Antwort. Für beide Varianten gelten dieselben Prüfungen zu Sichtbarkeit und Besitz.

<a id="recovery-and-limits"></a>

## Wiederherstellung und Grenzen

Jeder authentifizierte Teilnehmer hat eine gespeicherte monoton steigende Aktionssequenz und begrenzte Operationsbelege. Eine Wiederholung liefert das vorige Ergebnis; ein Replay bleibt veraltet, auch nachdem sein Beleg aus dem Cache mit 128 Einträgen gefallen ist. Persona-Snapshots an Nachrichten ändern sich nicht mit späteren Persona-Wechseln. Namen menschlicher und KI-Personas müssen für gezieltes Flüstern und Proben eindeutig sein.

Anzeige- und Persona-Namen sind öffentlich und beweisen daher nie, wem ein Platz gehört. Ein Spieler, der geht oder inaktiv wird, bekommt seinen alten Platz nur zurück, wenn seine Engine den privaten Wiederbeitrittsschlüssel dieses Platzes vorlegt: das Sitzungstoken aus der Aufnahme, die ihm den Platz ursprünglich zugewiesen hat, erneut als Bearer der neuen Beitrittsanfrage gesendet. Ohne ihn erhält eine Anfrage mit denselben Namen einen Namenskonflikt, und die Sitzungen des Platzes bleiben unberührt. Beide Engines halten den Schlüssel nur im Arbeitsspeicher. Nach einem Neustart der Gast-Engine entfernt der Host den alten Platz, bevor dieser Spieler dieselbe Persona wieder verwenden kann.

Persona-Wechsel in Game gelten ab der nächsten Rundengrenze. Vorhandene Bögen, aktuelle Werte, Inventarbesitz und Tracker-Datenschutzschlüssel folgen der stabilen Teilnehmeridentität; alte Nachrichten behalten ihre ursprüngliche Zuordnung. Belegt ein NPC vorher den gewünschten Namen, bleibt die alte Persona aktiv und der Spieler sieht einen Namenskonflikt. Vom Host veranlasstes Passen, Entfernen, Pausieren und Fortsetzen hinterlässt lokalisierte Ereignisse im selben Verlauf.

Game Mode speichert die erforderlichen Teilnehmer, jede Fassung einer eingereichten Aktion und einen eindeutigen Auswertungsauftrag in den vorhandenen Chat-Metadaten. Beim Sammeln der Aktionen und Speichern der zugeordneten Nachrichten kommt zuerst die Metadatenwarteschlange zum Einsatz, dann die Speichertransaktion. Anbieteraufrufe laufen außerhalb dieser Transaktion. Stop bricht das vertrauenswürdige Operationssignal ab. Verspätete Schreibvorgänge im Raum müssen weiterhin zum aktiven Auftrag passen. Bei einer Unterbrechung wartet der Zug auf den Host. Hat der GM noch nicht geantwortet, verwendet **Try the round again** (Runde erneut versuchen) die eingereichten Aktionen erneut. Hat der GM geantwortet, aber das Speichern der Charakteränderungen ist fehlgeschlagen, schließt **Try the round again** oder **Resume session** (Sitzung fortsetzen) das Speichern ohne weiteren Modellaufruf ab. In allen anderen Fällen startet **Resume session** die nächste Runde. Schlägt die Einrichtung fehl, bleibt sie in der Lobby, bis der Host sie prüft oder neu startet.

Es gibt keine feste Obergrenze für Menschen oder KI-Charaktere. Protokollversion 1 begrenzt jede Aktion auf 16 KiB. Für eine Anfrage mit Szenenvorschau sind bis zu 112 KiB erlaubt. Ein Snapshot fasst bis zu 256 KiB und 100 aktuelle Nachrichten. Jede Textnachricht darf bis zu 8.000 Zeichen enthalten. Die Engine begrenzt die Warteschlangen für Aufnahmeanfragen, Listener-Sockets, Anfragen, Long Polls, Sitzungen, Passwortableitungen und Generierungsaufträge. Pro Sitzung läuft eine Teilnehmerabfrage, pro Gast-Engine eine Connector-Abfrage. Komprimierung und Weiterleitungen sind gesperrt. Passwörter und Tokens stehen nie in URLs oder geteilten Snapshots.

Größere Räume hängen von Host-Ressourcen, Verbindungsdurchsatz und Modellkontext ab. Mitglieder werden nie stillschweigend entfernt, damit ein Update passt. Überschreitet ein geteiltes Update das Transportbudget, behält der Gast den letzten gültigen Zustand und kann gehen; der Host kann den Raum weiter verwalten und die Datenmenge verringern, damit Abfragen wieder funktionieren.

<a id="verification-record"></a>

## Prüfbericht

Automatisierte Nachweise verwenden temporären Speicher, eine lokale Test-CA und simulierte Modellanbieter. Sie ändern keine Zertifikate, Daten oder konfigurierten KI-Verbindungen eines Nutzers.

- `multiplayer-peer-security.regression.ts`: Prüfung von TLS-Kette, Hostname und Fingerabdruck vor HTTP-Datenoffenlegung; fehlerhafte/zu große/weiterleitende Antworten und Abbruch.
- `multiplayer-peer-server-security.regression.ts`: ausschließlich Raumrouten; Grenzen für Body, Header, Ausgabe, Rate und Parallelität sowie sofortiges Beenden des Listeners.
- `multiplayer-seat-key-security.regression.ts`: kopierte Namen oder ein falscher Wiederbeitrittsschlüssel übernehmen nie einen Platz oder dessen Flüstern; der Schlüsselinhaber kehrt auf denselben Platz zurück, und der Schlüssel erreicht nie andere Teilnehmer oder gespeicherte Chat-Daten.
- `multiplayer-room.regression.ts`: zwei Engines, Aufnahme, Besitzrechte, gefilterter Verlauf, Widerruf/Replay, sequenzielle Generierung und Game-Runden/Wiederherstellung für zwei Spieler.
- `multiplayer-session-flows.regression.ts`: zwei Engines über HTTPS mit echter Generierung und Game-Runtimes, simuliertem Anbieter und vollständigen Conversation-, Roleplay- und Game-Runden.
- `multiplayer-generation-policy.regression.ts` und `generation-output.regression.ts`: Executor-Einschränkungen, Ausschluss privater Bibliotheken, promptlokale Identitäten, gemeinsame Generierungssperre und Abschlusssemantik.
- `multiplayer-autonomy-security.regression.ts`: Wiederverwendung des Schedulers, Raumaktivitätsuhr, eine einzige Autorität und Stop-Rennen.
- `multiplayer-game-runtime.regression.ts`: Game-Einrichtung/Start/Intro, deterministische Zugeffekte, veraltete Schreibvorgänge und unterbrochene Einrichtung.
- `multiplayer-game-persona.regression.ts` und `multiplayer-game-projection.regression.ts`: Übertragung des Persona-Besitzes, Konfliktbehebung, Empfängerfilterung und begrenzte öffentliche Tracker.
- `e2e/multiplayer-guest-isolation.e2e.ts`: produktives Gast-Bundle mit bösartigem Text und versuchtem lokalem/Netzwerk-/nativem Zugriff in Desktop-Chromium, mobilem Chromium und mobilem WebKit.
- Gezielte Browsertests für Einrichtung und Bedienung prüfen Aufnahmewarnungen, Players, Game-Lobby, Touch-Layouts, hell/dunkel und Entwürfe/Wiederholungen.

Vor dem Merge `pnpm check`, relevante Node-Regressionen, `pnpm regression:prompt`, `pnpm smoke:ui` und die gezielte Browsermatrix am finalen Kandidaten erneut ausführen. Tatsächliche Ergebnisse und Revision im PR festhalten, CodeRabbit und eine gezielte Sicherheitsprüfung abschließen und unterstützte echte Geräte prüfen. Browseremulation ist kein Nachweis für den Home Screen echter iPhones/iPads oder Android-Geräte. Der native Android-Wrapper bleibt als Gast deaktiviert. Echte Geräte gelten bis zur Dokumentation ihrer Ergebnisse als ungeprüft; eine Viewport-Voreinstellung ist kein Unterstützungsnachweis.

Der Gast wird als klassische IIFE gebaut, weil ES-Modulladen mit opaker Origin sonst eine Lockerung von CORS erfordern würde. Produktions- und Entwicklungsstart bauen die festen lokalen Gast-Assets. Nach Änderungen am Gastcode bei laufendem Entwicklungsserver `node packages/client/scripts/build-multiplayer-guest.mjs` ausführen und die Gastansicht neu laden. Die Vollständigkeitsprüfung des Launchers umfasst beide isolierten Assets.

Folgeaufgabe für Übersetzungen: [#6854](https://github.com/Pasta-Devs/Marinara-Engine/issues/6854).
