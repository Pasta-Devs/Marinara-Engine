# Dateibasierte Speicherung

Diese Anleitung beschreibt, wie Marinara Engine Daten lokal ablegt. Wie die Ordner für Nutzende aussehen, steht unter [Wo deine Daten liegen](../data/where-data-is-stored.md).

## Verbindliche Datenquelle

Marinara legt die Datensätze der Anwendung als JSON-Abbilder unter `DATA_DIR/storage` ab:

```text
storage/
├── manifest.json
├── message-index-cache.json
└── tables/
    ├── chats/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── characters/
    │   ├── <encoded-character-id>.json
    │   └── ...
    ├── messages/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── message_swipes/
    │   └── <encoded-chat-id>.json
    └── ...
```

Mit `FILE_STORAGE_DIR` lässt sich das Verzeichnis `storage` überschreiben. Jede Tabellendatei enthält ein JSON-Array. In `manifest.json` stehen die Version des Speicherformats, der Speicherzeitpunkt, die Backend-Kennung und die Anzahl der Datensätze jeder registrierten Tabelle.

`message-index-cache.json` ist ein Cache, der das Starten beschleunigt. Der Store muss wissen, zu welchem Chat jede Nachricht gehört, und liest das aus den Dateien in `messages`. Ein paar Sekunden nach dem Start speichert der Server das Ergebnis in dieser Datei, und der nächste Start liest nur die Dateien in `messages`, deren Größe oder Änderungszeit sich geändert hat. Verbindliche Datenquelle bleiben die Dateien in `messages`. Du kannst den Cache jederzeit löschen: Der nächste Start liest dann alle Dateien in `messages` und schreibt den Cache neu. Backups enthalten ihn nicht.

### Aufgeteilte Tabellen

Seit Speicherformat 5 speichert die Engine **jede dateibasierte Tabelle als nach Besitzschlüssel aufgeteilte Dateien**, statt eine tabellenweite JSON-Datei neu zu schreiben. Untergeordnete Zeilen werden nach der Entität gruppiert, die ihren Lebenszyklus und Zugriff bestimmt: Nachrichten, Speicher, Agent-Läufe und Spielzustand nach Chat; Kartenverlauf und Galerien nach Charakter oder Persona; Lorebook-Einträge, Ordner und Verknüpfungen nach Lorebook; Prompt-Kinder nach Preset; soziale Zeilen nach Konto oder Beitrag. Eigenständige Datensätze verwenden eine Datei pro Primärschlüssel. Nur `message_swipes` wird indirekt über die übergeordnete Nachricht zugeordnet. `FILE_BACKED_TABLES` und `getFileTableShardStrategy()` in `file-table-rows.ts` sind verbindlich; für sichere Downgrades spiegelt der Offline-Befehl `unshard` in `scripts/protect-launcher-data.mjs` die vollständige Tabellenliste, und ein Regressionstest prüft, ob beide Listen übereinstimmen.

Die Änderungsverfolgung arbeitet pro aufgeteilter Datei, sodass ein Flush nur geänderte Besitzer berührt. Erreicht die Zeilenzahl einer Datei null, wird sie gelöscht, statt als leeres Array gespeichert zu werden. Dateinamen werden aus dem Besitzschlüssel prozentkodiert; bei zu langen oder reservierten Namen kommen Hash-Fallbacks zum Einsatz. Diese Kodierung ist eine Sicherheitsgrenze, weil importierte Profile beliebige IDs enthalten können. Ein Dateiname gruppiert nur Zeilen; jede Zeile speichert ihre eigenen Schlüssel.

