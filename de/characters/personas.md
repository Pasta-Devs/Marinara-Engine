# Personas

Eine Persona ist die Charakterkarte, die dich in einem Chat vertritt: dein Name, deine Beschreibung und weitere optionale Angaben. Marinara schickt diese Angaben in jedem Prompt mit, damit die KI weiß, mit wem sie spricht. Du kannst viele Personas anlegen und pro Chat eine auswählen. Wie du eine verwendest, steht unter [Die Persona für einen Chat auswählen](choosing-your-persona.md).

## Eine Persona erstellen

1. Klick in der oberen Navigationsleiste auf **Personas**. Siehst du den Eintrag nicht, öffne zuerst **More** (Mehr).
2. Klick auf **Add** (Hinzufügen). Das Fenster **Create persona** (Persona erstellen) öffnet sich.
3. Trag im Feld **Name** einen Namen ein. Das ist das einzige Pflichtfeld.
4. Klick auf **Create**.

Die Persona entsteht mit leerer Beschreibung und öffnet sich im Persona-Editor.

5. Öffne den Abschnitt **Personality & story** und schreib deine **Beschreibung**: deinen Namen, dein Aussehen und wie du dich verhältst.
6. Klick in der Kopfzeile auf **Save** (Speichern).

Wähle die Persona danach in dem Chat aus, in dem du sie verwenden möchtest. Siehe [Die Persona für einen Chat auswählen](choosing-your-persona.md).

## Was eine Persona bewirkt

Marinara schickt deine Persona in jedem Prompt an die KI. Wähle in einem Chat **None** (keine), um keine Persona zu senden. Ohne Persona nennt dich die KI „User“.

Das Makro `{{user}}` ist ein Platzhalter. Marinara ersetzt es durch den Namen der Persona, bevor es den Prompt sendet. Heißt deine Persona Alex, wird aus `{{user}}` Alex. Siehe [Makros](../prompts/macros.md).

## Das Personas-Panel

Das Panel **Personas** ist deine Persona-Bibliothek. In **List view** klickst du auf eine Zeile, um diese Persona im Persona-Editor zu öffnen. In **Grid view** klickst du auf ein Bild, um die Persona größer zu sehen, und dann auf **Edit persona** (Persona bearbeiten), um den Editor zu öffnen.

