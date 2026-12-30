# Funktionsschalter

Manches Serververhalten ist optional. Du schaltest es unter **Einstellungen → Erweitert → Funktionen** ein. Jeder Schalter ist anfangs aus.

Änderungen gelten sofort. Weder Serverneustart noch Neuladen der Seite ist nötig.

<a id="overview"></a>

## Schalter im Überblick

| Schalter | Einstellungsschlüssel | Standard | Umgebungsvariable |
| --- | --- | --- | --- |
| **Auswahl in Lorebook-Gruppen beibehalten** | `stableLorebookGroupPicks` | Aus | `LOREBOOK_STABLE_GROUP_WINNERS` |
| **Bei Anbieter-Verbindungsfehlern erneut versuchen** | `providerRetry` | Aus | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats** (Lorebook- und Tool-Statistik) | `usageAndActivationStats` | Aus | keine |
| **Gelöschte Conversation-Nachrichten behalten** | `messageTrash` | Aus | keine |
| **Vektoren für neue Lorebooks einschalten** | `newLorebookVectors` | Aus | `LOREBOOK_NEW_BOOK_VECTORS` |
| **Weighted shuffle** (gewichtete Zufallsauswahl) | `weightedShuffle` | Aus | keine |

Die Einstellungssuche nach `features` führt zu diesem Bereich.

## Schalter

<a id="stable-lorebook-picks"></a>

### Stabile Lorebook-Auswahl

Einstellungsschlüssel: `stableLorebookGroupPicks`. Umgebungsvariable: `LOREBOOK_STABLE_GROUP_WINNERS`.

An: Eine Lorebook-Einschlussgruppe behält im Chat denselben Gewinner, solange die passenden Kandidaten gleich bleiben. Andere Chats und Kandidatenmengen können anders auswählen.

Aus: Der Gewinner wird bei jeder Generierung neu ausgelost.

<a id="retry-failed-provider-calls"></a>

### Fehlgeschlagene Anbieteraufrufe wiederholen

Einstellungsschlüssel: `providerRetry`. Umgebungsvariable: `PROVIDER_RETRY_TRANSIENT_ERRORS`.

An: Abgelehnte oder nicht erreichbare Verbindungen sowie Gateway-Fehler 502/503 werden höchstens zweimal nach einer kurzen zufällig variierten Wartezeit wiederholt, und nur bevor Text bei dir angekommen ist. 504 und abgebrochene Verbindungen werden nie wiederholt. Hat die Verbindung einen Fallback, wiederholt Marinara den Versuch nicht und verwendet sofort den Fallback.

Aus: Es werden nur Anfragen mit Ratenbegrenzung wiederholt.

### Lorebook- und Tool-Statistik

Einstellungsschlüssel: `usageAndActivationStats`. Keine Umgebungsvariable.

An: Sobald eine Antwort erfolgreich gespeichert ist, hält Marinara fest, welche Lorebook-Einträge aktiviert wurden, sodass du Einträge im Lorebook-Editor nach ihrer Nutzung sortieren und filtern kannst. Text, der mit **Fortsetzen** hinzugefügt wird, legt keine Aktivierungseinträge an.

Außerdem zählt Marinara, wie oft jedes eigene Tool aufgerufen wird und wie oft ein Aufruf fehlschlägt. Der Tool-Editor zeigt die Zahlen und die letzten fünf Fehler. Siehe [So schlägt sich ein Tool in deinen Chats](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats).

Aus: Es wird nichts festgehalten, und der Lorebook-Editor und der Tool-Editor blenden ihre Statistik aus.

<a id="recover-deleted-chat-messages"></a>

### Gelöschte Chat-Nachrichten wiederherstellen

Einstellungsschlüssel: `messageTrash`. Keine Umgebungsvariable.

Trotz seines Namens gilt dieser Schalter für Conversation- und Roleplay-Chats.

An: Gelöschte Chat-Nachrichten landen im Tab **Trash** (Papierkorb) der Chat-Suche. Dort holst du sie innerhalb von 30 Tagen mit **Restore** (Wiederherstellen) zurück; danach werden sie endgültig entfernt. Game-Nachrichten und Löschungen durch ein Zurücksetzen bleiben weiterhin endgültig.

Aus: Gelöschte Nachrichten werden sofort entfernt.

### Vektoren für neue Lorebooks einschalten

Einstellungsschlüssel: `newLorebookVectors`. Umgebungsvariable: `LOREBOOK_NEW_BOOK_VECTORS`.