Beim ersten Start mit neu aufgeteilten Tabellen werden vorhandene große Dateien automatisch migriert: Die Zeilen werden nach Besitzer gruppiert und als einzelne Dateien geschrieben, danach werden die große Datei **und ihre `.bak`-Datei** in `.pre-shard` umbenannt. Diese Dateien bilden die automatische Sicherung vor der Migration und werden von der Engine nie gelöscht. Eine `.migrating`-Markierung sagt der Wiederherstellung nach einem Absturz, welcher Kopie sie vertrauen kann: Die ursprüngliche große Datei bleibt maßgeblich, bis die Markierung entfernt wird. Erstellt ein älterer Build später neben den aufgeteilten Dateien erneut eine große Datei, werden die aufgeteilten Dateien verwendet, und die widersprechende große Datei wird mit einem Zeitstempel-Suffix `.post-downgrade-` isoliert, niemals zusammengeführt. Verwaiste untergeordnete Zeilen landen in der Datei `orphaned-rows`, statt verloren zu gehen. Ein Manifest aus einem neueren Speicherformat wird nicht geladen.

### Kartenbibliotheken (Format 12)

Charaktere und Personas teilen sich einen Satz Tabellen: `characters`, `character_card_versions`, `character_images` und `character_groups`. Die Spalte `library` (`"character"` oder `"persona"`) gibt an, in welcher Bibliothek eine Karte oder Gruppe abgelegt ist. Listen, Suchen und Namensabfragen filtern danach, Lesezugriffe per ID nicht. Eine Karte wird also unabhängig von ihrer Bibliothek weiterhin gefunden. Die Persona-API (`/api/characters/personas/...`) ist eine Sicht auf die Persona-Bibliothek: Sie antwortet nur für Persona-Karten, listet gespeicherte Versionen als flache Persona-Momentaufnahme und Gruppen mit `personaIds` und meldet `isActive: "false"` (die aktive Persona steht in den Einstellungen).

Die Routen für Kartenlisten (`GET /api/characters`, `/catalog`, `/catalog/tags`, `/groups/list`) nehmen `?library=character|persona` an; der Standard ist `character`. `POST /api/characters/:id/move` legt eine Karte unter derselben ID in der anderen Bibliothek ab. Ihre Versionen, Galerie und Chats bleiben also mit ihr verbunden. Zwei Ordner werden pro Bibliothek geführt und ziehen mit der Karte um: `avatar-models/<library>/<id>` und `gallery/<library>-videos/<id>` (`services/storage/card-library-folders.ts`). Der Umzug benennt sie um, bevor er `library` schreibt. Bei jedem Start wird ein unter der falschen Bibliothek abgelegter Ordner wieder unter der Bibliothek seiner Karte einsortiert (`reconcileCardLibraryFolders`). Beim Wiederherstellen einer gespeicherten Persona-Version wird die ganze Karte wiederhergestellt, außer die Version entspricht genau der Karte, die aus ihren flachen Feldern rekonstruiert wird. Das gilt für jede aus Format 11 migrierte Version; bei diesen bleiben die nur auf der Karte vorhandenen Felder der aktuellen Karte erhalten.

Die Kartenrouten per ID (`/api/characters/:id/...`) bedienen Karten aus beiden Bibliotheken. Die Persona-Routen (`/api/characters/personas/:id/...`) bleiben erhalten, bis die Agentenpakete sie nicht mehr nutzen: Ihre Galerie-, Clip- und Versionsrouten verwenden dieselben Handler, die für die Persona-Routen registriert sind (`registerCardMediaRoutes` in `characters.routes.ts`). Ihre flachen Speichervorgänge laufen über den Persona-Codec mit derselben Warteschlange und denselben Prüfungen. Speichervorgänge für eine Karte warten in einer gemeinsamen Warteschlange (`withCardUpdateQueue` in `characters.storage.ts`), unabhängig von ihrer Route. Die Sperrreihenfolge ist Warteschlange, dann Kartensperre oder Avatar-Dateisperre, dann Store-Transaktion. Ein Schreibzugriff auf `data` einer Karte ersetzt ganze Einstellungen, statt sie zusammenzuführen (`WHOLE_VALUE_CARD_EXTENSIONS`, `null` leert eine), und prüft neue Farben, Tracker-Farben und den Avatar-Bildausschnitt für beide Bibliotheken. Werte, die der Schreibzugriff nicht ändert, werden nicht erneut geprüft. Eine Karte mit einem älteren gespeicherten Wert lässt sich also weiterhin vollständig speichern. Eine gespeicherte Version, deren gespeichertes JSON unlesbar ist, erscheint in der Liste als leere Karte und lässt sich nicht wiederherstellen. Was einer Karte in Chats gehört, richtet sich nach ihrer Rolle dort, nicht nach ihrer Bibliothek: Beim Löschen werden ihre Lorebook-Verknüpfungen und Noodle-Konten beider Arten entfernt. Ihre Szenenclips und Card field alternatives zählen die Chats, in denen sie zur Besetzung gehört oder der Spieler ist. Anlegen (`POST /api/characters` mit `library`), Duplizieren und Exportieren laufen über die eigene Bibliothek der Karte. Eine über die Kartenroute exportierte Persona wird also wieder als Persona importiert.

