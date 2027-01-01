# Roleplay-Befehle

In dieser Anleitung erfährst du, wie Charaktere in einem Roleplay-Chat selbstständig Aktionen ausführen können. Dazu schreiben sie kurze Befehle in eckigen Klammern in ihre Antwort, etwa `[illustrate: ...]`. Marinara liest den Befehl, führt die Aktion aus und blendet den Klammertext aus der Nachricht aus. So können Charaktere von sich aus ein Bild zeigen, einen Ton abspielen, ein Geheimnis bewahren, verbergen, wer jemand ist, oder einen Kampf beginnen. Alle Befehle sind optional und anfangs ausgeschaltet.

<a id="turn-on-a-command"></a>

## Einen Befehl einschalten

1. Öffne **Chat-Einstellungen → Agenten** und klappe **Befehle** auf.
2. Schalte oben **Befehle** ein. Alle einzelnen Befehle darin sind anfangs ausgeschaltet.
3. Schalte die gewünschten Befehle ein. Bei einem ausgegrauten Befehl steht, was ihm noch fehlt.

- **Illustrationen**, **Videoclips**: Füge diesem Chat den Agenten Illustrator hinzu.
- **Kampf**: Füge diesem Chat den Agenten Combat hinzu.
- **Soundtrack**: Füge den Agenten Music DJ hinzu und schalte Agenten ein.
- **Flüstern**: Nutze einen Einzelchat oder einen Gruppenchat mit der Generierung **Einzeln**.
- **Sound-Cues**: Für Töne aus den Spielressourcen brauchst du nichts weiter. Um neue Töne zu generieren, wähle ein Konto für Musik und Soundeffekte mit eingeschalteten Soundeffekten.
- **Gallery pictures** (Galeriebilder): Bilder mit einer Beschreibung in der Galerie des jeweiligen Charakters. Bis zu 20 der neuesten werden angeboten, ohne Emojis und Sticker. Siehe [Bilder beschreiben](../characters/galleries.md#describe-pictures).
- **Dokumente**, **HTML-Artefakte**, **Masks** (Masken), **Persönliche Notizen**, **Merkzettel**, **Würfe**, **Direktnachrichten**, **Unterbrechungen**: Du brauchst nichts weiter.

Bei **Würfe**, **Kampf**, **Dokumente**, **Flüstern** und **Masks** wählst du außerdem, wer sie nutzen darf: **Alle** Charaktere oder nur der **Erzähler**. Der Erzähler ist der Charakter, den du unter **Erzähler-Charakter** auswählst. Der Erzähler kann reine Erzählerbefehle nutzen und die Notizen, Merkzettel, das Geflüster und die Masken aller lesen.

Wenn es nicht klappt: Einem ausgegrauten Befehl fehlt der passende Agent oder Chat-Typ. Lies die Zeile unter seinem Schalter.

<a id="illustrations"></a>

## Illustrationen

Bevor du anfängst: Füge dem Chat den Agenten Illustrator hinzu und schalte **Illustrationen** ein.

Ein Charakter kann mit `[illustrate: subject="..." characters="..."]` ein Bild anfordern. Das Bild verwendet die Illustrator-Einstellungen des Chats und erscheint unter der Nachricht.

Schalte **Im Text anzeigen** ein, damit jedes Bild innerhalb der Nachricht dort erscheint, wo der Charakter den Befehl geschrieben hat. Wähle ein Bild aus, um seinen Prompt zu sehen. Zum Entfernen klickst du mit der rechten Maustaste auf das Bild oder hältst es auf dem Smartphone gedrückt und wählst **Remove from message** (aus der Nachricht entfernen). Die Einstellung gilt nur für neue Bilder. Bilder, die der Agent Illustrator selbstständig erstellt, und das Visual-Novel-Layout bleiben unverändert.

Du kannst auch selbst mit `/illustrate` eine Illustration erstellen. In Roleplay brauchst du dafür den Agenten Illustrator.

## Sound-Cues

Schalte **Sound-Cues** ein, damit ein Charakter mit `[sound: description="..."]` einen kurzen Ton abspielen kann. Marinara sucht zuerst in den [Spielressourcen](../game/game-assets.md) nach einem passenden Soundeffekt: unter den mitgelieferten Tönen, deinen Uploads und früher generierten Tönen. Die Suche funktioniert wie in Game mode anhand der Wörter in Ordner- und Dateinamen sowie nach Bedeutung, wenn [Ressourcen nach Bedeutung finden](../game/game-assets.md#match-assets-by-meaning) eingeschaltet ist.

**Soundquelle** legt fest, was passiert, wenn kein Ton passt:

| Option | Wenn kein Soundeffekt passt |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| **Bibliothek, dann generieren** (Standard) | Marinara generiert mit dem **Konto für Soundeffekte** einen neuen Ton und speichert ihn in den Spielressourcen, wo spätere Sound-Cues ihn finden können. |
| **Nur Bibliothek** | Es wird kein Ton abgespielt. Marinara generiert nichts, du brauchst also kein Konto. |

Wenn es nicht klappt: Lade bei **Nur Bibliothek** einen Ton hoch, dessen Dateiname den Inhalt beschreibt, oder schalte **Ressourcen nach Bedeutung finden** ein.

<a id="artifacts-on-demand"></a>

## Artefakte auf Wunsch

Schalte **HTML-Artefakte** ein, damit der Erzähler ein einzelnes Objekt aus der Spielwelt erstellen kann, etwa eine Zauberbuchseite, ein Schild, eine Skizze auf einem Brief oder eine Terminalanzeige. Der Befehl lautet `[html: prompt="..."]`. Dafür ist kein Agent nötig. Du kannst auch selbst mit `/html <what you want>` eines anfordern.

Das Artefakt erscheint nach Abschluss der Antwort dort, wo der Erzähler den Befehl platziert hat. Im Visual-Novel-Layout siehst du nur einen Marker. Eine Antwort kann höchstens 3 Artefakte erstellen, jedes davon mit einer eigenen Modellanfrage. Die Anfrage nutzt die Verbindung des Agenten **Immersive HTML**, falls vorhanden, sonst deine Standardverbindung für Agenten und danach die Verbindung des Chats. Die Einstellung **Parallele Anfragen** dieser Verbindung (im Konto-Editor) bestimmt, wie viele gleichzeitig laufen. Für eine einfache gestaltete Seite sind die eingebauten Arten unter **Dokumente** kostenlos und sofort verfügbar.

Der Erzähler sieht das HTML des Artefakts nicht. In späteren Runden sieht der Erzähler eine kurze Textfassung: den lesbaren Text des Artefakts und eine Zeile zu seinem Aussehen. Öffne den Marker „hat den Befehl html verwendet“ unter der Nachricht, um diesen Text zu lesen oder zu bearbeiten oder das Artefakt zu löschen. Das entfernt es auch aus dem Gedächtnis des Erzählers. Schlägt das Erstellen des Artefakts fehl, nennt der Marker den Grund.

<a id="let-characters-start-a-fight"></a>

## Charaktere einen Kampf beginnen lassen

Bevor du anfängst: Installiere **Combat** über **Agenten → Agent organizer**, füge diesem Chat den Agenten **Combat** hinzu und schalte den Befehl **Kampf** ein.

Ein Charakter kann dann mit `[combat]` einen Kampf beginnen, wenn die Szene in einen Kampf übergeht. Der Agent Combat beginnt dann, eine Begegnung anhand der aktuellen Szene zu verfolgen. Bei eingeschaltetem Befehl läuft der Agent Combat nicht nach jeder Antwort. Er läuft nur nach einem `[combat]`-Befehl oder während einer bereits laufenden Begegnung.

Wähle unter **Wer einen Kampf beginnen kann**: **Alle** Charaktere oder nur der **Erzähler**. Mit **Begegnung** kannst du weiterhin selbst einen Kampf beginnen. Siehe [Kampfbegegnungen (Roleplay)](combat-encounters.md).

<a id="whispers-and-secrets"></a>

## Geflüster und Geheimnisse

Schalte **Flüstern** für private Bemerkungen, Geheimnisse und Visionen innerhalb einer Antwort ein. Der Befehl lautet `[whisper: character="name" text="the secret"]`. Nenne genau einen Charakter im Chat oder deine Persona. Nur dieser Charakter, der Erzähler und der Absender bekommen den Text in ihren Prompts. Der Absender ist der flüsternde Charakter oder deine Persona, wenn du die Funktion zum Schreiben als Persona nutzt. Marinara ignoriert Geflüster mit einem unbekannten oder mehrdeutigen Namen, damit das Geheimnis nicht nach außen dringt.

- **Ein Geheimnis aufdecken** zeigt Geflüster auf deinem Bildschirm. Das ändert nur, was du siehst, nicht das Wissen der Charaktere. Geflüster an deine Persona ist sofort sichtbar.
- Liest eine Stimme die Antwort vor, flüstert sie das, was deiner Persona zugeflüstert wurde. Geflüster an einen Charakter wird nie vorgelesen. Siehe [Geflüster an deine Persona](../media/tts-setup.md#whispers-to-your-persona).
- Mit **Geflüster bearbeiten** änderst du den Text und klickst dann auf **Speichern**. Um Geflüster zu entfernen, leere den Text und klick auf **Speichern**. **Abbrechen** lässt ihn unverändert.
- Du kannst Geflüster in deine eigene Nachricht schreiben, um einem Charakter etwas zuzuflüstern. Derselbe Klammerbefehl funktioniert auch beim Bearbeiten einer Charakter- oder Erzählernachricht. Der Text darf mehrere Zeilen umfassen und Anführungszeichen behalten, etwa `text=""I love you.""`.
- Eine Nachricht, die nur Geflüster enthält, wird vor den Charakteren verborgen, die es nicht erhalten sollen.
- Wenn du eine Nachricht mit **Vor KI verbergen** vor bestimmten Charakteren verbirgst, erhält der Empfänger des Geflüsters weiterhin das Geflüster, aber nichts vom übrigen Nachrichtentext.

Auch Agenten können Geflüster lesen:

- Diese Agenten lesen es: Echo Chamber, Tracker, Lorebook Keeper und Long-Term Memory. In Gruppenchats liest es auch die Antwortreihenfolge **Intelligent**, sodass ein Geflüster den betreffenden Charakter als Nächstes antworten lassen kann.
- Jedes Geflüster ist als privat gekennzeichnet und nennt seinen Empfänger. Ein Agent kann Geflüster in seinen Texten verwenden, etwa in einem Lorebook-Eintrag oder einer Tracker-Notiz. Diesen Text können dann auch andere Charaktere sehen.
- In einem gehosteten Mehrspielerraum erhalten Agenten und die Antwortreihenfolge **Intelligent** kein Geflüster.
- Relationship Tracker und Memory Nag lesen den Chat selbst und sehen kein Geflüster.

<a id="hide-a-truth-behind-a-phrase"></a>
## Eine Wahrheit hinter einer Formulierung verbergen

Schalte **Masks** ein, damit ein Charakter oder der Erzähler etwas vor dir verbergen kann, etwa wer ein Fremder ist oder was in einer Kiste liegt, und die Wahrheit trotzdem vorab feststeht. Der Befehl lautet `[mask: show="a man in a green sweater" truth="Joe Smith"]`. Du liest nur die Formulierung als Teil des Satzes. Spätere Antworten bekommen die Formulierung und die Wahrheit, damit die Geschichte stimmig bleibt. Masken funktionieren in Einzelchats und in beiden Arten von Gruppenchats.

Wer die Wahrheit in seinem Prompt bekommt:

- In einem Einzelchat oder mit der Generierung **Zusammengeführt (Erzähler)**: der Charakter oder Erzähler, der antwortet.
- Mit der Generierung **Einzeln**: der Charakter, der die Maske geschrieben hat, der Erzähler und die Charaktere, die die Maske mit `known="name, name"` nennt. Marinara ignoriert einen Namen, der unbekannt ist oder auf zwei Charaktere passt. Alle anderen bekommen nur die Formulierung.
- Deine Persona bekommt nur die Formulierung, wenn du **Impersonate** (als Persona schreiben) nutzt.

**Masked phrases** (maskierte Formulierungen) unter dem Schalter legt fest, was du siehst:

| Option | Was du siehst |
| --- | --- |
| **Hidden** (verborgen, Standard) | Nichts kennzeichnet die Formulierung, und kein Hinweis verrät, dass ein Charakter eine Maske verwendet hat. |
| **Spoiler** | Die Formulierung ist gepunktet unterstrichen. Wähle sie aus, um ihre Wahrheit zu lesen oder um **Bearbeiten** zu wählen. |

So liest, änderst oder entfernst du eine Maske, auch bei **Hidden**:

1. Öffne unter der Nachricht **More actions** (weitere Aktionen) und wähle **Masks**. Solange der Befehl eingeschaltet ist, hat jede Nachricht diesen Eintrag. Er verrät also keine Maske.
2. Ändere den Text unter **Truth** (Wahrheit) und wähle dann **Speichern**. Mit der Generierung **Einzeln** kannst du unter **Who else knows the truth** (wer die Wahrheit noch kennt) auch Charaktere einschalten.
3. Um eine Maske aufzuheben, wähle **Remove** (entfernen). Die Formulierung bleibt in der Nachricht. Spätere Antworten bekommen die Wahrheit nicht mehr.

Du kannst eine Maske in deine eigene Nachricht schreiben oder beim Bearbeiten einer beliebigen Nachricht einfügen. Wenn du eine Nachricht mit einer Maske bearbeitest, lass die Formulierung im Text stehen. Löschst oder änderst du sie, verschwindet auch die Maske.

> **Hinweis:** Die Wahrheit kann dich trotzdem auf anderen Wegen erreichen. Ein Charakter kann sich in einer Antwort verplappern. Agenten, die Geflüster lesen, etwa Tracker und Lorebook Keeper, lesen auch Masken, und ihre Texte können die Wahrheit verraten. [Peek prompt](../chats/peek-prompt.md) zeigt den ganzen Prompt mit jeder Wahrheit darin.

Chat-Zusammenfassungen und [Advanced memory recall](../agents/advanced-memory.md) lesen nur die Formulierung. In einem gehosteten Mehrspielerraum bekommen auch Gäste und Agenten nur die Formulierung.

## Notizen in einer zusammengeführten Gruppe

Bei der Generierung **Zusammengeführt (Erzähler)** spricht eine Antwort für alle Charaktere, deshalb verwaltet der Erzähler alle Notizen und Merkzettel:

- Eine Notiz ohne genannten Charakter gehört dem Erzähler selbst, für Handlungsfäden, die er im Blick behalten will. Hast du einen **Erzähler-Charakter** gewählt, gehört sie diesem Charakter.
- Der Erzähler kann auch eine Notiz für einen einzelnen Charakter führen, etwa zu dessen Geheimnissen oder Plänen. Im Prompt ist die Notiz als Wissen gekennzeichnet, das nur dieser Charakter hat.
- Stellst du die Gruppe auf die Generierung **Einzeln** um, gehört jede Notiz wieder ihrem Besitzer. Jeder Charakter erhält wieder nur seine eigenen Notizen, und der Erzähler-Charakter liest weiterhin alle.

<a id="your-private-notes"></a>

## Deine privaten Notizen

Schalte **Persönliche Notizen** ein und schreibe dann `[notes: content="your private note"]` in deine eigene Nachricht. Nur der Erzähler erhält diese Notizen, andere Charaktere und gemeinsam genutzte Agenten nicht. Über die Befehlsdetails der Nachricht kannst du eine Notiz bearbeiten oder löschen. Wird ein Charakter deaktiviert oder aus der Gruppe entfernt, erhält der Erzähler dessen Notizen nicht mehr. Schaltest du den Charakter wieder ein, sind sie wieder da.

Du kannst auch eine Notiz zu einer einzelnen Nachricht führen:

1. Wähle unter der Nachricht **Lesezeichen, Anheften oder Notiz**.
2. Schreibe eine **Private Notiz**. Standardmäßig bleibt sie privat und wird nicht an das Modell gesendet.
3. Um sie mit dem Modell zu teilen, schalte **Die Notiz dem Erzähler-Charakter zeigen** ein und wähle einen Charakter. Nur dieser Charakter erhält die Notiz neben der betreffenden Nachricht. Das Teilen braucht einen Einzelchat oder die Gruppengenerierung **Einzeln**.

**Notiz entfernen** beendet auch das Teilen.

<a id="video-clips"></a>

## Videoclips

Bevor du anfängst: Füge dem Chat den Agenten Illustrator hinzu und wähle in seinen **Szenenvideos** eine Videoverbindung.

Schalte **Videoclips** ein, damit Charaktere mit `[video: subject="the moment" motion="what moves and how the camera moves" characters="names"]` einen kurzen Clip eines Schlüsselmoments anfordern können. Das Modell wird angewiesen, diesen Befehl gegenüber `[illustrate]` zu bevorzugen, wenn es im Moment um Bewegung geht. Der Clip beginnt mit dem Bild, das in Illustrators Einstellung **Erster Frame** ausgewählt ist (ein neues Illustrator-Bild, der Avatar oder ein Sprite des Charakters oder keines). Sobald er fertig ist, wird er in der Antwort abgespielt. Charaktere können einen Clip nur anfordern, wenn das **Video-Ausführungsintervall** es zulässt. Jeder Clip zählt für **Max. Videos pro Antwort** (**Einstellungen → Bilder und Videos → Video-Generierung**).

<a id="character-interruptions"></a>

## Unterbrechungen durch Charaktere

Schalte **Unterbrechungen** ein, damit ein Charakter die letzte Nachricht abschneiden kann, wenn eine Unterbrechung passt. Der Befehl lautet `[interrupt: part="a verbatim phrase of at least three words"]`. Marinara sucht diese Formulierung in der Nachricht direkt vor der Antwort, schneidet die Nachricht nach dieser Formulierung ab und fügt einen Gedankenstrich hinzu. Eine abgeschnittene Dialogzeile behält ihr schließendes Anführungszeichen. Fehlt die Formulierung oder kommt sie zweimal vor, bleibt die Nachricht unverändert.

Um das Original zurückzuholen, öffne die Befehlsinformationen der Antwort und wähle **Ursprüngliche Nachricht wiederherstellen**. Beim Neugenerieren wird zuerst das vollständige Original wiederhergestellt, damit die neue Antwort erneut entscheiden kann. Wählst du einen vorhandenen Swipe (eine alternative Antwort), gilt dessen Unterbrechung, sofern du sie nicht rückgängig gemacht hast. Spätere manuelle Änderungen von dir bleiben erhalten.

## Verwandte Anleitungen

- [Roleplay: Erste Schritte](getting-started.md)
- [Kampfbegegnungen (Roleplay)](combat-encounters.md)
- [Agent Illustrator](../media/illustrator-agent.md)
- [Slash-Befehle – Referenz](../chats/slash-commands.md)
- [Festlegen, welche Befehle ein Charakter nutzen darf](../conversation/getting-started.md#choose-which-commands-a-character-can-use) (Conversation)