An: Ein neues Lorebook startet mit eingeschalteten **Vektoren**, damit seine Einträge sofort vektorisiert und anhand ihrer Bedeutung gefunden werden können.

Aus: Ein neues Lorebook startet mit ausgeschalteten **Vektoren**. Schlüsselwörter funktionieren weiterhin, und du kannst **Vektoren** später im Lorebook einschalten.

Dieser Schalter legt nur den Anfangswert für Lorebooks fest, die ohne eigenen Wert für **Vektoren** erstellt werden: **Lorebook erstellen** (zeigt den Schalter, damit du ihn für dieses Buch ändern kannst), Importe ohne eigene Einstellung in der Datei und Bücher, die Game mode oder der Lorebook Keeper anlegt. Bestehende Lorebooks behalten ihre eigene Einstellung. Von Professor Mari erstellte Lorebooks starten bereits mit eingeschalteten **Vektoren**.

### Gewichtete Zufallsauswahl

Einstellungsschlüssel: `weightedShuffle`. Keine Umgebungsvariable.

An: Jedes Modell im Shuffle-Pool hat ein Gewicht, und ein Modell mit höherem Gewicht wird öfter gewählt. Die Gewichtsfelder stehen neben den Modellen in der Shuffle-Liste der Modellauswahl eines Chats. Siehe [Manche Modelle öfter wählen lassen](../connections/organizing-connections.md#pick-some-models-more-often).

Aus: Es hat jedes Modell im Pool dieselbe Chance. Gespeicherte Gewichte bleiben erhalten.

## Vorrang

1. **Umgebungsvariable.** Ist sie gesetzt, überschreibt sie den gespeicherten Schalter unabhängig davon, ob sie die Funktion ein- oder ausschaltet. Settings zeigt den Schalter mit dem Variablennamen gesperrt. Ein leerer Wert gilt als nicht gesetzt.
2. **Gespeicherter Schalter.** Der unter **Einstellungen → Erweitert → Funktionen** gespeicherte Wert.
3. **Standard.** Aus.

| Variable | Steuert | Werte |
| --- | --- | --- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | Stabile Lorebook-Auswahl | `true`, `1`, `yes` oder `on` schalten ein. Jeder andere Wert schaltet aus. |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | Fehlgeschlagene Anbieteraufrufe wiederholen | `true`, `1`, `yes` oder `on` schalten ein. Jeder andere Wert schaltet aus. |
| `LOREBOOK_NEW_BOOK_VECTORS` | Vektoren für neue Lorebooks einschalten | `true`, `1`, `yes` oder `on` schalten es ein. Jeder andere Wert schaltet es aus. |

Umgebungsvariablen werden bei jeder Prüfung gelesen. Änderungen an `.env` gelten daher ohne Neustart.

## Für Entwickler

<a id="where-the-settings-are-stored"></a>

Alle Schalter werden zusammen in der App-Einstellung `features` gespeichert, einem JSON-Objekt aus booleschen Werten. Gespeichert werden nur Werte, die vom Standard abweichen. Ein fehlender Schlüssel, ein leeres Objekt oder ein unlesbarer Wert bedeuten immer den Standard: alle Schalter aus. Der Server hält eine Kopie im Arbeitsspeicher, und jeder Schreibzugriff auf die Zeile `features` aktualisiert sie sofort. Die API ist `GET` und `PUT /api/app-settings/features`. `PUT` ersetzt das gesamte Objekt und lehnt unbekannte Schlüssel sowie Werte ab, die nicht boolesch sind.

Die Registry ist `packages/shared/src/schemas/feature-settings.schema.ts`: Namen und Standardwerte der Schalter. Ergänze einen Schalter dort in `FEATURE_SWITCH_NAMES`, `FEATURE_SWITCH_DEFAULTS` und `featureSettingsSchema`, füge Beschriftung und Hilfetext unter `settings.features.<key>` im englischen Sprachkatalog hinzu (oder unter einem anderen Namen, der in `TEXT_KEYS` in `FeatureSwitchesSettings.tsx` steht) und trage ihn in `SERVER_SWITCHES` in `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx` ein, damit er in Settings erscheint. Serverseitig prüfst du ihn mit `isFeatureEnabled("<key>")` aus `packages/server/src/services/features/feature-settings.ts`. Im Client nutzt du `useFeatureEnabled("<key>")` aus `packages/client/src/hooks/use-feature-settings.ts`.

## Verwandte Anleitungen

- [Einstellungen im Überblick](settings-overview.md)
- [Server-Konfiguration – Referenz](../CONFIGURATION.md#feature-switches)
- [Nachrichtenaktionen](../chats/messages.md)
