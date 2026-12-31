# Regelsätze für Game mode schreiben

Ein Regelsatz erklärt Game mode, wie ein Tischrollenspiel funktioniert: welche Würfel bei einer Probe geworfen werden, was auf dem Charakterbogen steht, welche Ressourcen verbraucht werden und was eine Rast wiederherstellt. Schreib einen, um dein eigenes System in Game mode zu bringen und es zu teilen. Wenn du mit einem fremden Regelsatz spielen möchtest, siehe [Mit einem Regelsatz spielen](../game/rulesets.md).

Ein Regelsatz besteht aus einer JSON-Datei. Sie enthält Daten, keinen Code. Nichts darin wird ausgeführt, und der Import kann deinem Computer nicht schaden. Lies vor dem Import einer fremden Datei den Text für den Game Master, denn er wird in jedem Spiel mit diesem Regelsatz an das Modell gesendet.

Auf dieser Seite geht es darum, einen Regelsatz anzufangen, auszuprobieren und zu teilen. Wenn du ihn zuerst planen möchtest – wie die Teile zusammenpassen, wie tief die Kampfregeln gehen sollen und was bei anderen Systemen funktioniert hat –, lies die [Anleitung zum Regelsatzentwurf](ruleset-design-guide.md). Für einen kleinen Regelsatz aus einem Formular statt einer JSON-Datei nutze **Chat-Einstellungen → Regelsatz → Neuer Regelsatz…** (siehe [Deinen eigenen Regelsatz erstellen](../game/rulesets.md#make-your-own-ruleset)).

<a id="start-a-ruleset"></a>

## Einen Regelsatz anlegen

1. Kopiere die Beispieldatei, deren Würfelmechanik zu deinem System passt:
   - [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) ist ein kleines 2d6-System mit drei Werten. Es zeigt, dass das Format weder einen d20 noch sechs Attribute voraussetzt.
   - [`gravewatch.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/gravewatch.json) ist ein kleiner Pool mit zehnseitigen Würfeln, drei Grundwerten und sechs Tätigkeiten.
   - Das offizielle [Paket für 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014) ist ein vollständiges Beispiel. Der Agent organizer installiert dessen `ruleset.json` und `catalogs/`.
2. Ersetze `id` durch deine eigene ID. Sie besteht aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen, etwa `ember-roads`.
3. Öffne deine Kopie in einem Texteditor wie Notepad oder VS Code und speichere sie mit der Endung `.json`. Ändere zuerst `name`, dann die Namen der Attribute in `sheet`, danach `rests` und den Text unter `gm`. [Bestandteile der Datei](#parts-of-the-file) führt jeden Schlüssel auf, und unter [Referenzseiten](#reference-pages) findest du die Seiten, die sie erklären.
4. Importiere die Datei (siehe [Deinen Regelsatz ausprobieren](#try-your-ruleset)). Der Import prüft die gesamte Datei, bevor er etwas speichert, und nennt dir die ersten drei Fehler mit ihrer Stelle in der Datei.
5. Erstelle ein neues Spiel (siehe [Game mode: Erste Schritte](../game/getting-started.md)), wähle deinen Regelsatz unter **Rules** (Regeln) und spiele einige Proben.

Wenn es nicht funktioniert hat, siehe [Fehlerbehebung](#troubleshooting).

Damit dein Editor dir beim Schreiben hilft, füge folgende Zeile als erste Zeile innerhalb der äußeren geschweiften Klammern der Datei ein. Sie verweist den Editor auf das JSON-Schema:

```json
"$schema": "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Engine/staging/docs/extending/ruleset.schema.json",
```

Das Schema erkennt falsch geschriebene Schlüssel und falsche Typen. Es kann nicht prüfen, ob Namen auf vorhandene Dinge verweisen, etwa ob eine Fertigkeit ein existierendes Attribut nennt. Das prüft der Import. Du kannst in jedem Objekt eine Zeile `"$comment": "..."` als Notiz für dich ergänzen. Die Engine ignoriert sie.

<a id="what-a-ruleset-can-and-cannot-do"></a>

## Was ein Regelsatz kann und was nicht

Ein Regelsatz gestaltet eine Mechanik aus, die die Engine bereits kennt. Die Engine kennt fünf Arten, eine Probe aufzulösen, und deine Datei wählt eine davon mit `resolution.kind`:

- **`dice-sum`**: Würfel werfen, Zahlen vom Bogen addieren und einen Schwierigkeitswert erreichen oder übertreffen. Das deckt d20-Systeme, Systeme mit 2d6 plus Attribut und viele weitere ab.
- **`dice-pool`**: Die eigene Würfelanzahl des Charakters werfen und die Würfel zählen, die einen Zielwert erreichen. Das deckt Systeme ab, in denen ein Wert für eine Handvoll Würfel statt für einen Bonus steht.
- **`dice-highest`**: Einen Pool werfen und seinen höchsten Würfel ablesen oder seine höchsten paar Würfel addieren. Das deckt Blades in the Dark und Trophy Dark ab.
- **`roll-against`**: Auf oder unter (oder über) die Zahl vom Bogen würfeln. Das deckt Prozentfertigkeiten und GURPS-Proben ab.
- **`symbol-pool`**: Erzählwürfel zusammenstellen und aufwerten und dann gegnerische Symbole gegeneinander aufheben. Das deckt Genesys-Proben und -Kämpfe ab.

Alle fünf werden unter [Auflösungsarten](ruleset-checks.md#resolution-kinds) vollständig beschrieben. Die [Anleitung zum Regelsatzentwurf](ruleset-design-guide.md#checks-dice-and-the-sheet) nennt weitere Systeme, zu denen die einzelnen Arten passen.

Eine Mechanik, die in keine dieser Formen passt, etwa vergleichende Pools oder Summenpools mit einem Wild Die (wie in OpenD6), lässt sich nicht in einer Regelsatzdatei ausdrücken. Sie braucht eine neue Auflösungsart in der Engine, also einen Codebeitrag mit Tests. Wenn dein System so etwas benötigt, [öffne einen Funktionswunsch](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) im Engine-Repository und beschreibe die Mechanik anhand einiger durchgerechneter Würfe. Diese Würfe werden zu den Tests.

Dasselbe gilt für alles andere, was der Engine fehlt, damit dein Regelsatz funktioniert, ob bei Proben, Charakterbögen, Gegenständen oder Kämpfen: [Öffne ein Issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) im Engine-Repository und beschreibe, was deine Regeln brauchen, statt sie passend zu machen.

Game mode löst einen Kampf entweder nach den eigenen Kampfregeln von Marinara oder nach den Regeln deines Regelsatzes auf. Ein optionaler `battle`-Block stellt Marinaras Kampfsystem die Zahlen deiner Charakterbögen bereit; siehe [Kämpfe](ruleset-combat.md#battles-lending-the-sheet-to-marinaras-combat). Ein optionaler `combat`-Block legt fest, wie der Regelsatz den Kampf selbst auflöst; siehe [Kampfregeln](ruleset-combat.md#combat-a-fight-your-own-rules-resolve). Ein optionaler `cya`-Block definiert Kämpfe als wenige große Entscheidungen; siehe [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights). Die **Kampfpräferenz** des Spiels wählt die Darstellung **Turn-based**, ein Schlachtfeld in **Tactical**, wenn der Regelsatz Entfernungen definiert, **Choose Your Action**, wenn er einen `cya`-Block hat, oder **Narrated** (erzählt): Dabei erzählt der Game Master den Kampf in der Geschichte, und keine Regeln lösen ihn auf. Ein Regelsatz kann mit `combat.styles` einschränken, welche dieser Stile seine Spiele verwenden, wobei `classic` die ID von **Turn-based** ist (siehe [Positionen: ein Kampf auf einem Brett](ruleset-combat.md#positions-a-fight-on-a-board)). Welche Arten zu deinen Regeln passen, erfährst du unter [Die Kampfarten für deinen Regelsatz wählen](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). Wie tief die Kampfregeln eines Regelsatzes gehen sollten, steht unter [Kampf](ruleset-design-guide.md#combat) im Leitfaden zum Regelsatz-Design.

<a id="parts-of-the-file"></a>

## Bestandteile der Datei

| Schlüssel | Inhalt |
| --- | --- |
| `schemaVersion` | Immer `1`. |
| `id`, `version` | Der Name deines Regelsatzes für die Engine und eine ganze Zahl, die du bei jeder veröffentlichten Änderung erhöhst. |
| `name` | Der im Einrichtungsassistenten sichtbare Name. |
| `edition` | Optional. Eine Zeile zur Ausgabe oder zum Entwurf. |
| `license` | Optional. Eine SPDX-ID und der von deiner Quelle verlangte Urheberhinweis. |
| `coverage` | Was der Regelsatz abdeckt, mit einer einzeiligen Zusammenfassung für den Einrichtungsassistenten. |
| `resolution` | Wie eine Probe oder ein Rettungswurf gewürfelt wird. |
| `sheet` | Alles auf dem Charakterbogen. |
| `party` | Optional. Ein gemeinsamer Gruppenbogen, etwa für eine Besatzung, ein Schiff oder gemeinsame Story-Punkte. |
| `clocks` | Optional. Fortschrittsuhren, die der Game Master erstellt und weiterschaltet, und die Größen, die er verwenden darf. |
| `rests` | Was jede Art von Rast wiederherstellt und entfernt. |
| `gm` | Der Text für das Game-Master-Modell und die Bogenwerte, die es für jeden Charakter sieht. |
| `gmReference` | Optional. Ausführlichere Regeln für den Game Master, bis zu 16.000 Zeichen. |
| `catalogs` | Optional. Fertige Einträge im Bogeneditor, damit Spieler lange Listen nicht von Hand eingeben müssen. |
| `items` | Optional. Die Begriffe, in denen deine Gegenstände geschrieben sind: Kategorien, Seltenheiten, Werte, Trageplätze, Geld. |
| `battle` | Optional. Was ein Kampf vom Bogen lesen und danach zurückschreiben darf. |
| `combat` | Optional. Wie deine eigenen Regeln einen Kampf auflösen und was der Kampfbildschirm anschließend anzeigt. |
| `cya` | Optional. Wie ein Kampf in Choose Your Action abläuft. |
| `layers` | Optional. Varianten deines Regelsatzes, die ein Spieler bei der Spielerstellung einschaltet. |

[Charakterbögen im Regelsatz](ruleset-sheets.md) erklärt `sheet`, `party`, `clocks`, `rests`, `gm` und `gmReference`. Die anderen Schlüssel haben jeweils eine eigene Seite (siehe [Referenzseiten](#reference-pages)).

Die Datei darf bis zu 512 KB groß sein (vor Capability API 1.340 waren es 256 KB). Text, der in einem Prompt landet – Namen, Beschriftungen und Game-Master-Text –, darf keine Zeilenumbrüche, eckigen Klammern oder doppelten geschweiften Klammern enthalten.

IDs innerhalb des Bogens, etwa für Attribute, Fertigkeiten, Felder und Pools, bestehen aus Kleinbuchstaben, Ziffern und Unterstrichen und beginnen mit einem Buchstaben, zum Beispiel `grit_max`. Halte IDs nach der Veröffentlichung stabil, weil gespeicherte Charaktere, andere Regelsätze, die deine Kataloge nutzen, und Experience-Overlays auf sie verweisen.

<a id="reference-pages"></a>

## Referenzseiten

Lies die Regelsatzseiten in dieser Reihenfolge:

1. Regelsätze für Game mode schreiben (diese Seite): einen Regelsatz anfangen, ausprobieren und teilen.
2. [Anleitung zum Regelsatzentwurf](ruleset-design-guide.md): einen Regelsatz planen, die Tiefe seiner Kampfregeln wählen und von bereits umgesetzten Systemen lernen.
3. Die Referenzseiten unten, jeweils zu einem Thema, in der Reihenfolge, in der du sie voraussichtlich brauchst.
4. [Kreaturenpakete schreiben](writing-creature-packs.md): Bilder für dein Bestiarium auf dem Kampfbrett.

Die Referenzseiten:

- [Proben im Regelsatz](ruleset-checks.md): die fünf Auflösungsarten, Ergebnisbereiche, Proben, die auf ihre eigene Art würfeln, und Ressourcenausgaben oder Talismane, die einen Wurf verändern.
- [Charakterbögen im Regelsatz](ruleset-sheets.md): Attribute, Fertigkeiten, Felder und Listen, Live-Zustände, Wundleisten, Abzüge, Rasten, der Text für den Game Master, der Gruppenbogen und Fortschrittsuhren.
- [Kataloge im Regelsatz](ruleset-catalogs.md): vorgefertigte Einträge, die der Bogeneditor in einer Auswahl anbietet.
- [Mechanik von Regelsatzeinträgen](ruleset-mechanics.md): der `mechanics`-Block eines Katalogeintrags, den Proben, Rasten und Kämpfe lesen.
- [Charaktererstellung im Regelsatz](ruleset-character-builder.md): einen Charakter schrittweise erstellen, von Volk und Klasse bis zu Werten, Ausbildungen, Zaubern und Ausrüstung.
- [Gegenstände im Regelsatz](ruleset-items.md): Kategorien, Waffen, Rüstungen, Munition, Beute, Geld, Startausrüstung und Märkte.
- [Kämpfe im Regelsatz](ruleset-combat.md): der `battle`-Block und der `combat`-Block, mit Bestiarium, Brett, Reaktionen und vergleichenden Proben.
- [Regelsatzebenen, Übersetzungen und Migrationen](ruleset-layers-and-translations.md): Varianten, die ein Spieler für ein einzelnes Spiel einschaltet, Übersetzungen und das Übertragen von Werten auf neue IDs, wenn sich ein Charakterbogen ändert.

<a id="try-your-ruleset"></a>

## Deinen Regelsatz ausprobieren

Bevor du anfängst, schalte **Allow custom agent imports** (Import eigener Agenten erlauben) unter **Settings → Advanced → Danger zone** (Einstellungen → Erweitert → Gefahrenbereich) ein. Importierte Regelsätze verwenden denselben Sicherheitsschalter wie importierte Agenten, deshalb ist er aus, bis du ihn einschaltest. Der Import braucht außerdem Zugriff über localhost oder das Admin-Secret (**Settings → Advanced → Server & updates → Admin access**).

1. Öffne das Panel **Agents** und wähle **Import agents** (Agenten importieren), das Download-Symbol in der Schaltflächenreihe oben im Panel.
2. Wähle **Game mode ruleset** (Regelsatz für Game mode) und deine JSON-Datei oder eine Regelsatz-Paketdatei mit der Endung `.ruleset.json` (siehe [Deinen Regelsatz teilen](#sharing-your-ruleset)).
3. Lies die Prüfung. Sie zeigt Name, Version, Lizenz, Umfang des Regelsatzes und den Text für den Game Master. Wähle **Import** (importieren).

Dein Regelsatz erscheint im Bereich **Rules** des Panels und in der Auswahl **Rules** des Einrichtungsassistenten für neue Spiele. Ein aus einer Datei importierter Regelsatz wird als `local/<your id>` abgelegt. Er wird dadurch nie mit einem offiziellen oder fremden Regelsatz verwechselt.

<a id="change-a-ruleset-you-already-imported"></a>

### Einen bereits importierten Regelsatz ändern

Eine importierte Version wird niemals überschrieben. Importierst du eine geänderte Datei mit derselben `version`, wird der Import abgelehnt und fordert eine höhere Nummer. Ein Spiel bleibt bei der Version, mit der es erstellt wurde, bis der Spieler in seinem Journal **Dieses Spiel aktualisieren** wählt. Ein Import ändert die Mathematik einer laufenden Kampagne deshalb nie.

Beim Entwerfen lautet die Folge: bearbeiten, `version` erhöhen, importieren, dann ein neues Spiel beginnen oder das Spiel, in dem du testest, aktualisieren. Alte Versionen bleiben neben der neuen installiert, bis du den Regelsatz aus dem Bereich **Rules** entfernst. Verwendet ein Spiel einen entfernten Regelsatz noch, meldet es ihn als fehlend, bis du ihn erneut importierst.

Änderst du die Form des Bogens durch Hinzufügen, Entfernen oder Umbenennen von Einträgen, erhöhe auch `sheet.version`. Vorhandene Bögen werden tolerant gelesen: Dem neuen Bogen unbekannte Werte bleiben erhalten, fehlende Werte verwenden ihre Standards.

<a id="sharing-your-ruleset"></a>

## Deinen Regelsatz teilen

Es gibt vier Möglichkeiten zum Teilen. Eine Experience kann deinem Regelsatz über ein Overlay auch Abenteuerinhalte hinzufügen (siehe [Ebenen, Overlays und Migrationen](ruleset-design-guide.md#layers-overlays-and-migrations)).

### Als Datei

Schick die JSON-Datei an einen Freund. Er importiert sie genauso wie du.

<a id="as-a-package-file"></a>

### Als Paketdatei

Ein Regelsatz, der für eine einzelne Datei zu groß ist und Kataloge in eigenen Dateien hat, wird als einfache JSON-Datei mit dem Namen `<name>.ruleset.json` geteilt. Sie enthält das Paketmanifest und die Dokumente des Regelsatzes, jedes als Base64 gespeichert (eine Art, eine Datei als reinen Text zu schreiben):

```json
{
  "format": "marinara-ruleset",
  "version": 1,
  "manifest": { "kind": ["ruleset"], "…": "the package manifest" },
  "files": {
    "ruleset.json": "<base64>",
    "catalogs/spells.json": "<base64>",
    "locales/ru.json": "<base64>"
  }
}
```

Das Manifest führt `ruleset.json`, jedes `catalogs/<id>.json` und jede Übersetzung in `locales/<language>.json` in `contributions.assets.paths` und in `files` auf, jeweils mit Größe und sha256 (einem Fingerabdruck der Datei). Ein Regelsatz-Editor wie Pixelforge erstellt eine solche Datei. **Agenten importieren** → **Game mode ruleset** nimmt die Datei an und zeigt dieselbe Prüfung wie für eine Regelsatzdatei, mit jedem Katalog und der Zahl seiner Einträge. Ein Sprachpaket (eine Übersetzung in einer eigenen Datei) wird zusammen mit seiner `.ruleset.json`-Datei im selben Import ausgewählt. Verwendet wird nur das Paket in Marinaras aktueller Sprache oder in der übergeordneten Sprachvariante (`pt` für `pt-BR`).

Die Datei wird als Daten gelesen und nie als Paket installiert. Nichts darin ist komprimiert, daher ist ihr Inhalt nie größer als die Datei selbst. Grenzen:

- Sie wird wie eine Regelsatzdatei als `local/<its id>` abgelegt.
- Sie ist höchstens 132 MB groß und hat höchstens 12 Katalogdateien zu je 2 MB und 40 Übersetzungen zu je 8 MB (siehe [Übersetzungen](ruleset-layers-and-translations.md#translations)).
- Eine Version umfasst ihren Regelsatz und ihre Kataloge zusammen, ein geänderter Katalog braucht also ebenfalls eine höhere `version`.
- Regelsatzpakete werden nicht als ZIP-Dateien angenommen.

Sie wird mit Begründung abgelehnt, wenn:

- sie einen anderen Schlüssel oder eine andere Datei enthält oder ein Dokument, das kein striktes Base64 oder kein UTF-8-Text ist
- ihr Manifest mehr verlangt, als ein Regelsatz braucht (Code, Berechtigungen oder andere Beiträge)
- eine Datei nicht die ist, die das Manifest aufführt
- ein `$comment` länger als 2.000 Zeichen ist oder `$schema` etwas anderes als das eigene Schema der Engine nennt
- der Regelsatz oder ein Katalog die Validierung nicht besteht

### Aus einem GitHub-Repository

Verwahrst du deine Arbeit in einem öffentlichen GitHub-Repository, lege jeden Regelsatz als eigene Datei in einen Ordner `rulesets` auf dessen oberster Ebene:

```text
your-repository/
  agents.json        (optional, only if you also share agents)
  rulesets/
    ember-roads.json
    another-system.json
```

Nutzer fügen dein Repository einmal hinzu, prüfen seinen Inhalt und synchronisieren es später, um neue Versionen zu erhalten. Die Liste eigener Repositories ist eine erweiterte Funktion. Wer den Server betreibt, schaltet sie mit `ENABLE_CUSTOM_AGENT_REPOS=true` ein und öffnet dann **Agents → Agent organizer → Custom sources** (Agenten → Agentenverwaltung → eigene Quellen). Regelsätze aus einem Repository werden unter dem Namen seines Besitzers abgelegt, etwa `alice/ember-roads`. So können zwei Autoren jeweils einen Regelsatz namens `v20` veröffentlichen, ohne einander in die Quere zu kommen.

Es gelten zwei Grenzen. Ein Repository darf höchstens 32 JSON-Dateien direkt in `rulesets` enthalten; eines mit mehr wird abgelehnt. Ein Konto namens `local` kann keine Regelsätze veröffentlichen, denn `local/` ist für Regelsätze reserviert, die aus einer Datei importiert wurden.

### Im offiziellen Katalog

Ein verbreitetes System mit geklärten Lizenzrechten kann über **Agent organizer** allen angeboten werden. Um eines vorzuschlagen, öffne einen Pull Request im Repository [Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Das dortige Paket `ruleset-5e-2014` zeigt die Verzeichnisstruktur.

<a id="through-the-official-agents-catalog"></a>

Ein im Katalog veröffentlichter Regelsatz ist eine Regelsatz-Paketdatei genau dieser Form, `<id>.ruleset.json`, niemals ein Paket-Zip. Sein Manifest deklariert Capability API 1.374 oder neuer, sodass er einer älteren Engine nie angeboten wird. Die Engine liest ihn mit demselben Leseverfahren und denselben Prüfungen wie eine importierte Paketdatei, prüft ihn gegen das vom Katalog aufgeführte Manifest und installiert ihn wie jedes Katalogpaket. Ein Katalogregelsatz, dessen Artefakt ein Zip ist, wird abgelehnt, bevor etwas heruntergeladen wird; bereits installierte Regelsätze funktionieren weiter. Ein offizieller Regelsatz behält seine reine ID, ohne `local/` oder einen Besitzernamen davor.

<a id="licensing"></a>

## Lizenzierung

Veröffentliche nur Regeltexte, die du teilen darfst. Viele Systeme bieten ein Referenzdokument unter einer offenen Lizenz an; daraus darfst du kopieren. Trage unter `license` die Lizenz-ID (eine SPDX-ID, ein kurzer Standardname wie `CC-BY-4.0`) und den Urheberhinweis ein, den die Lizenz verlangt. Kopiere keine Texte aus nicht offen lizenzierten Regelbüchern. Ein Regelsatz braucht vor allem Namen und Zahlen. Formuliere den Text für den Game Master selbst.

<a id="troubleshooting"></a>

## Fehlerbehebung

- **Der Import meldet einen unbekannten Namen.** Etwas in der Datei verweist auf eine nicht deklarierte ID, etwa eine Fertigkeit auf ein entferntes Attribut. Die Meldung nennt den Pfad zur betroffenen Zeile.
- **Der Import meldet eine bereits installierte Version mit anderem Inhalt.** Erhöhe `version` und importiere erneut.
- **Mein Regelsatz fehlt im Einrichtungsassistenten.** Prüfe, ob **Allow custom agent imports** eingeschaltet ist. Solange der Schalter aus ist, werden importierte Regelsätze für neue Spiele ausgeblendet, und Spiele, die bereits einen verwenden, funktionieren weiter.
- **Ein Spiel meldet seinen Regelsatz als fehlend.** Die genaue Version, die es verwendet, ist nicht installiert. Importiere diese Dateiversion erneut.
- **Meine Regeln brauchen etwas, das die Engine nicht kann.** Wenn kein Schlüssel oder Wert auf den Referenzseiten eine Regel abdeckt, die dein System braucht, [öffne ein Issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) im Engine-Repository. Beschreibe, was die Regel bewirkt, und gib ein durchgerechnetes Beispiel aus dem Spiel an.
