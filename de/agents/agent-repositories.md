# Agenten-Repositorys und External extensions

Marinara installiert seine offiziellen Agenten aus einem Katalog, dem es vertraut. In dieser Anleitung erfährst du, wie du andere Quellen nutzt: Agentendateien von anderen Personen, GitHub-Repositorys mit Agenten und Game-Mode-Regelsätzen sowie Erweiterungen von Drittanbietern. Alle diese Quellen sind ausgeschaltet, bis du sie erlaubst, denn sie führen Prompts oder Code aus, die niemand geprüft hat.

<a id="how-installed-agent-packages-are-kept"></a>

## Wie installierte Agentenpakete aufbewahrt werden

Installiere optionale offizielle Agenten in der App unter **Agenten → Agent organizer**. Marinara wählt den Katalog [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents), der zu seiner Hauptversion passt.

- **Updates:** Marinara fragt nach, bevor es eine neue Version eines installierten Pakets herunterlädt. **Nicht jetzt** behält die aktuelle Version bei, und du kannst später weiterhin im Agent organizer auf **Aktualisieren** klicken. Eine frische Installation enthält keine Pakete.
- **Speicherort der Pakete:** `DATA_DIR/capability-packages`. Docker-Volumes, eigene Datenordner, Backups und normale Updates behalten sie bei. Das gilt für Desktop, Docker und Termux. Ein Browser auf einem anderen Gerät, etwa Safari auf einem iPhone, nutzt die Pakete des Marinara, das er öffnet. Wenn Marinara in der [App für iPhone und iPad](../installation/iphone-app.md) selbst läuft, führt es nur Pakete aus, die es auf diesem Gerät aus dem offiziellen Katalog heruntergeladen hat.
- **Speicherplatz:** Marinara behält die aktuelle und die vorherige Version jedes Pakets und löscht ältere Versionen sowie die temporären Kopien in `DATA_DIR/capability-runtime-snapshots`. Paketdaten werden nie gelöscht.
- **Offline:** Installierte Pakete laufen mit ihrer Version weiter, wenn GitHub nicht erreichbar ist, ein Update abgelehnt wird oder die Überprüfung fehlschlägt.

Prüfe vor der Installation unter **Content packs** (Inhaltspakete), welche Pakete der Agent braucht. Unter **Size** (Größe) siehst du, wie groß der Download insgesamt ist. Klicke später auf der Seite des Agenten auf **Download pack** (Paket herunterladen), um ein optionales Paket zu laden. Bei einem Abbruch versuch es erneut. Marinara verwendet bereits geprüfte Dateien weiter. **Remove pack** (Paket entfernen) entfernt das Paket für alle, die diese Engine nutzen. Deine Spielstände bleiben erhalten.

<a id="allow-custom-agent-imports"></a>

## Importe eigener Agenten erlauben

Externe Agentendateien, Ordner und Repositorys sind gesperrt. Um sie zuzulassen, schalte **Import eigener Agenten erlauben** unter **Einstellungen → Erweitert → Gefahrenzone** ein. Dafür brauchst du keine Umgebungsvariable. Bis dahin bleiben die Import-Schaltflächen ausgegraut.

