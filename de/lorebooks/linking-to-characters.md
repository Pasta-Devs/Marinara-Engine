# Lorebooks mit Charakteren und Personas verknüpfen

Wenn du ein Lorebook mit einem Charakter oder einer Persona verknüpfst, schaltet es sich in Chats, die diesen Charakter oder diese Persona verwenden, automatisch ein. Du kannst ein Lorebook auch in eine Charakterkarte einbetten und Lorebooks für einen einzelnen Chat steuern. Neu bei Lorebooks? Fang mit [Lorebooks – Überblick](overview.md) an.

## Verknüpfen oder einbetten

| Merkmal | Verknüpfen (zuweisen) | Einbetten |
| --- | --- | --- |
| Was passiert | Der Charakter oder die Persona verweist auf ein Lorebook in deiner Bibliothek. | Das Lorebook wird in die Charakterkarte geschrieben. |
| Schaltet sich ein | In Chats mit diesem Charakter oder dieser Persona. | Ebenso, und es ist Teil der Karte. |
| Wird mit der Karte exportiert | Nein | Ja |
| Verfügbar für | Charaktere und Personas | Nur Charaktere |

Meistens ist Verknüpfen die richtige Wahl. Bette nur ein, wenn du die Karte mitsamt Lorebook weitergeben willst.

<a id="the-lorebook-tab-in-the-editor"></a>

## Der Lorebook-Bereich im Editor

Der Charakter-Editor und der Persona-Editor haben beide einen Bereich **Lorebook** in der Gruppe **Their world**.

1. Öffne einen Charakter oder eine Persona zum Bearbeiten.
2. Öffne den Bereich **Lorebook**. Der Bereich **Lorebooks** hat zwei Schaltflächen: **New** (Neu) und **Assign Lorebook** (Lorebook zuweisen).

**New** legt ein Lorebook an, das bereits mit diesem Charakter oder dieser Persona verknüpft ist und dessen Kategorie auf **Character** steht. **Assign Lorebook** verknüpft ein Lorebook, das du schon hast.

## Ein vorhandenes Lorebook zuweisen

Bevor du anfängst: Die Auswahl zeigt nur Lorebooks, deren **Category** (Kategorie) **Character** ist, auch bei Personas. Fehlt ein Lorebook, öffne es, setz im Tab **Overview** (Übersicht) die **Category** auf **Character** und versuch es erneut.

1. Klick im Bereich **Lorebook** auf **Assign Lorebook**.
2. Tipp einen Teil des Namens ins Suchfeld.
3. Klick auf das Lorebook. Ein Häkchen erscheint.
4. Lass **Scope** (Geltungsbereich) auf **All chats with** mit dem Namen stehen oder ändere ihn (siehe unten).
5. Klick auf **Assign lorebook** (Zuweisen).

Das Lorebook steht jetzt in der Liste der zugewiesenen Lorebooks. Mit der Schaltfläche **Scope** in seiner Zeile änderst du den Geltungsbereich, mit dem Papierkorb-Symbol löst du die Verknüpfung. Klick auf den Namen, um das Lorebook zu öffnen.

Ein globales Lorebook kann nicht zusätzlich verknüpft werden. Siehe [Lorebooks – Überblick](overview.md).

### Scope

**Geltungsbereich** legt fest, welche Chats das verknüpfte Lorebook nutzen dürfen. Es kann sich nur in Chats einschalten, in denen dieser Charakter dabei ist oder diese Persona verwendet wird.

| Scope | Ergebnis |
| --- | --- |
| **All chats with** (der Name) | Der Standard. Das Lorebook schaltet sich in jedem dieser Chats ein. |
| **Disabled for all chats** | Die Verknüpfung bleibt, aber das Lorebook schaltet sich nie ein. Nutze das zum Pausieren. |
| **Specific chats** | Nur die Chats, die du in der Liste anhakst. Du musst mindestens einen anhaken, bevor du speichern kannst. |

Um den Geltungsbereich später zu ändern, klick in der Zeile auf **Scope**, pass ihn an und klick erneut auf **Assign lorebook**.

## Ein Lorebook in eine Charakterkarte einbetten

Bevor du anfängst: Weise das Lorebook zuerst dem Charakter zu (siehe oben).

1. Öffne den Charakter und seinen Bereich **Lorebook**.
2. Klick in der Zeile des Lorebooks auf **Embed into card** (in Karte einbetten).