Format 11 und älter hielten Personas in `personas`, `persona_card_versions`, `persona_images` und `persona_groups`. Diese Tabellen bleiben als `RETIRED_FILE_BACKED_TABLES` registriert, damit die normale Wiederherstellung einzelner Dateien sie laden kann. `mergeLegacyPersonaTables()` führt sie einmalig beim Start in die Charaktertabellen zusammen, ohne IDs zu ändern (`db/persona-library-migration.ts`). Eine ID, die bereits ein Charakter verwendet, blockiert den Start mit der Seite für gesperrten Speicher, bevor etwas geschrieben wird. Andernfalls wird das Manifest auf 12 angehoben, die Zeilen werden in die Charaktertabellen geschrieben, `storage/persona-library-merge.done` hält die zusammengeführten Schlüssel fest, und jedes alte Verzeichnis bleibt als `tables/<name>.pre-v12` erhalten. Profil-Backups enthalten Personas weiterhin in den vier Persona-Tabellen in ihrer Format-11-Struktur, damit eine ältere Installation sie importieren kann. Beim Importieren werden sie zurück zugeordnet (`services/backup/profile-card-tables.ts`).

### Einträge der Chat-Zusammenfassung (Format 13)

Format 13 hat die Einträge der Chat-Zusammenfassung verschoben: Sie liegen in der Tabelle `chat_summary_entries`, eine Zeile pro Eintrag, aufgeteilt nach `chatId`, statt in `metadata.summaryEntries` der Chat-Zeile. `moveSummaryEntriesOutOfChatRows()` in `db/summary-entries-migration.ts` verschiebt alle noch in den Chat-Metadaten enthaltenen Einträge in Zeilen und führt sie anhand der Eintrags-ID zusammen. Das läuft bei jedem Start, nicht nur einmal, weil ein Build mit Format 12 nach einem Downgrade die Einträge wieder in die Metadaten schreibt. Schlägt die Migration eines Chats fehl, wird das protokolliert und beim nächsten Start erneut versucht. Ein Build mit Format 12 würde die zusammengestellte Zusammenfassung als einen künstlich erzeugten Eintrag anzeigen. Deshalb wurde das Format angehoben.

### Gruppierte Pakettabellen (Format 14)

`STORAGE_VERSION` ist 14. Ein Capability-Paket kann seine Tabellen mit `registerTables(tables, { groupRows: true })` registrieren. Eine solche Tabelle hält ihre Zeilen in 32 Dateien pro Tabelle statt in einer Datei pro Zeile, weil sich eine große Pakettabelle Datei für Datei nur langsam öffnen lässt. Ohne die Option wird eine Tabelle wie bisher gespeichert. Ein Build mit Format 13 würde die neuen Dateien nicht lesen und die Tabelle als leer anzeigen. Deshalb wurde das Format angehoben.

`tables/<table>/` enthält dann `group_0000.jsonl` bis `group_0031.jsonl`, jeweils mit einer `.bak`-Datei gleichen Inhalts, sowie `layout.marker` mit seiner Kopie `layout.marker.bak`. Die Datei einer Zeile ergibt sich aus dem FNV-1a-Hash ihres Primärschlüssels modulo 32 (`platform/grouped-table-files.ts`). Zeilen, deren Schlüssel fehlt, leer oder kein Text ist, bleiben in `orphaned-rows.json`.

