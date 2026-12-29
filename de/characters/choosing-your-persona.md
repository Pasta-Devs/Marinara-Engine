# Die Persona für einen Chat auswählen

Jeder Chat hat seine eigene Persona: die Charakterkarte, die dich vertritt. Du kannst sie in Chat settings auswählen, beim Anlegen des Chats oder mit einem Schnellwechsler neben dem Nachrichtenfeld.

Bevor du anfängst: Erstelle eine Persona. Siehe [Personas](personas.md).

Die Auswahl gilt nur für diesen Chat, verschiedene Chats können also verschiedene Personas verwenden. Wähle **None** (keine), um keine Persona zu verwenden. Die KI nennt dich dann „User“ und erhält keine Persona-Angaben. Das gilt in Conversation, Roleplay und Game mode.

## Im geöffneten Chat schnell wechseln

Das ist der schnellste Weg. Am Computer ist der **Quick persona switcher** (schneller Persona-Wechsel) die kleine runde Avatar-Schaltfläche neben dem Nachrichtenfeld. Ihr Tooltip zeigt den Namen der Persona oder, wenn keine gesetzt ist, **Quick persona switcher**. Im geöffneten Menü steht in der Zeile **None** der Text **No persona selected**.

1. Klick auf die Avatar-Schaltfläche. Es öffnet sich ein Menü mit dem Titel **Personas**.
2. Klick auf eine Persona, um sofort zu wechseln, oder auf **None**, um keine Persona zu verwenden.

Personas sind nach Ordnern gruppiert. Personas ohne Ordner stehen unter **Ungrouped** (ohne Gruppe).

Auf dem Handy teilt sich der Persona-Wechsel ein Menü mit dem Wechsel der Verbindung. Tipp neben dem Nachrichtenfeld auf den Pfeil **Quick switcher** und öffne dann den Tab **Personas**. Der Tab **Models** (Modelle) liegt im selben Menü.

Wechselst du mitten im Chat die Persona, ändert das frühere Nachrichten nicht. Jede bereits gesendete Nachricht behält die Persona, unter der sie gesendet wurde.

## Über Chat settings

1. Öffne **Chat settings** (Chat-Einstellungen) über die Schaltfläche oben rechts im Chat, sofern du sie nicht verschoben hast.
2. Such den Abschnitt **Persona**. Sein Hilfetext beginnt mit „Your persona defines who you are in this chat.“
3. Klick auf **Choose persona** (Persona wählen). Sobald eine Persona gesetzt ist, klick zum Wechseln auf die Persona selbst.
4. Such im Auswahlfenster (Platzhalter **Search personas**) und klick auf eine Persona.

Zum Entfernen der Persona klick auf das X daneben oder wähle im Auswahlfenster **None**.

Wenn es nicht funktioniert hat: Du kannst nur Personas wählen, die du schon erstellt hast. Erstelle zuerst eine oder nutze im Auswahlfenster **Create your persona** (deine Persona erstellen). Siehe [Player setup](interactive-onboarding.md).

Im Game mode wählst du deine Persona im Abschnitt **Party** (Gruppe), zusammen mit den Charakteren deiner Gruppe.

<a id="color-your-name-in-messages"></a>

### Den Namen in Nachrichten einfärben

In einem Roleplay-Chat findest du im Abschnitt **Persona** die Option **Color persona name in text** (Persona-Namen im Text einfärben). Sie färbt in Nachrichten den Namen deiner Persona, ihren Conversation-Anzeigenamen und ihre **Other names** (Weitere Namen) in der Namensfarbe der Persona ein. Bis du die Einstellung änderst, folgt sie **Color character names in text** (Charakternamen im Text einfärben) im Abschnitt **Characters** (Charaktere). Ein gleichnamiger Charakter im Chat behält seine eigene Farbe. Damit die Farbe sichtbar wird, braucht die Persona eine Namensfarbe im Abschnitt **Farben** des Persona-Editors.

<a id="send-only-your-public-face"></a>

### Nur dein Public face senden

In einem Roleplay-Chat hat der Abschnitt **Persona** außerdem die Option **Send public face** (Öffentliches Profil senden). Schalte sie ein, um die Geheimnisse deiner Persona vor den Charakteren zu verbergen: Jede Antwort bekommt dann den Namen und das **Public face** (Öffentliches Profil) deiner Persona anstelle von **Description**, **Personality**, **Backstory**, **Appearance**, **Scenario** und **Example dialogue**. Deine RPG-Attribute werden weiterhin gesendet. Die Option ist standardmäßig aus und wird für jeden Chat einzeln eingestellt.

- Eine Persona mit leerem **Public face** wird vollständig gesendet.
- Impersonate liest weiterhin deine vollständige Persona, weil das Modell dort als du schreibt.
- Agenten folgen ihrer eigenen Quelle **Persona**. Siehe [Weitere Einstellungen](../agents/custom-agents.md#other-settings).
- Makros wie `{{persona}}` oder `{{personaBackstory}}` in einem Preset senden weiterhin, was sie benennen. Der Schalter ändert den Marker **Persona** des Presets. Siehe [Presets](../prompts/presets.md).

Was du in **Public face** schreibst, erfährst du unter [Persönlichkeit & Geschichte](personas.md#personality--story).

## Beim Anlegen eines Chats

Der Einrichtungsassistent New chat hat ein Feld **Your persona** (deine Persona). Es nutzt dasselbe durchsuchbare Auswahlfenster samt Option **None**. Im Assistenten New game Setup heißt das Feld **Player's persona**, und der Chat behält diese Auswahl.

In einem Roleplay- oder Conversation-Chat kann das Auswahlfenster auch **Create your persona** anbieten. Damit stellt die Charakterkarte ihre Fragen und baut daraus eine Persona. Siehe [Player setup](interactive-onboarding.md).

## Als Charakter spielen

Um eine Charakterkarte als deine Identität zu verwenden, schalte unter **Settings → Advanced → Message tools** die Option **Show characters in persona pickers** (Charaktere in Persona-Auswahlen anzeigen) ein. Die Auswahlfenster zeigen dann eine Gruppe **Play as a character** (als Charakter spielen), in der deine Charaktere stehen.

## Verwandte Anleitungen

- [Personas](personas.md)
- [Player setup](interactive-onboarding.md)
- [Chat settings im Überblick](../chats/chat-settings.md)
