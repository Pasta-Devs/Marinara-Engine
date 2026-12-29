# Game Mode: Karte, Zeit und Wetter

Im Karten-Panel siehst du, wo deine Party gerade ist, und bewegst sie weiter. Diese Anleitung behandelt außerdem die Systeme, die die Welt rund um die Party mitführen: Tag und Uhrzeit, das Wetter und die Moral der Party.

## Das Karten-Panel

Im Game Mode sitzt auf dem Spielbildschirm ein Karten-Panel. Es zeigt den Namen der aktuellen Karte, den Spieltag und ein Himmelssymbol für die Tageszeit.

Diese Seite behandelt die reguläre Game-Karte. Für eine Karte mit ineinander verschachtelten Orten, etwa einer Küste, einer Stadt und einem Gasthaus, installiere den Agenten World Maps. Siehe [World Maps](../agents/hierarchical-maps.md) und [Hierarchische Weltkarte und reguläre Game-Karte im Vergleich](../agents/hierarchical-maps.md#hierarchical-world-map-versus-the-regular-game-map).

- **Am Computer** ist die Karte ein eingebettetes Panel, das du auf einen Blick erfassen kannst. Du kannst es verschieben und an Ort und Stelle fixieren. Wie verschiebbare Panels funktionieren, steht unter [Game Mode: HUD-Widgets](hud-widgets.md).
- **Am Handy** tippst du auf **Map** (Karte), um das Panel zu öffnen. Seine Schaltfläche startet oben links und lässt sich im Chat herumziehen. Mit **Lock window** (Fenster sperren) bleibt die Schaltfläche an ihrem Platz, mit **Close** (Schließen) kehrst du zu ihr zurück. Die Position wird mit dem Chat gespeichert. Die Handy-Karte nutzt deinen Chat-Widget-Stil aus **Settings → Appearance → App Style** (Einstellungen → Darstellung → App-Stil), und ihre Schaltfläche bleibt vom Drei-Punkte-Menü **Chat tools** getrennt.

### Grid-Ansicht und Node-Ansicht

Marinara wählt die Ansicht nach der Art des Ortes, den die Karte zeigt. Von Hand umschalten kannst du nicht.

- Die **grid**-Ansicht (Raster) ist für offene Gebiete gedacht, etwa eine Region oder eine Stadt. Sie zeigt Quadrate, die nach Gelände eingefärbt sind: Gras, Wald, Wasser, Gebirge, Wüste, Schnee, Stadt, Straße und Höhle.
- Die **node**-Ansicht (Knotenpunkte) ist für geschlossene Bereiche wie Dungeons und Innenräume gedacht. Sie zeigt Orte als Kreise, die durch Linien verbunden sind. Ein unentdeckter Ort zeigt ein Fragezeichen. Eine gestrichelte Linie ist ein Weg, den du noch nicht gegangen bist, eine durchgezogene einer, den du schon genutzt hast.

## Die Party bewegen

Anwählen kannst du nur bestimmte Orte. Auf einer Grid-Karte muss ein Quadrat direkt an deine Party grenzen und bereits entdeckt sein. Auf einer Node-Karte muss ein Knoten mit deinem aktuellen Ort verbunden oder bereits entdeckt sein. Andere Quadrate und Knoten reagieren nicht, wenn du sie anklickst.

1. Klick auf ein Rasterquadrat oder auf einen Knoten einer Node-Karte.
2. Über dem Nachrichtenfeld erscheint ein Chip **Map position:** (Kartenposition:) mit dem Namen des Ortes.
3. Schreib deine Nachricht und schick sie ab. Marinara stellt ihr eine kurze Zeile wie `*moves to <place>*` voran.

Zum Abbrechen klickst du auf die Löschen-Schaltfläche (X) am Chip **Map position:**. Ihr Tooltip lautet **Clear destination** (Ziel entfernen).

Am Handy tippst du einmal auf einen Knoten, um ihn auszuwählen, und dann in der Fußzeile auf **Set destination** (Ziel festlegen). Ein Knoten mit der Markierung **You are here** (Du bist hier) ist dein aktueller Standort.

Wenn es nicht funktioniert hat, prüf, ob das Quadrat an deine Party grenzt und entdeckt ist oder ob der Knoten mit deinem Standort verbunden ist.

### Karten zoomen, wechseln und generieren

- **Zoomen.** Nutze **Zoom in** (Plus) und **Zoom out** (Minus) oben rechts. Der Zoom reicht von 75 % bis 180 % in Schritten von 25 %.
- **Karten wechseln.** Hat ein Spiel mehr als eine Karte oder Region, kannst du über ein Dropdown-Menü oben im Panel eine andere aufrufen. Die Karte, auf der du bist, ist mit **(Current)** markiert.
- **Eine Karte generieren.** Klick oben links auf die Zauberstab-Schaltfläche **Generate another map** (weitere Karte generieren), um die aktuelle Karte durch eine neue zu ersetzen. Ein Spiel ohne Karte zeigt **No map yet** und eine Schaltfläche **Generate** (Generieren), die dasselbe tut.

## Tag und Uhrzeit von Hand setzen

Oben im Karten-Panel sitzt die Steuerung für Tag und Uhrzeit. Sie zeigt **Day** (Tag) mit einer Zahl und dazu ein Himmelssymbol.

1. Klick auf die Steuerung **Day**.
2. Gib eine Tageszahl von 1 bis 9999 ein.
3. Wähl eine Tageszeit: **Dawn**, **Morning**, **Afternoon**, **Evening**, **Night** oder **Midnight**.
4. Klick daneben oder drück <kbd>Enter</kbd>, um zu speichern.

Das ist eine manuelle Übersteuerung, unabhängig von der automatischen Uhr. Die Uhr kann von sich aus auch **Noon** anzeigen, doch Noon lässt sich nicht von Hand wählen.

<a id="how-time-passes"></a>

## Wie die Zeit vergeht

Jedes neue Spiel startet an Tag 1 um 08:00 Uhr. Nach jedem Zug prüft die Szenenanalyse die Erzählung und stellt die Uhr um, sobald die Geschichte eine andere Tageszeit erreicht, etwa bei Einbruch der Nacht oder am Morgen nach einer durchschlafenen Nacht. Reden oder Erkunden allein stellt sie nicht um. Springt sie auf eine frühere Tageszeit, etwa von der Nacht auf den Morgen, steigt die Tageszahl um eins.

Für die Szenenanalyse muss im Spiel **Enable Agents** (Agenten aktivieren) an sein, und es braucht ein **Scene effects model** (Modell für Szeneneffekte), siehe [Standardwerte, die du kennen solltest](getting-started.md#defaults-worth-knowing). Ein Spiel aus einer Experience braucht **Enable Agents** nicht. Ohne Szenenanalyse stellst du Tag und Uhrzeit von Hand ein.

## Wetter

Marinara würfelt das Wetter nach festen Regeln aus, nicht mit der KI. Es hängt vom Biom ab (der Art von Umgebung, in der die Party ist, etwa Wüste, Arktis, Küste oder Gebirge). Beispiele sind klar, bewölkt, Regen, Sturm, Schnee, Blizzard, Nebel und Sandsturm. Am häufigsten ändert sich das Wetter, während die Party reist oder rastet, manchmal beim Erkunden und sonst nur selten. Läuft die Szenenanalyse (siehe [Wie die Zeit vergeht](#how-time-passes)), ersetzt das Wetter aus der Erzählung das ausgewürfelte. Das Wetter beeinflusst, wie der GM jede Szene beschreibt.

Damit du das Wetter auf dem Bildschirm siehst, schalte **Einstellungen → Erscheinungsbild → Wettereffekte** ein. Die Option ist standardmäßig an. Dann legen sich Regen-, Schnee- und Nebelpartikel über das Spiel, passend zu Wetter und Tageszeit. Siehe [Darstellungseinstellungen](../appearance/appearance-settings.md).

## Moral der Party

Das Spiel führt im Verborgenen einen Moralwert der Party von 0 bis 100. Er hat fünf Stufen, von der niedrigsten zur höchsten: Broken, Low, Steady, High und Inspired.

Er startet bei 50, also Steady. Beendest du eine Sitzung, legt die KI, die die Zusammenfassung schreibt, ihn nach den Ereignissen neu fest. Die Zahl steht in den Spieldaten unter **Time, Weather & Morale** (Zeit, Wetter & Moral), siehe [Spieldaten von Hand bearbeiten](sessions-and-saves.md#editing-game-data-by-hand). Die Moral beeinflusst, wie der GM die Stimmung deiner Party beschreibt. Auf deine Würfelwürfe wirkt sie sich nicht aus.

<a id="dungeons-caves-and-stations"></a>

## Verwandte Anleitungen

- [Game Mode: Erste Schritte](getting-started.md)
- [Game Mode: HUD-Widgets](hud-widgets.md)
- [Darstellungseinstellungen](../appearance/appearance-settings.md)
