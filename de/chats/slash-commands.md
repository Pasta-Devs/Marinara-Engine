# Referenz der Slash-Befehle

Ein Slash-Befehl ist eine Abkürzung, die du mit `/` beginnend ins Nachrichtenfeld tippst, um schnell etwas zu erledigen. Manche ändern sofort die Anzeige. Andere lassen das Modell etwas schreiben.

## So funktionieren Slash-Befehle

1. Tipp den Befehl unten im Chat ins Nachrichtenfeld.
2. Klick auf **Send** (Senden) oder drück <kbd>Enter</kbd>, wenn **Send on Enter** (mit Enter senden) für deinen Chat-Modus an ist. Siehe [Nachrichten senden und streamen](sending-and-streaming.md#send-on-enter).

Wenn ein Befehl nicht ausgeführt werden kann, zum Beispiel weil ein Name falsch geschrieben ist, sagt Marinara dir den Grund und setzt deinen Text samt angehängten Dateien wieder ins Feld. Korrigiere ihn und schick ihn noch einmal ab.

Sobald du `/` tippst, erscheint über dem Feld ein Menü mit passenden Befehlen. Jede Zeile zeigt das Befehlsformat und eine kurze Beschreibung. Klick auf eine Zeile, um sie ins Feld einzusetzen, ergänze bei Bedarf weiteren Text und schick ihn ab. Wenn du nach einem Befehlsnamen ein Leerzeichen tippst, bleibt die Zeile sichtbar, damit du das Format weiter lesen kannst. Das erste <kbd>Enter</kbd> schließt dann nur das Menü. Auch der Platzhaltertext des Feldes weist auf die Befehle hin: **Write your response, / for commands** in Roleplay und „Message @Alice, / for commands“ in Conversation. Das Plus-Menü neben dem Feld bietet die häufigsten Befehle als Einträge an. Die meisten öffnen ein Formular, das den Befehl für dich ausfüllt. Siehe [Das Plus-Menü](sending-and-streaming.md#the-plus-menu). Dazu gehören in beiden Modi `/hide`, `/unhide`, `/goto`, `/scene` und `/prompt`. In Roleplay kommen `/as`, `/dm`, `/html` und die `/impersonate`-Befehle hinzu.

In den Tabellen steht das Format jedes Befehls in seiner Zeile. Ersetze Platzhalter in eckigen Klammern wie `[name]` oder `[range]` durch deine eigenen Werte und tippe die Klammern nicht mit. Mit `(optional)` markierte Angaben kannst du weglassen. Ein `|` trennt Alternativen. Viele Befehle haben kürzere Aliasse, etwa `/cont` für `/continue`. Um alle Befehle in der App zu sehen, tippst du:

```text
/help
```

Manche Befehle laufen in deinem Browser und kosten nichts. Andere lassen das Modell Text schreiben. Das läuft über dein Konto und verbraucht unter Umständen Tokens (die Einheiten, die Dienste zählen und abrechnen).

Slash-Befehle funktionieren in den Nachrichtenfeldern von Conversation und Roleplay. In Game funktioniert nur ein bloßes `/illustrate` (oder `/ill`) ohne Bereich und ohne Prompt, und auch nur, wenn Game-Illustrationen mit einem Bildkonto eingerichtet sind. Alles andere, was mit einem Schrägstrich beginnt, wird als normaler Text gesendet. In Roleplay und Conversation brauchen die Befehle `/photo`, `/illustrate`, `/selfie` und `/video` den Illustrator-Agenten und erscheinen nur, wenn er installiert ist.

Mehrere Befehle arbeiten mit Nachrichtennummern. Marinara zählt ab der ersten Nachricht im Chat als Nummer 1. `/goto`, `/hide` und `/unhide` verwenden diese Nummern. **Show message numbers** (Nachrichtennummern anzeigen) blendet sie ein. Siehe [Aktionen für Nachrichten](messages.md#message-display-toggles).

## Befehle für Chat und Nachrichten

Diese Befehle funktionieren in Conversation und Roleplay.

| Befehl | Was er macht |
| --- | --- |
| `/help` | Listet alle Slash-Befehle auf. |
| `/send` | Postet eine Nachricht im Namen deiner Persona, ohne eine Antwort anzufordern. Makros werden eingesetzt, wie bei **Send**. Format: `/send [message]`. |
| `/continue` | Hängt weiteren Text an die letzte KI-Antwort an, ohne neue Nachricht. Auch `/cont`. **Settings → General → Responses → Add a new line before /continue text** legt fest, ob der Text nach einer Leerzeile beginnt oder direkt an der Abbruchstelle. |
| `/goto` | Scrollt den Chat zu einer Nachrichtennummer. Auch `/jump`, `/scroll`. Format: `/goto [number]`. |
| `/hide` | Verbirgt Nachrichten in kommenden Zügen vor dem Modell. Format: `/hide [range] [name (optional)]`. |
| `/unhide` | Schickt verborgene Nachrichten wieder an das Modell. Format: `/unhide [range] [name (optional)]`. |
| `/sys` | Fügt eine Systemnachricht ein. Sie erscheint im Chat und lenkt das Modell, aber kein Charakter spricht sie. Auch `/system`. Format: `/sys [message]`. |
| `/prompt` | Öffnet die Prompt-Vorschau für diesen Chat, ohne eine Nachricht zu senden. `{{prompt}}` tut dasselbe. Siehe [Peek prompt](peek-prompt.md). |
| `/macros` | Listet Prompt-Makros wie `{{user}}` und `{{char}}` auf. Auch `/macro`. |
| `/photo` | Öffnet **Generate a picture** (Ein Bild generieren), um ein Bild zu erstellen und an deine nächste Nachricht anzuhängen. Der Text nach dem Befehl dient als Beschreibung. Braucht den Illustrator-Agenten. Siehe [Ein Bild generieren](sending-and-streaming.md#generate-a-picture). Format: `/photo [what it shows (optional)]`. |
| `/remind` | Stellt einen Timer und postet dann eine Erinnerung im Chat. Auch `/reminder`, `/timer`. Format: `/remind [time] [message]`. |

Beispiele:

```text
/goto 27
/hide 3-8
/remind 30m check the oven
```

`/hide` und `/unhide` nehmen eine einzelne Nummer, einen Bereich oder eine Mischung: `/hide 5`, `/hide 3-8`, `/hide 2-5,9,12`. Verborgene Nachrichten bleiben im Chat, aber das Modell liest sie nicht.

Füg in Roleplay nach dem Bereich einen Charakternamen hinzu, um die Nachrichten nur vor diesem Charakter zu verbergen oder das wieder aufzuheben. Was andere Charaktere sehen können, ändert sich dadurch nicht.

```text
/hide 3-8 Maukie
/hide 2-5,9 "Powers That Be"
/unhide 3-8 Maukie
```

Ohne Namen holt `/unhide` nur Nachrichten zurück, die vor allen verborgen sind. Mit einem Namen überspringt der Befehl diese Nachrichten.

Setz Namen mit Leerzeichen in Anführungszeichen. Die älteren Formen mit dem Namen zuerst, etwa `/hide Maukie 3-8`, funktionieren weiterhin. Passt ein Name zu mehreren Charakteren, verwende den vollständigen Namen. Setz numerische Namen in Anführungszeichen, um sie von Nachrichtennummern zu unterscheiden, etwa `/hide 1 "123"`. Um zu sehen, vor wem eine Nachricht verborgen ist, öffne in einem Roleplay-Gruppenchat die Avatar-Auswahl **Hide from AI** (vor der KI verbergen) an der Nachricht.

`/remind` erwartet eine Zeitangabe mit `h` (Stunden), `m` (Minuten) oder `s` (Sekunden) und dann eine Nachricht. Die Erinnerung wird nur in deiner Browser-Sitzung gespeichert. Lass den Tab also offen, bis die Erinnerung erscheint.

## Befehle für Story und Roleplay

| Befehl | Was er macht |
| --- | --- |
| `/guided` | Lenkt die nächste Antwort. Auch `/narrator`, `/narrate`, `/nar`. Format: `/guided [direction]`. |
| `/as` | Postet eine Nachricht als Charakter oder bittet diesen Charakter um eine Antwort. Im Eingabefeld angehängte Dateien werden mit der Nachricht des Charakters gepostet. Auch `/respond`. Format: `/as [name] [message (optional)]`. |
| `/dm` | Nur in Roleplay. Schreibt einem Charakter der Story: in der verknüpften Conversation oder, mit `private`, in einem privaten Chat mit ihm. Mit `group` geht der Text an alle in der verknüpften Conversation, ohne dass ein Charakter ausgewählt wird. Der Charakter antwortet dort, das Roleplay antwortet nicht. Auch `/text`. Siehe [Einen Charakter aus der Story anschreiben](connected-chats.md#text-a-character-from-the-story). Formate: `/dm [name] [message]`, `/dm private [name] [message]`, `/dm group [message]` (ohne Namen). |
| `/emote` | Listet Gesichtsausdrücke eines Sprites auf oder wechselt sie. Auch `/emotion`, `/sprite`. Format: `/emote [expression]`. |
| `/roll` | Würfelt und postet das Ergebnis. Auch `/r`, `/dice`. Format: `/roll [dice (optional)]`. |
| `/random` | Bittet das Modell, ein überraschendes Ereignis einzubauen. Auch `/rand`, `/event`. |
| `/scene` | Startet eine Roleplay-Szene, die vom Chat abzweigt. Funktioniert in Conversation und Roleplay. Auch `/rp`. Format: `/scene [description (optional)]`. |
| `/illustrate` | Nur Roleplay. Generiert ein Galeriebild. Braucht den Illustrator-Agenten. Auch `/ill`. Format: `/illustrate [range=N-M] [characters="Name, Name"] [template=name] [prompt]`. |
| `/html` | Nur Roleplay. Erstellt am Ende der neuesten Antwort ein Artefakt aus der Spielwelt, zum Beispiel `a spellbook page`. Format: `/html [what you want]`. |
| `/video` | Nur Roleplay. Erstellt unter der neuesten Antwort einen kurzen Clip dieser Antwort oder deiner Beschreibung. Folgt Illustrators Einstellung **First frame** (Startbild). Braucht Illustrator. Format: `/video [description]`. |
| `/impersonate` | Schreibt eine Antwort als deine Persona. Postet sie oder schreibt sie als Entwurf ins Nachrichtenfeld, wenn **Result goes to** (Ergebnis senden an) in den Chat-Einstellungen auf **Message draft** (Nachrichtenentwurf) steht. Auch `/imp`. Format: `/impersonate [direction (optional)]`. |
| `/impersonate_draft` | Schreibt die Antwort deiner Persona zum Bearbeiten vor dem Senden ins Nachrichtenfeld. Nichts wird gepostet. Auch `/impd`, `/imp_draft`. Format: `/impersonate_draft [direction (optional)]`. |
| `/impersonate_post` | Schreibt und postet die Antwort deiner Persona sofort, unabhängig von **Result goes to**. Auch `/impp`, `/imp_post`. Format: `/impersonate_post [direction (optional)]`. |
| `/impersonate_prompt` | Legt die Anweisung fest, die `/impersonate` in diesem Chat verwendet. Auch `/imp_prompt`. Format: `/impersonate_prompt [prompt or reset]`. |

Die meisten davon funktionieren in Roleplay am besten. Die `/impersonate`-Befehle stehen in Conversation nicht zur Verfügung.

### Eine Antwort lenken

```text
/guided make him confess he is lying
/guided respond as "Powers That Be" describe the approaching storm
```

Statt `respond as` funktionieren auch `reply as` und `respond for`. Siehe [Geführte Generierung und Impersonate](guided-and-impersonate.md).

### Als Charakter posten

Lässt du die Nachricht weg, schreibt das Modell die nächste Antwort dieses Charakters. Im Eingabefeld angehängte Dateien werden mit der Nachricht des Charakters gepostet, als hätte dieser Charakter sie gesendet. Mit Dateien, aber ohne Nachricht, werden die Dateien für sich allein gepostet. Hast du eine Nachricht zum Antworten ausgewählt, antwortet die Nachricht des Charakters darauf.

```text
/as Dottore "The experiment begins."
/as Dottore
```

### Würfeln

`/roll 2d6` würfelt zwei sechsseitige Würfel. Du kannst einen Modifikator ergänzen, etwa `/roll 1d20+5`. Ohne weitere Angabe würfelt `/roll` `1d20`. Um nur einen Teil der Würfel zu zählen, hänge `kh` (höchste behalten) oder `kl` (niedrigste behalten) und eine Zahl an: `/roll 4d6kh3` addiert die drei höchsten, und `/roll 2d20kl1` behält den niedrigeren von zwei. `dl` und `dh` entfernen stattdessen die niedrigsten oder höchsten, etwa bei `/roll 4d6dl1`. Würfel, die nicht zur Summe zählen, werden weiterhin angezeigt, aber abgeblendet.

### Ein Sprite wechseln

Ein Sprite ist ein Charakterbild, das einen Gesichtsausdruck zeigt. Tipp `/emote` allein, um die verfügbaren Gesichtsausdrücke zu sehen, oder nenne einen davon:

```text
/emote joy
/emote "Powers That Be" joy
```

Mit einem Namen und ohne Gesichtsausdruck listet der Befehl die Gesichtsausdrücke dieses Charakters auf. Er braucht einen Roleplay-Chat mit hochgeladenen Sprites. Siehe [Charakter-Sprites](../characters/sprites.md).

<a id="illustrate-and-make-artifacts"></a>

### Illustrieren und Artefakte erstellen

`/illustrate range=12` illustriert Nachricht 12. `/illustrate range=12-18` übergibt die Nachrichten 12 bis 18 an Illustrator. Verwende dieselben Nachrichtennummern wie bei `/goto`, aufsteigend und mit höchstens 200 Nachrichten. Verborgene Nachrichten bleiben außen vor. Das Bild wird an die letzte sichtbare Nachricht im Bereich angehängt. Frühere Nachrichten bleiben mit eingeschaltetem Advanced memory verfügbar. Ohne `range=` arbeitet der Befehl mit der aktuellen Szene. Ohne `template=` wird ein Prompt, den du eingibst, unverändert verwendet.

`template=` zeichnet ein einzelnes Bild in einem anderen Stil aus Illustrators Auswahl **Prompt mode**. Der Chat behält seinen eigenen **Prompt mode**. Tipp den Namen des Stils so, wie ihn die Auswahl anzeigt, in beliebiger Groß- und Kleinschreibung. Leerzeichen, `-` und `_` gelten als gleich, und ein Name mit Leerzeichen kommt in Anführungszeichen. `template=default` steht für **Illustration**.

```text
/illustrate template=comic-page
/illustrate range=17 template="Comic Page" Aster holds the gate open and looks back
```

Mit `template=` sagt der Text, den du eintippst (bis zu 2.000 Zeichen), dem Prompt-Autor, was das Bild zeigen soll, und der Stil kommt weiterhin aus dem Modus. **Attach card appearance** (Aussehen der Karte anhängen) und **Send avatar references** (Avatar-Referenzen senden) funktionieren wie bei der Schaltfläche **Illustrate** (Illustrieren) in der Galerie. Setz `range=` und `template=` vor deinen Text, in beliebiger Reihenfolge. Passt ein Name zu keinem Stil, listet der Befehl die Stile auf, die du verwenden kannst. Haben zwei Stile denselben Namen, tipp die ID ein, die in der Meldung in Klammern steht.

Mit `characters=` gibst du die Personen im Bild durch Kommas getrennt an. Verwende den Namen jedes Charakters so, wie er im Chat erscheint, oder nur den Vornamen. Für deine Persona verwende `me`. Heißt ein Charakter wie deine Persona, wird `me` abgelehnt. Nenne in diesem Fall den Charakter oder lass den Eintrag weg. Der Prompt-Autor erhält nur das Aussehen und die Referenzbilder dieser Personen und bei NovelAI ihre Figurenbeschreibungen. Ohne `characters=` bestimmt die Szene, wer zu sehen ist. Verwendest du Text zusammen mit `characters=`, erhält der Prompt-Autor bis zu 2.000 Zeichen davon als Vorgabe, statt den Text unverändert zu verwenden. Du kannst bis zu 12 Namen angeben.

```text
/illustrate characters="Raven, Beast Boy"
/illustrate range=12-18 characters="Raven, me" The two of them on the rooftop
```

`/html a terminal readout` braucht keinen Agenten und funktioniert unabhängig davon, ob **HTML artifacts** (HTML-Artefakte) an ist. Der Erzähler kann dasselbe mit `[html: prompt="..."]` anfordern, wenn **HTML artifacts** unter **Chat settings → Agents → Commands** (Chat-Einstellungen → Agenten → Befehle) an ist. Siehe [Artefakte auf Abruf](../roleplay/commands.md#artifacts-on-demand).

### Deine Antwort schreiben

`/impersonate ask about the weather` schreibt eine Antwort im Ton deiner Persona. Siehe [Deine Antwort mit Impersonate schreiben](guided-and-impersonate.md#write-your-reply-with-impersonate).

## Befehle für den Conversation mode

Diese Befehle funktionieren nur in einem Conversation-Chat.

| Befehl | Was er macht |
| --- | --- |
| `/games` | Öffnet die Auswahl der installierten Spiele. `/game` und `/play` machen dasselbe. |
| `/selfie` | Sendet ein Selfie mit dem Illustrator-Agenten. Gib an, welcher Charakter es sendet, oder verwende `me` für dein eigenes Selfie. Gib an, was darauf zu sehen sein soll. Siehe [Ein Selfie von Hand anfordern](../conversation/selfies.md#ask-for-a-selfie-by-hand). Füge für ein Gruppen-Selfie `with="Name, Name"` hinzu. Format: `/selfie [name or me] [with="Name, Name"] [what it should show]`. |
| `/video` | Lässt einen Charakter eine kurze Videonachricht schicken, mit den Einstellungen unter **Video messages** (Videonachrichten) dieses Chats. Siehe [Videonachrichten](../conversation/selfies.md#video-messages). Format: `/video [name (optional)]`. |
| `/lastcard` | Startet eine Partie Last Card mit den Charakteren im Chat. |
| `/chess` | Startet eine Schachpartie zu zweit mit einem Charakter. |
| `/poker` | Startet eine Runde Texas Hold'em mit den Charakteren. |
| `/8ball` | Startet eine 8-Ball-Poolpartie zu zweit mit einem Charakter. `/pool` macht dasselbe. |
| `/status` | Setzt den Anwesenheitsstatus eines Charakters oder hebt ihn auf. Format: `/status [online, idle, dnd, offline or clear] [name]`. |

Die Spielbefehle öffnen den Einrichtungsbildschirm des jeweiligen Spiels, und jeder erscheint nur, wenn der zugehörige Spiel-Agent installiert ist. In einem Chat kannst du immer nur ein Spiel gleichzeitig spielen. Siehe [Tischspiele in Conversation](../conversation/table-games.md).

`/status` überschreibt die Anwesenheit eines Charakters. Der Status kann `online`, `idle`, `dnd` (bitte nicht stören) oder `offline` sein. `clear` entfernt die Überschreibung. In einem Chat mit mehreren Charakteren hängst du den Namen hinten an.

```text
/status idle
/status online Alice
```

## Verwandte Anleitungen

- [Geführte Generierung und Impersonate](guided-and-impersonate.md): `/guided`, `/impersonate` und Schnellantworten.
- [Nachrichten senden und streamen](sending-and-streaming.md#the-plus-menu): das Plus-Menü, das die häufigsten Befehle für dich ausführt.
- [Nachrichtenaktionen: Bearbeiten, Löschen, Swipe, neu generieren](messages.md): `/continue`, `/hide` und `/goto` im Zusammenhang.
- [Prompt-Makros](../prompts/macros.md): die Makros mit doppelten geschweiften Klammern, die du in Nachrichten nutzen kannst.