In der Zeile erscheint ein **Embedded**-Badge, und die Einträge werden ab jetzt mit der Karte exportiert.

Eine Karte kann nur ein eingebettetes Lorebook enthalten. Hat sie schon eines, ist **In die Karte einbetten** deaktiviert, und der Tooltip weist darauf hin, zuerst das aktuelle eingebettete Lorebook zu entfernen.

Nachdem du das verknüpfte Lorebook bearbeitet hast, klick in seiner Zeile auf **Refresh** (aktualisieren), um die eingebettete Kopie aus den aktuellen Einträgen neu zu schreiben.

### Ein eingebettetes Lorebook verwalten

Hat eine Karte ein eingebettetes Lorebook, erscheinen unter der Liste der zugewiesenen Lorebooks diese Bedienelemente, dazu eine schreibgeschützte Liste seiner Einträge.

- **Import Embedded Lorebook** (eingebettetes Lorebook importieren) macht aus den Einträgen der Karte ein normales Lorebook in deiner Bibliothek, das mit dem Charakter verknüpft ist. Gibt es bereits eine verknüpfte Kopie, heißt die Schaltfläche **Reimport Embedded Lorebook**.
- **Edit Embedded Lorebook** (eingebettetes Lorebook bearbeiten) öffnet dieses verknüpfte Lorebook. Deine Änderungen werden in die Kopie in der Karte übernommen.
- **Remove from card** (aus Karte entfernen) löscht die eingebettete Kopie. Ein separat verknüpftes Lorebook bleibt unangetastet.

Viele Karten aus anderen Tools bringen ein eingebettetes Lorebook mit. Du kannst das verknüpfte Lorebook beim Import der Karte anlegen (siehe [Karten mit eingebautem Lorebook](../characters/import-export.md#cards-with-a-built-in-lorebook)) oder später über **Eingebettetes Lorebook importieren**.

## Der Bereich Lorebooks in den Chat Settings

Jeder Chat hat seine eigene Lorebook-Steuerung.

1. Öffne einen Chat.
2. Öffne **Chat Settings** (Chat-Einstellungen).
3. Suche den Bereich **Lorebooks**. Ein Badge zeigt, wie viele Lorebooks aktiv sind.

Jedes aktive Lorebook trägt ein Badge, das sagt, warum es an ist.

| Badge | Bedeutung |
| --- | --- |
| **Chat** | Du hast es diesem Chat hinzugefügt. |
| **Global** | Es ist ein globales Lorebook. |
| **Character** | Es ist mit einem Charakter in diesem Chat verknüpft. |
| **Persona** | Es ist mit der Persona dieses Chats verknüpft. |

Was aktiv ist, kannst du nur für diesen Chat ändern.

- **Add Lorebook** (Lorebook hinzufügen) fügt diesem Chat ein Lorebook hinzu. Es trägt dann das Badge **Chat**.
- Das Papierkorb-Symbol (**Remove from chat**, aus dem Chat entfernen) entfernt ein Lorebook, das du hinzugefügt hast.
- Das durchgestrichene Auge (**Disable in this chat**, in diesem Chat deaktivieren) blendet ein automatisches Lorebook hier aus, ohne die Verknüpfung zu lösen. Es zeigt dann einen durchgestrichenen Namen und ein Badge **Disabled**.
- Das Auge-Symbol (**Enable in this chat**, in diesem Chat aktivieren) schaltet es wieder ein.

Um einzelne Einträge in einem Chat ein- oder auszuschalten, klick neben einem Lorebook auf das Stiftsymbol (**Lorebook-Einträge bearbeiten**). Der Schalter eines Eintrags wirkt dort nur in diesem Chat. Alle anderen Änderungen dort gelten für das Lorebook selbst.

### Lorebook Token Budget

Der Bereich enthält auch das **Lorebook-Token-Budget** des Chats, also die maximale Menge an Lorebook-Text, die dieser Chat hinzufügen kann. Siehe [Das Lorebook-Token-Budget des Chats festlegen](token-budgets.md#set-the-chats-lorebook-token-budget).

## Verwandte Anleitungen

- [Lorebooks – Überblick](overview.md)
- [Token-Budgets und Rekursion bei Lorebooks](token-budgets.md)
- [Lorebooks importieren und exportieren](import-export.md)
- [Charaktere anlegen und bearbeiten](../characters/creating-and-editing-characters.md)
- [Chat Settings im Überblick](../chats/chat-settings.md)