Jede Textzeile ist ein Datensatz: eine CRC-32, ein Tabulator und JSON mit einer steigenden Nummer `n`, dem Schlüssel `k` und der Tabellenzeile `r`. Ein Datensatz ohne Tabellenzeile ist eine Löschung. Eine neu geschriebene Datei beginnt mit einer Textzeile, die das `n` nennt, bis zu dem sie vollständig ist (`upTo`), und die Anzahl der Bytes, die auf sie folgen (`rest`), damit eine abgeschnittene Datei nicht für vollständig gehalten wird. Beim Neuschreiben wird diese Textzeile um ein Leerzeichen aufgefüllt, wenn die neue Datei genau die Größe hätte, die die `.bak`-Datei bereits hat, damit sich ein unvollendetes Neuschreiben immer als Größenunterschied zeigt. Ein Speichervorgang hängt an die Datei an, synchronisiert sie und macht dann dasselbe mit der `.bak`-Datei. Eine Datei wird aus dem Arbeitsspeicher neu geschrieben, beide Kopien atomar, wenn sie das Doppelte ihrer Größe an gültigen Daten (oder 64 KB) überschreiten würde, nach einem fehlgeschlagenen Schreiben oder Synchronisieren und nachdem beim Laden ein Schaden gefunden wurde. Beim Laden gilt pro Schlüssel das höchste `n`. Eine beschädigte Textzeile wird übersprungen. Die `.bak`-Datei wird gelesen, wenn die Hauptdatei beschädigt, abgeschnitten oder anders groß ist. Hat eine Datei eine beschädigte Textzeile, die keine andere Kopie ersetzt, bleibt von ihr eine `.corrupt`-Kopie erhalten. Gruppendateien werden nie gelöscht.

Der Ordner entscheidet über das Layout: Ein gruppierter Ordner wird gruppiert gelesen und geschrieben, auch wenn das Paket die Tabelle ohne die Option registriert. Die Option startet nur eine Umwandlung, die im Hintergrund läuft, eine Tabelle nach der anderen:

1. Den freien Speicherplatz prüfen. Reicht er nicht, bleibt die Tabelle bei Zeilendateien, und der nächste Start versucht es erneut.
2. `manifest.json` und `manifest.json.bak` auf 14 anheben und `layout.converting` schreiben.
3. Das Archiv `tables/<table>.json.pre-v14` aus den Zeilendateien schreiben, so wie sie auf der Festplatte liegen, danach alle 32 Gruppendateien aus den festgeschriebenen Zeilen. Speichervorgänge schreiben währenddessen weiter Zeilendateien.
4. In einem Speichervorgang ohne offene Transaktion die seitdem erfolgten Änderungen an die Gruppendateien anhängen und dann die Markierung schreiben. Von da an gelten die Gruppendateien als maßgeblich.
5. Die Zeilendateien löschen. Eine Zeilendatei, die neuer als die Markierung ist, bleibt erhalten, wird nicht gelesen und wird im Protokoll gemeldet.

Eine Tabelle ohne Dateien wird ab ihrem ersten Speichern gruppiert. Die Umwandlung und das Löschen der Zeilendateien warten, solange eine ZIP- oder Ordnersicherung den Speicherordner kopiert. Eine ZIP-Sicherung übernimmt eine wachsende Gruppendatei in dem Stand, den sie beim Öffnen hat.

Um ein Archiv wiederherzustellen, stoppe den Server und leere `tables/<table>/`, behalte aber `orphaned-rows.json` und `orphaned-rows.json.bak`. Sie enthalten die Zeilen ohne Textschlüssel und stehen nicht im Archiv. Lege eine Kopie des Archivs unter dem Namen `restored_archive.json` in den Ordner und starte den Server. Die Engine liest diese Kopie nur, wenn der Ordner keine Layout-Markierung und keine Zeilendateien hat. Sie schreibt die Zeilen direkt in Gruppendateien, auch bei einer Tabelle ohne `groupRows`, und entfernt danach die Kopie. Bis die Markierung geschrieben ist, wird aus der Kopie geladen, sodass eine unterbrochene Wiederherstellung von vorn beginnt. Liegt die Kopie neben einer Markierung oder neben Zeilendateien, wird sie nicht gelesen: Die Engine benennt sie in `restored_archive.json.unused-<time>` um und protokolliert eine Warnung. Die Engine liest eine Datei als eine einzige Zeichenkette, deshalb lässt sich ein Archiv über etwa 512 MB so nicht wiederherstellen. Das Archiv selbst wird nie automatisch gelöscht.