Jeder Import zeigt zuerst die vom Agenten angeforderten Fähigkeiten, und jede Berechtigung braucht deine Zustimmung. Schaltest du den Schalter aus, werden importierte Agenten angehalten. In Marinara erstellte Agenten und offizielle Pakete sind davon nicht betroffen. Die Importschritte und was Marinara aus einem importierten Agenten entfernt, findest du unter [Agenten importieren und exportieren](custom-agents.md#import-and-export-agents).

<a id="add-a-custom-agent-repository"></a>

## Ein eigenes Agenten-Repository hinzufügen

Repositorys sind standardmäßig aus, weil ihre Prompts und Tools nicht geprüft wurden.

1. Setze auf dem Computer, auf dem Marinara läuft, `ENABLE_CUSTOM_AGENT_REPOS=true` in `.env`. Siehe [Die .env-Datei bearbeiten](../CONFIGURATION.md#edit-the-env-file).
2. Schalte **Import eigener Agenten erlauben** unter **Einstellungen → Erweitert → Gefahrenzone** ein.
3. Öffne **Agenten → Agent organizer → Eigene Quellen** und gib die Adresse eines öffentlichen GitHub-Repositorys ein. Es werden nur GitHub-URLs akzeptiert, die auf das Stammverzeichnis eines Repositorys zeigen.
4. Prüfe die Vorschau und bestätige, um die Quelle hinzuzufügen.

Die Synchronisierung erfolgt manuell. Marinara klont Repositorys nie im Hintergrund und fragt dort auch keine Änderungen ab. Auch das Übernehmen späterer Änderungen aus einer Quelle braucht deine Bestätigung.

### Was ein Repository enthalten kann

Ein Repository kann Agenten, Game-Mode-Regelsätze oder beides enthalten. Im Stammverzeichnis:

- `agents.json` ist ein Array im herunterladbaren Agentenformat:

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets` enthält einen Regelsatz pro `.json`-Datei, bis zu 32 Dateien mit je 512 KB. Gelesen werden nur Dateien direkt in diesem Ordner. Die Vorschau listet Name, Version und Umfang jedes Regelsatzes auf. Der Game-Master-Text eines Regelsatzes geht in jedem Spiel, das ihn nutzt, an das Modell. Installiere deshalb nur von Personen, denen du vertraust.

Importierte Regelsätze werden nach dem Eigentümer des Repositorys benannt, etwa `alice/my-5e`, und erhalten so nie einen offiziellen Namen. Jede Version bleibt erhalten, und ein Spiel nutzt genau die Version, mit der es begonnen hat. Kommt dieselbe Version mit anderem Inhalt an, behält Marinara die installierte und fordert dich auf, den Autor um eine höhere Versionsnummer zu bitten. Eine Datei, die Marinara nicht lesen kann, wird mit dem Grund aufgelistet und übersprungen.

### Was eine Synchronisierung ändert

Bei der Synchronisierung ersetzen die Prompt-, Einstellungs- und Tool-Werte aus dem Repository die in der Vorschau gezeigten, vom Repository verwalteten Werte. Deine Auswahl für Konten und Bilder bleibt lokal. Wird ein Agent aus dem Repository entfernt, bleibt deine Kopie als normaler lokaler Agent erhalten und verliert nur ihre Verknüpfung zum Repository. Entfernst du eine Quelle, gilt dasselbe für ihre Agenten; ihre Regelsätze bleiben installiert.

## Einen Agenten seine eigene letzte Ausgabe lesen lassen

Eigene Agenten können unter **Kontextquellen** die **Vorherige Ausgabe** einschalten, um ihre eigene letzte erfolgreiche Ausgabe zu lesen, einschließlich eines privaten JSON-Kontextfelds. Siehe [Weitere Einstellungen](custom-agents.md#other-settings).

<a id="allow-external-extensions"></a>

## External extensions erlauben

Importe von Drittanbieter-Erweiterungen brauchen zwei Freigaben: `ENABLE_EXTERNAL_EXTENSIONS=true` in `.env` (die Erlaubnis des Host-Betreibers) und **Import von Erweiterungen Dritter erlauben** unter **Einstellungen → Erweitert → Gefahrenzone** (deine Zustimmung). Dann erscheint der Abschnitt **External extensions** unter **Einstellungen → Add-ons**. Die Schritte, Dateiformate und Risiken von **Vollzugriff auf die Seite** findest du unter [Drittanbieter-Importe erlauben](../extending/personal-extensions.md#allow-third-party-imports).

## Verwandte Anleitungen

- [Agenten: KI-Helfer für deine Chats](agents-overview.md)
- [Eigene Agenten erstellen](custom-agents.md)
- [Personal extensions](../extending/personal-extensions.md)
- [Server-Konfiguration – Referenz](../CONFIGURATION.md#privileged-apis-admin_secret)
