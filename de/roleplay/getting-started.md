# Roleplay mode: Erste Schritte

Roleplay ist der Chat-Modus für Geschichten. Er stellt eine Bühne hinter deine Nachrichten (einen Hintergrund und Charakter-Sprites) und zeigt ein Heads-up-Display (HUD) mit Details zur Geschichte. Ein Agent ist ein Helfer, der neben den Antworten mitläuft, zum Beispiel einer, der das Wetter mitführt oder ein Sprite auswählt.

Nimm Roleplay für eine Szene aus einer Geschichte. Nimm [Conversation](../conversation/getting-started.md) für schlichtes Chatten oder [Game mode](../game/getting-started.md) für ein strukturiertes Spiel mit Party, Kampf und Würfeln. Ohne Bildgenerierung funktioniert Roleplay als reiner Text-Chat: Die Sprite-Plätze bleiben leer, der Hintergrund ist einfarbig, und das HUD führt die Geschichte trotzdem mit.

## Eine Rollenspielrunde starten

Bevor du anfängst: Leg im Panel **Verbindungen** ein Konto an. Siehe [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

1. Klick in der oberen Leiste auf **Chats** und dann auf den Tab **RP**.
2. Klick auf **Hinzufügen** (die Schaltfläche **+**) oben in der Chatliste. Der Tooltip lautet **Neues Roleplay**.

Der Chat öffnet sich mit **Chat settings** (Chat-Einstellungen) und einem Einrichtungsassistenten mit fünf Schritten. Nur das Konto ist Pflicht. Alles lässt sich später ändern.

1. **Name & connection** (Name und Verbindung). Benenne die Rollenspielrunde (optional) und wähle die Verbindung, die antwortet.
2. **Pick a preset** (Preset wählen). Ein Preset legt den Aufbau des Prompts und die Werte für die Generierung fest. Für die meisten Chats passt das Standard-Preset.
3. **Persona & characters** (Persona und Charaktere). Wähle deine Persona und die Charaktere in der Szene. In diesem Schritt kann dir eine Schaltfläche namens **Create your persona** (deine Persona erstellen) anhand einiger Fragen eine Persona bauen. Siehe [Player setup](../characters/interactive-onboarding.md).
4. **Attach lorebooks** (Lorebooks anhängen). Ein Lorebook ist eine Sammlung von Weltwissen, die die KI liest, sobald die passenden Schlüsselwörter auftauchen. Optional.
5. **Enable agents** (Agenten aktivieren). Wähle, welche Agenten in diesem Chat laufen. Ändern kannst du das später unter **Chat settings → Agents**.
   Agenten sind bei einer neuen Installation nicht enthalten. Installiere die gewünschten Agenten, etwa **Background**, **Expression Engine**, **World State** oder **Combat**, zuerst unter **Agenten → Agent organizer**. Siehe [Agenten: KI-Helfer für deine Chats](../agents/agents-overview.md).

Danach siehst du den Chat mit einem Nachrichtenfeld. Tipp deine erste Nachricht ein und schick sie ab.

## Die Bühne: Hintergrund, Sprites und HUD

- **Hintergrund**: ein Bild über die ganze Szene hinter deinen Nachrichten, das bei einem Wechsel weich überblendet. Der Agent **Background** kann in jedem Zug eines auswählen, oder du legst pro Chat einen festen Hintergrund fest. Siehe [Roleplay-Hintergründe](backgrounds.md).
- **Sprites**: Charakterbilder auf der Bühne. Jeder Charakter mit aktivierten Sprites kann erscheinen. Auf die Karte eines Charakters müssen Sprites hochgeladen sein. Ohne sie bleibt sein Platz leer. Siehe [Charakter-Sprites](../characters/sprites.md).
- **HUD**: deine Tracker (Datum, Uhrzeit, Wetter, Ort, wer anwesend ist, Inventar, Quests, Werte). Schalte sie unter **Chat settings → Agents** ein. Siehe [Roleplay-HUD und Tracker](hud-and-trackers.md).

### Steuerung der Sprite-Darstellung

Öffne **Chat settings** (die Schieberegler-Schaltfläche im Chat), geh zu **Agents** und such die Karte **Expression Engine**. Das ist der Agent, der die Gesichtsausdrücke der Sprites auswählt. Diese Steuerelemente erscheinen, sobald mindestens ein Charakter Sprites aktiviert hat.

| Steuerelement | Was es bewirkt |
| --- | --- |
| **Sprite source** (Sprite-Quelle) | Wähle **Expressions**, **Full-body** oder beides. Eins muss aktiv bleiben. |
| **Expression size**, **Full-body size** | Legt fest, wie groß jede Art von Sprite ist. |
| **Expression opacity**, **Full-body opacity** | Legt fest, wie durchsichtig jede Art ist. |
| **Default side** (Standardseite) | **Left** oder **Right**: die Seite, auf der neue Sprites starten. |
| **Expression avatars** | Ist es an, zeigen die Avatare an den Nachrichten das aktuelle Gesichtsausdruck-Sprite des Charakters. |

Größe, Durchsichtigkeit, Seite und Position der Sprites werden nur in diesem Browser gespeichert. Sie werden nicht mit anderen Geräten synchronisiert.

So verschiebst du Sprites von Hand:

1. Klick in der Karte **Expression Engine** auf **Arrange** (Anordnen). Die Schaltfläche wird zu **Done** (Fertig).
2. Zieh die Sprites an die gewünschte Stelle. Jedes wird gespeichert, sobald du es loslässt.
3. Klick zum Abschluss auf **Done** oder auf den kleinen Haken über einem Sprite. **Reset** (Zurücksetzen) verwirft alle eigenen Platzierungen.

Um einen Gesichtsausdruck per Eingabe zu setzen, schick `/emote happy` für die Szene oder `/emote "Aria" angry` für einen einzelnen Charakter. Schick `/emote` allein, um die Gesichtsausdrücke jedes Charakters aufzulisten.

Wenn es nicht funktioniert hat: Sprites brauchen eine hochgeladene Sprite-Bibliothek am Charakter. Ohne sie läuft der Agent für Gesichtsausdrücke zwar, hat aber nichts zum Anzeigen.

## Die Chat-Tools

Die Tools des Chats (Suche, Verzweigungen, Zusammenfassung, aktiver Kontext, Agent activity, Author's notes, Gallery) sind Abschnitte von **Chat settings**. Öffne die Einstellungen über die Schieberegler-Schaltfläche im Chat. Was jedes Tool tut, steht unter [Chat settings](../chats/chat-settings.md); siehe auch [Einen Abschnitt in einem eigenen Fenster öffnen](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

<a id="authors-notes"></a>

### Author's notes

**Author's notes** (Autorennotizen) ist eine Notiz, die die KI bei jeder Antwort mitliest. Nutze sie für einen dauerhaften Hinweis, etwa eine Regel zum Tonfall oder eine verborgene Tatsache.

1. Öffne **Chat settings** und klapp unter **Agents** den Abschnitt **Author's notes** auf.
2. Schreib deine Notiz, zum Beispiel: „Halte den Ton düster und spannungsgeladen.“
3. Lass **Injection depth** (Einfügetiefe) unverändert, wenn du unsicher bist. Der Wert legt fest, wo die Notiz im Chat sitzt: 0 steht hinter der neuesten Nachricht, 4 liegt vier Nachrichten vor dem Ende.

Für eine längere Notiz ziehst du am Computer an der unteren Ecke des Felds. Author's notes funktioniert in Game mode und Conversation mode genauso.

<a id="agent-activity"></a>

## Agent activity

**Agent activity** (Agentenaktivität) zeigt, was die Agenten des Chats getan haben. Der Abschnitt erscheint, sobald der Chat Agenten oder Advanced memory nutzt. Du findest ihn als eigenen Abschnitt direkt unter **Agents** in **Chat settings**, unten im Tracker panel und am Computer unten im Trackers-Fenster.

- Tab **Activity** (Aktivität): die Ausgaben, die Agenten gespeichert haben, die sogenannten Gedankenblasen. Blende eine aus oder nutze **Clear all** (alle löschen). Auch die Ausgaben eigener Agenten erscheinen hier.
- Während Agenten arbeiten, wird das Symbol des Abschnitts zu einem drehenden Ladesymbol. Scheitert ein Agent, erscheint ein Punkt auf dem Symbol, bis du den Abschnitt öffnest.
- Gescheiterte Agenten stehen in einer Liste mit einer Schaltfläche zum erneuten Versuch. Du kannst auch laufende Agenten stoppen, die Tracker neu ausführen und **Clear trackers** (Tracker leeren) nutzen.
- Tab **Injections**: erscheint nur, wenn unter **Settings → Advanced** (Einstellungen → Erweitert) der **Debug mode** (Debug-Modus) an ist. Er listet den Text, den Agenten dem Prompt der letzten Antwort hinzugefügt haben, etwa **Knowledge Retrieval**, **Knowledge Router** oder ein eigener Agent. Du kannst einen Schnipsel ansehen und bearbeiten. Erneut ausführen kannst du ihn nur, wenn er nicht von einem dieser beiden Knowledge-Agenten stammt. Eine Bearbeitung ändert nur, was beim erneuten Generieren derselben Antwort verwendet wird, damit das Neugenerieren wiederholbar bleibt. Die Antwort auf dem Bildschirm ändert sie nicht.

Alle Agenten stellt [Agenten: KI-Helfer für deine Chats](../agents/agents-overview.md) vor. Zum Agenten, der die Geschichte lenkt, siehe [Narrative Director und Secret plot](narrative-director.md).

## Kampf und Szenen

- Roleplay bringt eine schlanke Kampfebene mit. Installiere den Agenten Combat und füg ihn hinzu und klick dann über dem Nachrichtenfeld auf **Encounter** (Begegnung). Siehe [Kampfbegegnungen (Roleplay)](combat-encounters.md).
- Eine Szene ist eine Nebenverzweigung für eine Rückblende oder einen Nebenschauplatz. Siehe [Szenen: Ein Roleplay verzweigen](scenes.md).
- Wie du die Handlung lenkst, steht unter [Narrative Director und Secret plot](narrative-director.md).
- Wie du nach Tischregeln spielst, mit Würfelproben und Charakterbögen, steht unter [Roleplay: Mit einem Regelsatz spielen](rulesets.md).

## Modelle auswählen

Deine Chat-Verbindung schreibt die Prosa der Charaktere. Ein stärkeres Modell hält den Tonfall eines Charakters über lange Szenen hinweg stabil. Deine Agent-Verbindungen erledigen kleine, strukturierte Aufgaben, etwa den Zustand auslesen oder einen Gesichtsausdruck wählen, und kleine Modelle machen dabei leicht Fehler. Viele lassen den Chat auf einem starken Modell laufen und die Agenten auf einem schnellen, günstigen. Liegen HUD-Werte oder Sprites immer wieder daneben, stell die Agenten auf ein stärkeres Modell um. Zu den Sampler-Einstellungen siehe [Generierungsparameter](../prompts/generation-parameters.md).

## Befehle

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

Befehle sind optionale Aktionen, die ein Charakter selbst ausführen kann. Er schreibt sie als kurzen Text in eckigen Klammern in seine Antwort, etwa `[illustrate: ...]`. Charaktere können [Illustrationen](commands.md#illustrations) und [Videoclips](commands.md#video-clips) zeigen, [kurze Geräusche](commands.md#sound-cues) abspielen, [Objekte aus der Spielwelt als Artefakte](commands.md#artifacts-on-demand) erstellen, [Geheimnisse flüstern](commands.md#whispers-and-secrets), [private Notizen](commands.md#your-private-notes) führen, würfeln, einen Kampf beginnen und [dich unterbrechen](commands.md#character-interruptions). [Schalte sie](commands.md#turn-on-a-command) unter **Chat-Einstellungen → Agenten → Befehle** ein. Unter [Roleplay-Befehle](commands.md) findest du jeden Befehl und seine Voraussetzungen.

## Echo Chamber

**Echo Chamber** ist ein optionaler Agent, der ein simuliertes Live-Publikum hinzufügt, das auf deine Szene reagiert. Er funktioniert wie ein Livestream-Chat und postet in festen Zeitabständen eine neue Reaktion. Schalte ihn unter **Chat-Einstellungen → Agenten** auf der Karte **Echo Chamber** ein.

- Am Computer verschiebst du das Fenster an seiner Titelleiste und änderst seine Größe an einem Rand. Hefte es an, damit es offen bleibt. **X** verkleinert es zu einer verschiebbaren Schaltfläche.
- Am Telefon startet Echo Chamber als kompaktes Fenster über den Nachrichten. Zieh seine Titelleiste, um es zu verschieben, oder eine Kante oder Ecke, um seine Größe zu ändern. **Fenster anheften** hält das Fenster offen, wenn du woanders tippst. **Fenster sperren** verhindert, dass du es versehentlich verschiebst.
- Echo Chamber folgt deinem **Chat widget style** (Chat-Widget-Stil) unter **Settings → Appearance → App style** (Einstellungen → Darstellung → App-Stil). Jeder Chat merkt sich sein Layout.

## CYOA-Auswahlmöglichkeiten

CYOA steht für Choose Your Own Adventure, also „Wähle dein eigenes Abenteuer“. Der Agent CYOA Choices ist standardmäßig aus und funktioniert nur in Roleplay. Ist er an, ergänzt er nach einer Antwort anklickbare Auswahl-Schaltflächen, und ein Klick auf eine davon schickt sie als deine nächste Nachricht ab. Klick auf **Re-roll** (neu würfeln), um neue Auswahlmöglichkeiten zu bekommen, oder auf **Guided** (geführt), um einzugeben, was die neuen Auswahlmöglichkeiten tun sollen. Willst du Auswahlmöglichkeiten kombinieren oder eine vorher bearbeiten, schalte unter **Settings → General → Input & editing** die Einstellung **Add CYOA choices to draft** (CYOA-Auswahl in den Entwurf einfügen) ein. Ein Klick auf eine Auswahl fügt ihren Text dann in dein Nachrichtenfeld ein.

## Fehlerbehebung

| Symptom | Lösung |
| --- | --- |
| Ein HUD-Wert ist falsch. | Bearbeite ihn von Hand und sperre ihn, damit der nächste Durchlauf ihn nicht ändert. Siehe [Roleplay-HUD und Tracker](hud-and-trackers.md). Sind die Werte häufig falsch, nimm ein stärkeres Modell für die Agenten. |
| Sprites ändern sich nicht. | Prüf, ob der Charakter eine Sprite-Bibliothek hat. Du kannst auch `/emote` nutzen. |
| Der Hintergrund wechselt nie. | Der Agent **Background** wählt aus deiner Bibliothek aus, also füg weitere Hintergründe hinzu. Siehe [Roleplay-Hintergründe](backgrounds.md). |
| Eine neu generierte Antwort schlägt weiter die falsche Richtung ein. | Schalte **Debug mode** ein, öffne **Agent activity → Injections** und bearbeite oder wiederhole den gespeicherten Schnipsel, bevor du neu generierst. |

Weitere Hilfe bietet [Fehlerbehebung in Marinara Engine](../TROUBLESHOOTING.md).

## Verwandte Anleitungen

- [Roleplay-Befehle](commands.md)
- [Roleplay-Hintergründe](backgrounds.md)
- [Roleplay-HUD und Tracker](hud-and-trackers.md)
- [Kampfbegegnungen (Roleplay)](combat-encounters.md)
- [Narrative Director und Secret plot](narrative-director.md)
- [Roleplay: Mit einem Regelsatz spielen](rulesets.md)
- [Szenen: Ein Roleplay verzweigen](scenes.md)
- [Charakter-Sprites](../characters/sprites.md)
- [Eine Conversation mit einem Roleplay oder Game verknüpfen](../chats/connected-chats.md)
- [Makros](../prompts/macros.md)