## Laufzeitmodell

`createFileNativeDB()` in `packages/server/src/db/file-backed-store.ts` lädt die Tabellen-Abbilder beim Start in den Arbeitsspeicher. `db/file-table-store.ts` hält die Zeilen im Arbeitsspeicher und führt Abfragen und Transaktionen aus, ohne ein Node-Modul zu importieren; `platform/file-table-disk.ts` liest und schreibt die Dateien. Lesen und Ändern erledigt der Server über die dateibasierten Operationen aus `db/file-query.ts`. `db/file-schema.ts` liefert kollisionssichere Metadaten zu Tabellen und Spalten für die Definitionen in `db/schema/`.

Die verkettbare API aus `select`, `insert`, `update` und `delete` hält die Speicherdienste schlank und bleibt dabei unabhängig von einer externen Datenbank oder einem ORM. Filter und Sortierung sind ausdrücklich als Ausdrucksobjekte definiert. Der Store wertet deshalb nie Abfragetexte aus.

Tabellen deklarieren natürliche Schlüssel über `fileTable(..., { uniqueBy: [...] })`. Vor jeder Einfügung oder Änderung prüft der Store die Primärschlüssel und die deklarierten natürlichen Schlüssel gegen den vollständigen Änderungsvorschlag – erst danach ändert er die Datensätze im Arbeitsspeicher. Eine verletzte Bedingung lässt die Tabelle also unangetastet. Gilt die Eindeutigkeit nur für einen Teil der Datensätze, ergänzt eine Regel das Prädikat `when`.

Heruntergeladene Capability-Pakete können eigene Instanzen von Dateitabellen mitbringen. Der Store löst sie zuerst über die Objektidentität und danach über den registrierten Tabellennamen auf. So kann Speichercode aus einem Paket gefahrlos auf Tabellen der Engine zugreifen.

## Speichern und Wiederherstellen

Schreibvorgänge markieren die betroffenen Tabellen als geändert. Eine kurze Entprellzeit fasst dicht aufeinanderfolgende Änderungen zusammen, und ein Sicherheitstimer schreibt Ausstehendes regelmäßig weg. Beim geordneten Herunterfahren wartet Marinara laufende Schreibvorgänge ab und sichert anschließend alle Datensätze, die sich währenddessen geändert haben.

Jedes Abbild landet zunächst in einer temporären Datei, wird geleert und dann atomar umbenannt. Vor dem Ersetzen frischt Marinara das letzte intakte Abbild als `.bak`-Datei auf. Ist die Hauptdatei beim Start unlesbar, stellt Marinara sie nach Möglichkeit aus dem Backup wieder her. Taugt keine der beiden Kopien, verschiebt Marinara die beschädigten Dateien mit einem Zeitstempel-Suffix in Quarantäne und startet nur diese eine Tabelle leer – die Oberfläche bleibt so für die Wiederherstellung erreichbar.

## Schreib-Lease

Nur ein Serverprozess schreibt zur selben Zeit in ein Speicherverzeichnis. Beim Start legt der Store darin das Verzeichnis `.writer-lease` an, mit einer Datei `owner.json`, die PID, Host-ID, Boot-ID, PID-Namespace, Hostnamen und ein zufälliges Token des Schreibers festhält, und entfernt es beim Beenden wieder. Ein zweiter Prozess, der eine Lease vorfindet, verweigert den Start mit einem `StorageWriterLeaseError`, sofern er nicht nachweisen kann, dass der vorherige Schreiber nicht mehr läuft.