| Bedienelement | Funktion |
| --- | --- |
| **Download** (Herunterladen) | Öffnet den [Card browser](bot-browser.md), in dem du auf PlotLight auch Personas findest. |
| **List view** (Listenansicht) / **Grid view** (Rasteransicht) | Am Ende der Überschrift **Personas**. **Grid view** zeigt Bilder. Klick auf eines, um die Persona größer zu sehen. Der Schieberegler **Picture size** (Bildgröße) neben diesen Schaltflächen macht die Bilder kleiner oder größer. Die Schaltfläche **Full screen** (Vollbild) in der Kopfzeile des Panels öffnet das Raster über das ganze Fenster. Auf dem Handy gibt es diese Schaltfläche nicht. |
| **Add** | Erstellt eine Persona. |
| **Import / Export** (Importieren / Exportieren) | Öffnet das Fenster **Import / Export personas**. |
| **More actions** (Weitere Aktionen, **⋯**) | **Select personas** (Personas auswählen) schaltet den Auswahlmodus ein, um mehrere auf einmal zu verschieben, zu exportieren oder zu löschen. |
| Suchfeld | Platzhaltertext **Search personas/tags** (Personas/Tags durchsuchen). Es durchsucht Name, Beschreibung, Kommentar und Tags. Zur Suche nach Tags siehe [Suche](library-organization.md#search). |
| Sortier-Dropdown | **Manual order** (manuelle Reihenfolge), **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** (meiste Tokens) oder **Fewest tokens** (wenigste Tokens) (geschätzte Größe, auch in jeder Zeile angezeigt). |
| **New folder** (Neuer Ordner) | Legt einen Ordner an. Ordner können weitere Ordner enthalten: Siehe [Ordner in Ordnern](library-organization.md#folders-inside-folders). |
| **Tags** | Öffnet die Tag-Liste zum Filtern. Siehe [Tags](library-organization.md#tags). |

In **Manual order** ziehst du eine Zeile oder drückst auf einer fokussierten Zeile <kbd>Alt</kbd>+<kbd>Up</kbd> oder <kbd>Alt</kbd>+<kbd>Down</kbd>. Auf einem Touchscreen hältst du eine Zeile gedrückt, um sie aufzunehmen. Zeigst du auf eine Zeile, erscheinen **Duplicate** (Duplizieren) und **Delete** (Löschen). Gibt es mehr Personas, als eine Seite zeigt, erscheint die Schaltfläche **Load more** (Mehr laden). Ohne Personas zeigt das Panel **No personas yet**.

### Das Personas-Panel schweben lassen (Computer)

Klick in der Kopfzeile des Panels auf **Float Personas** (Personas schweben lassen), die Bild-in-Bild-Schaltfläche, oder zieh kräftig an der Kopfzeile, um das Panel in einem eigenen Fenster neben deiner Arbeit zu öffnen. Ist das Panel breit gezogen, zeigt die Liste ihre Zeilen in zwei Spalten, in einem sehr breiten Fenster in drei. Verschieben, Andocken und Schließen funktionieren wie bei Settings: Siehe [Ein Panel neben deiner Arbeit schweben lassen](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## Der Persona-Editor

Öffnest du eine Persona, ersetzt der ganzseitige Persona-Editor den Chatbereich. Die Kopfzeile enthält:

- Einen Pfeil **Back** (Zurück).
- Die Avatar-Kachel. Klick darauf, um ein Bild hochzuladen. Ist eine Verbindung für die Bildgenerierung eingerichtet, erzeugt eine Zauberstab-Schaltfläche auch eines.
- Das Namensfeld und ein Kommentarfeld für eine kurze Bezeichnung wie `Modern AU version`.
- **Save**. Die Schaltfläche bleibt ausgegraut, bis du etwas änderst.
- Das Menü **…** (**More actions**, Weitere Aktionen) mit **Ask Professor Mari** (Professor Mari fragen), **Export persona** (Persona exportieren), **Move to Characters** (zu den Charakteren verschieben), **Add persona as character** (Persona als Charakter hinzufügen), **Duplicate persona** (Persona duplizieren) und **Delete persona** (Persona löschen).

Beim Verlassen des Editors werden deine Änderungen zuerst gespeichert. Schlägt das Speichern fehl, bleibt der Editor mit deinem Entwurf geöffnet.

Der Persona-Editor funktioniert wie der [Charakter-Editor](creating-and-editing-characters.md#the-character-editor-at-a-glance): Ein Seitenpanel listet seine Abschnitte in Gruppen auf, und alle Abschnitte stehen auf einer Seite, durch die du scrollst. Die Hinweise unten beschreiben die Unterschiede.

| Abschnitt | Besonderheiten bei Personas |
| --- | --- |
| **Basics** | Der Avatar, **Name**, **Ersteller**, **Titel / Kommentar**, **Phonetischer Name** (nur verwendet, wenn die Sprachausgabe deinen Namen vorliest), **Andere Namen** und **Tags**. Roleplay-Chats können deine weiteren Namen in der Namensfarbe anzeigen. Siehe [Deinen Namen in Nachrichten einfärben](choosing-your-persona.md#color-your-name-in-messages). |
| **Personality & story** | Siehe [Persönlichkeit und Geschichte](#personality--story) unten. |
| **Aussehen** | Dein Aussehen, mit **Bild-Tags** und der **Garderobe**, wie bei Charakteren. |
| **Colors** | Farben für Name, Dialog und Nachrichtenbox. Siehe [Charakterfarben und Roleplay-Werte](colors-and-stats.md). |
| **Bilder** | **Charakterbogen**, **Sprites** und **Galerie**, genauso wie bei Charakteren. Siehe [Charakter-Sprites](sprites.md) und [Charakter- und Persona-Galerien](galleries.md). |
| **Dialog** | **Beispieldialog**: beispielhafte Wortwechsel. Trenne sie mit `<START>`. Verwende `{{user}}` für deine Persona und `{{char}}` für den anderen Charakter. Eine Persona hat keine Begrüßungen. |
| **Conversation** | Felder, die nur in Conversation verwendet werden. Siehe [Conversation-Profile](../conversation/profiles.md). |
| **Lorebook** | Hänge Lorebooks an, die aktiv werden, wenn diese Persona im Chat ist. Siehe [Lorebooks mit Charakteren und Personas verknüpfen](../lorebooks/linking-to-characters.md). |
| **Game stats** | Statusleisten und RPG-Attribute. Siehe [Persona-Werte](colors-and-stats.md#persona-stats). |
| **Card details** | **Persona-ID** mit **Kopieren**, **Version** (Standard `1.0`) mit einem Schalter **Automatische Versionierung**, **Zusammenfassung** (ein oder zwei Sätze für die Kartenvorschau und die Suche unter **Personas**, in Chats nicht an die KI gesendet), **Notizen des Erstellers** (werden nie an die KI gesendet) und **Versionsverlauf**. |

Eine Persona hat keinen Abschnitt **Greetings & dialogue**, **Spieler-Setup**, **Stimme** oder **Prompts & scripts**.

<a id="card-tab"></a>

<a id="personality--story"></a>

### Persönlichkeit und Geschichte

Der Abschnitt **Personality & story** enthält die Felder, die dich der KI beschreiben.

| Feld | Was du schreibst | An die KI gesendet |
| --- | --- | --- |
| **Description** | Deine allgemeine Identität und Rolle. | In jedem Prompt |
| **Personality** | Temperament, Verhalten, Sprechgewohnheiten. | Ja |
| **Backstory** | Vorgeschichte, Herkunft, Beziehungen. | Ja |
| **Scenario** | Deine Standardsituation in Roleplays. | Ja |
| **Public face** (Öffentliches Profil) | Die Karte ohne private Angaben. | Nur über `{{personaPublicFace}}`, wenn die Quelle **Persona** eines Agenten auf **Public face** steht, oder über **Send public face** (Öffentliches Profil senden) in einem Roleplay-Chat |

**Public face** und der Tab **Bild-Tags** unter **Aussehen** mit seinen **Negativen Tags** funktionieren wie bei Charakteren. Siehe [Persönlichkeit und Geschichte](creating-and-editing-characters.md#personality--story) und [Aussehen](creating-and-editing-characters.md#appearance). Ein Roleplay-Chat kann außerdem dein **Public face** anstelle der restlichen Karte senden. Siehe [Nur dein Public face senden](choosing-your-persona.md#send-only-your-public-face). Die Textfelder unterstützen Makros.

Diese Funktionen arbeiten wie bei Charakteren, nur mit der Persona als Gegenstand:

- Die Zauberstab-Schaltfläche über jedem Feld schreibt es für dich. Siehe [Ein Kartenfeld mit dem Zauberstab schreiben](creating-and-editing-characters.md#write-a-card-field-with-the-wand).
- Die **Garderobe** unter **Aussehen** enthält Outfits und Verwandlungen, die ein Chat unter **Chat-Einstellungen → Garderobe** auswählen kann. Siehe [Garderobe: Outfits und Verwandlungen](wardrobe.md).
- **Add alternative field** (alternatives Feld hinzufügen) unter jedem Feld gibt ausgewählten Chats eine andere Fassung. Die Liste **Active in** zeigt nur Chats, die diese Persona verwenden, und Zuordnungen pausieren, wenn ein Chat eine andere Persona wählt. Du kannst jede Alternative benennen und unter **Chat settings → Card field alternatives** (Chat-Einstellungen → Alternativen für Kartenfelder) zwischen ihnen wechseln. Siehe [Ein alternatives Feld in ausgewählten Chats verwenden](creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats).
- **Versionsverlauf** liegt im Abschnitt **Card details**. Vor deiner ersten Bearbeitung steht dort `Previous persona states will appear here after the next edit.` **Reset** (Zurücksetzen) löscht jede Momentaufnahme und setzt die Version auf 1.0. Siehe [Versionsverlauf](creating-and-editing-characters.md#version-history).

<a id="stats-tab"></a>

### Spielwerte

Der Abschnitt **Game stats** hat zwei getrennte Blöcke: **Persona-Werte aktivieren** (Statusleisten für Bedürfnisse wie Hunger und Stimmung, die der Agent **Persona Stats** im Verlauf der Geschichte anpasst) und **Roleplay-Werte aktivieren** (Ressourcen wie HP und Attribute wie Stärke). Außerdem enthält er **Eigene Tracker-Felder** (siehe [Eigene Tracker-Felder](colors-and-stats.md#tracker-custom-fields)), das **Game mode icon** und, wenn ein Game-Mode-Regelsatz installiert ist, **Regelsatz-Bögen**. Die Werte, die du festlegst, sind die Startwerte für neue Chats. Siehe [Persona-Werte](colors-and-stats.md#persona-stats) und [Wie Agenten deine Werte aktualisieren](colors-and-stats.md#how-agents-update-your-stats).

## Personas importieren und exportieren

Personas nutzen dasselbe Importfenster und dieselben Exportformate wie Charaktere. Zum Importieren klick im Panel **Personas** auf **Import / Export** und dann auf **Import** (Importieren). Das Fenster **Import persona** (Persona importieren) nimmt dieselben Dateien wie **Import character** (Charakter importieren) an, auch mehrere auf einmal. Zum Exportieren klick im Editor auf **…** und dann **Export persona**. Um mehrere zu exportieren, klick auf **Import / Export** und dann auf **Export** (Exportieren), hake die Personas an und klick auf **Export (N)**. Das Fenster **Export persona** bietet **Marinara native**, **Compatible JSON** und **Compatible PNG card**. Siehe [Personas importieren und exportieren](import-export.md#import-and-export-personas).

## Eine Persona duplizieren oder löschen

Zum Duplizieren klick in einer Zeile auf **Duplicate** oder im Editor auf **Duplicate persona** im Menü **…**. Die Kopie heißt „{original name} (copy)“ und behält alle Kartenfelder, Farben, Werte und Convo-Felder. Kein Chat wechselt dadurch seine Persona.

Zum Löschen klick in einer Zeile auf **Delete** oder im Editor auf **Delete persona** im Menü **…** und bestätige. Das lässt sich nicht rückgängig machen. Um mehrere zu löschen, klick auf **More actions** (**⋯**) und dann auf **Select personas**, hak die Personas ab und nutze **Delete** in der Auswahlleiste. Schlägt eine Löschung fehl, bleiben diese Personas ausgewählt, damit du es erneut versuchen kannst.

<a id="move-a-card-between-characters-and-personas"></a>

## Eine Karte zwischen Characters und Personas verschieben

**Zu Charakteren verschieben** im Menü **…** des Persona-Editors und **Zu Personas verschieben** im Character editor verschieben dieselbe Karte in die andere Bibliothek. Nichts wird kopiert. Die Karte behält ihre Chats, Galerie, Versionen, Lorebooks und Stimme, und der Editor bleibt mit ihr geöffnet.

- Ungespeicherte Änderungen werden zuerst gespeichert. Schlägt das Speichern fehl, bleibt die Karte an ihrer Stelle.
- Jede Bibliothek hat eigene Ordner, deshalb wird die Karte aus ihren bisherigen Ordnern entfernt.
- Eine Meldung bietet für ein paar Sekunden **Rückgängig** an. Damit verschiebst du die Karte zurück in die Ordner, in denen sie vorher war.
- Professor Mari bleibt ein Charakter.
- Wenn du in einem Chat die Karte spielst, spielst du sie auch nach dem Verschieben weiter. Ihre Lorebooks, ihr Outfit und der Nachrichtenverlauf in diesem Chat bleiben erhalten.
- Ein bestehendes Spiel behält nach dem Verschieben seinen Spieler. Für ein neues Spiel kannst du nur einen Spieler aus deinen Personas wählen.

Um die Karte stattdessen zu behalten und in der anderen Bibliothek eine unabhängige Kopie anzulegen, nutze **Add persona as character** oder **Import character as persona** (Charakter als Persona importieren).

## Eine Persona als Charakter hinzufügen

**Add persona as character** im Menü **…** in der Kopfzeile des Editors legt eine neue Karte bei deinen Charakteren an. Sie übernimmt die Felder der Karte und den Avatar, aber nicht die Galerie oder den Charakterbogen. Drei Dinge stellst du auf der neuen Karte noch einmal ein: den Zuschnitt des Avatars, ein **Game mode icon** aus der Galerie und die Chats, die ein alternatives Feld verwenden. Die Persona bleibt, wie sie war. Wie du die neue Karte bearbeitest, steht unter [Charaktere anlegen und bearbeiten](creating-and-editing-characters.md).

## Verwandte Anleitungen

- [Die Persona für einen Chat auswählen](choosing-your-persona.md)
- [Charakterfarben und Roleplay-Werte](colors-and-stats.md)
- [Garderobe: Outfits und Verwandlungen](wardrobe.md)
- [Charaktere anlegen und bearbeiten](creating-and-editing-characters.md)
- [Conversation-Mode-Profile](../conversation/profiles.md)
- [Makros](../prompts/macros.md)