Um das nachzuweisen, muss der zweite Prozess zuerst feststellen, dass beide auf derselben Maschine liefen: eine übereinstimmende Host-ID, das app-private Home-Verzeichnis von Termux oder, wenn eine Seite keine Host-ID hat, Speicher, den nur diese Maschine erreichen kann. Unter Linux und Android ist das ein lokales Dateisystem. Unter Windows ist es ein Laufwerk vom Typ `Fixed` (kein Netzwerk-, Wechsel- oder UNC-Pfad), und die Lease muss von einem nativen Windows-Schreiber mit dem Namen dieses Computers stammen. Eine Lease auf derselben Maschine wird zurückgeholt, wenn sie zu einem früheren Boot gehört (unter Windows zählen Bootzeiten, die bis zu 5 Minuten auseinanderliegen, als derselbe Boot), wenn ihr Liveness-Socket nicht mehr antwortet (Docker und Termux) oder wenn ihre PID beendet ist oder (außer beim Windows-Laufwerksnachweis) inzwischen zu einem neueren Prozess gehört. Gemeinsam genutzter Speicher und Netzwerkspeicher bleiben gesperrt, und die Fehlermeldung nennt die Lease, die du von Hand entfernst, sobald alle Prozesse gestoppt sind.

`scripts/regressions/server/storage-writer-lock.regression.ts` deckt diese Nachweise ab.

## Transaktionen

Transaktionen arbeiten mit Copy-on-write-Abbildern, deren Gültigkeitsbereich `AsyncLocalStorage` festlegt. Eine Tabelle wird erst kopiert, wenn die Transaktion sie zum ersten Mal ändert. Wirft der Callback einen Fehler, setzt Marinara nur die Tabellen dieser Transaktion zurück; parallele Schreibvorgänge an anderen Tabellen bleiben erhalten.

## Eine Tabelle hinzufügen

So gehst du vor, wenn neue Daten dauerhaft gespeichert werden sollen:

1. Definiere die Tabelle in `packages/server/src/db/schema/` mit `fileTable` und den dateibasierten Spalten-Buildern.
2. Exportiere sie aus `db/schema/index.ts`.
3. Deklariere natürliche Schlüssel über die Tabellenoption `uniqueBy`.
4. Trage den Namen in `FILE_BACKED_TABLES` ein; füge die stabile übergeordnete Spalte zu `SHARD_KEY_COLUMNS` hinzu, wenn die Zeilen nach einem Besitzer statt nach ihrem Primärschlüssel gruppiert werden sollen.
5. Lege bei Bedarf Cascade- oder Set-null-Beziehungen in `file-table-rows.ts` fest. Eine Tabelle, die Zeilen pro Swipe einer Nachricht hält (eine Spalte `swipeIndex`), kommt in `SWIPE_KEYED_TABLES` in `services/storage/swipe-state.ts`, damit beim Löschen eines Swipes seine Zeilen entfernt und die folgenden neu nummeriert werden, oder mit Begründung in `SWIPE_INDEX_EXEMPT_TABLES`. Die Swipe-State-Regression schlägt fehl, bis die Tabelle in einer dieser Listen steht. Zustand, der andere Zeilen ändert, während sein Swipe angezeigt wird, kommt in die Liste der Handler für den angezeigten Swipe in `chats.storage.ts`. Diese Handler laufen innerhalb der Nachrichtentransaktion. Zwei Effekte werden nach deren Commit geschrieben, weil sie die Metadaten-Warteschlange des Chats brauchen: die von den Handlern gesammelten Änderungen an Chat-Variablen und Lorebook-Timing (eingespielt, sobald die Nachrichtenwarteschlangen freigegeben sind) und das Game-Mode-Inventar, das `setActiveSwipe` und `removeSwipe` selbst umschalten.
6. Ergänze Metadaten zu JSON-Spalten in `services/mari-db/mari-db.service.ts`, sobald ein Textfeld strukturiertes JSON enthält.
7. Prüfe, ob Backup und Wiederherstellung des Profils weiterhin funktionieren.
8. Führe `pnpm check` und die passenden Speicher-Regressionstests aus.

Halte Tabellendefinitionen, Beziehungs-Metadaten, Profil-Portabilität und die Mari-DB-Validierung in derselben Änderung auf einem Stand.
