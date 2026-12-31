# Game mode: Kampf

Kämpfe in Game mode gibt es in vier Varianten: **Turn-based**-Menükämpfe, **Tactical**-Rasterkämpfe, Kämpfe mit **Choose Your Action**, bei denen jeder Zug aus einer wichtigen Entscheidung besteht, und **Narrated**-Kämpfe, die der Game Master ohne Kampfbildschirm in der Geschichte erzählt. Bei jeder Variante außer Narrated bereitet der Game Master (GM, die KI, die das Spiel leitet) den Kampf vor und erzählt das Ergebnis. Marinara berechnet aber jede Aktion mit festen Würfelregeln, sodass die KI nie entscheidet, wer trifft.

<a id="which-combat-is-this"></a>

## Um welche Kämpfe geht es hier?

Marinara hat drei Arten von Kämpfen, jeweils mit einer eigenen Anleitung:

| Wo du kämpfst | Wer das Ergebnis bestimmt | Anleitung |
| --- | --- | --- |
| Ein Roleplay-Chat mit dem Agenten **Combat** | Der Kampfbildschirm des Agenten | [Kampfbegegnungen (Roleplay)](../roleplay/combat-encounters.md) |
| Ein Game-Mode-Spiel mit Marinaras eigenen Regeln (MRPG oder Legacy) | Marinaras Würfelregeln | Diese Seite |
| Ein Game-Mode-Spiel mit einem Regelsatz, der seine Kämpfe selbst auswertet, etwa 5e (SRD 5.1) | Die Regeln des Regelsatzes | [Kämpfe mit einem Regelsatz](fighting-on-a-ruleset.md) |

Ein Regelsatz, der seinen Charakterbogen in Marinaras eigenen Kämpfen verwendet, behält die Kämpfe auf dieser Seite. Siehe [Was in Kämpfen passiert](rulesets.md#what-happens-in-battles).

## Ein Kampfsystem wählen

Du wählst zwischen Turn-based, Tactical, Choose Your Action und Narrated unter **Kampfpräferenz** im Schritt **Welt** des Einrichtungsassistenten. Um das später zu ändern, öffne **Chat-Einstellungen**, klappe **Kampfstil** auf und wähle ein **Kampfsystem**. Ein Regelsatz, der seine Kämpfe selbst auswertet, kann die Auswahl einschränken. Choose Your Action steht in einem Spiel mit MRPG-Klassen ohne Regelsatz zur Auswahl und in einem Spiel, dessen Regelsatz Regeln dafür enthält. Bei einem Narrated-Kampf schreibst du, was dein Charakter tut, und der GM erzählt den Kampf. Siehe [Choose-Your-Action-Kämpfe](#choose-your-action-battles) und [Narrated-Kämpfe](#narrated-battles).

## Eine Kampfbegegnung beginnt

Den Kampf startest du nicht selbst. Der GM eröffnet ihn, sobald die Geschichte es verlangt, etwa wenn du einen Gegner reizt oder in einen Hinterhalt läufst. In einem Turn-based- oder Tactical-Spiel legt sich dann ein vollständiger Kampfbildschirm über die Erzählung, gebaut aus dem, was gerade in der Geschichte passiert: deine Party, die Gegner, deren Werte und etwaige Sonderregeln.

Der Bildschirm zeigt deine Party auf der einen Seite und die Gegner auf der anderen. Jeder Kämpfer hat eine Lebensleiste (HP, Trefferpunkte) und, sofern er Fertigkeiten einsetzt, eine Magieleiste (MP, Magiepunkte). Der Bildschirm zeigt außerdem, wer als Nächstes handelt, und die Rundennummer (**Round**).

Wie ein Kampf entschieden wird, hängt vom Charaktersystem des Spiels ab. Jedes neue Spiel nutzt **MRPG**-Klassen: Jeder Kämpfer kämpft mit den Werten, Fertigkeiten und der Ausrüstung seiner Klasse (siehe [Kämpfe in einem MRPG-Spiel](#battles-in-an-mrpg-game)). Ein **Legacy**-Spiel, das vor den MRPG-Klassen angelegt wurde, nutzt die älteren Regeln für Angriff und Verteidigung unter [Referenz: Legacy-Spiele](#reference-legacy-games). Die Bildschirme und Schaltflächen unten sind bei beiden gleich.

<a id="interrupt-the-gm"></a>

Wie du den GM beim Schreiben unterbrichst, erfährst du unter [Den GM unterbrechen](getting-started.md#interrupt-the-gm).

## Einen Turn-based-Kampf spielen

Ein Turn-based-Kampf hat kein Spielfeld. Alle Mitglieder der Party nehmen teil. Du wählst die Aktion für einen Charakter, das erste lebende Partymitglied. Die übrigen Begleiter handeln selbstständig, außer du hast **Companions fight on their own** (Gefährten kämpfen selbstständig) beim Einrichten des Spiels ausgeschaltet oder sie unter **Party control and combat styles** (Gruppensteuerung und Kampfstile) auf **Player** (Spieler) gestellt.

Bist du am Zug, wähle eine Aktion:

| Aktion | Was sie tut |
| --- | --- |
| **Attack** (Angriff) | Trifft einen Gegner mit einem einfachen Angriff. |
| **Skills** (Fertigkeiten) | Setzt eine besondere Fähigkeit ein. Fertigkeiten können MP kosten. Manche heilen einen Verbündeten, manche treffen einen Gegner, manche verteilen einen Buff oder Debuff. |
| **Special** (Sonderaktion) | Nur in Spielen, die vor Version 2.5.0 angelegt wurden. Tipp eine frei formulierte Aktion in eigenen Worten ein und drück dann auf **Ask GM** (den GM fragen), zum Beispiel „Ich kicke Sand in die gesprungene Linse des Ruin Guard.“ Was passiert, entscheidet der GM. |
| **Defend** (Verteidigen) | Erhöht deine Verteidigung für den Rest der Runde, sodass du weniger Schaden nimmst. |
| **Items** (Gegenstände) | Setzt einen Gegenstand aus deiner Tasche ein. |
| **Flee** (Fliehen) | Verlässt den Kampf sofort. Das gelingt immer und beendet den Kampf augenblicklich. |

Nach deiner Wahl läuft die Runde ab. Die Ergebnisse erscheinen als aufsteigende Schadenszahlen, als sich ändernde Lebensleisten und als Zeilen in **Combat log** (Kampfprotokoll). Gewinnst du, erscheint das Banner **Victory!**, fällt deine Party, das Banner **Defeat...**.

In einem Spiel mit Regelsatz tut **Items** bei den eigenen Gegenständen des Regelsatzes, was der Regelsatz sagt: wie viel sie heilen oder schaden und welche Zustände sie verursachen. Einen Gegenstand mit Ladungen kannst du verwenden, solange er noch Nutzungen hat. Verlangt ein Gegenstand eine Probe, würfelt Marinara diese zuerst, und misslingt sie, ist der Gegenstand ohne Wirkung verbraucht. Gegenstände, für die der Regelsatz keine Nutzung vorsieht, werden nicht angeboten. Andere Gegenstände tun, was der GM zu Kampfbeginn entschieden hat, außer der Regelsatz schaltet die eigenen Gegenstände von Game mode ab.

## Kampferzählung

In einem Turn-based-Kampf beschreibt **Kampfprotokoll** jeden Angriff mit einem kurzen Satz, etwa „Xerneas’ Geweih leuchtet silbern auf, bevor ein Energiestoß Houndoom in die Seite trifft.“ Schaden, Heilung und Treffer oder Fehlschlag stammen immer aus dem Spiel und stehen hinter dem Satz in Fettdruck. Das Modell beschreibt nur, wie der Angriff aussieht.

Zuerst erscheint die einfache Zeile, kurz darauf ersetzt sie der erzählende Text. Marinara fragt die gesamte Runde in einer Anfrage ab, nicht jeden Angriff einzeln. Die Zeilen stammen aus der ersten verfügbaren Quelle:

1. Dem eingebauten Modell, das kostenlos auf deinem eigenen Computer läuft. Siehe [Das eingebaute Modell einrichten](../connections/local-model.md).
2. Dem Modell, das im Spiel unter **Verbindung für Szeneneffekte** eingestellt ist.
3. Zeilen, die Marinara selbst kostenlos schreibt.

Das Modell, das den GM steuert, wird nie für die Kampferzählung verwendet.

Um zu ändern, wie viele Angriffe erzählt werden, öffne **Chat-Einstellungen**, klapp **Kampfstil** auf und wähle eine Option unter **Kampferzählung**:

| Option | Funktion |
| --- | --- |
| **Jeder Schlag** | Erzählt jeden Angriff in Prosa. Das ist der Standard. |
| **Schlüsselmomente: kritische Treffer, K. o., Reaktionen** | Fragt das Modell nur bei kritischen Treffern, K. o., Elementreaktionen und sehr effektiven Treffern. Andere Angriffe bekommen Marinaras eigene Zeilen. |
| **Aus: einfaches Kampfprotokoll** | Zeigt das einfache Kampfprotokoll. |

Tactical-Kämpfe nach Marinaras eigenen Regeln verwenden keine Kampferzählung. Kämpfe mit einem Regelsatz schon, ob mit oder ohne Schlachtfeld.

## Einen Tactical-Kampf spielen

Im Tactical-Kampf stehen deine Party und die Gegner auf einem Schlachtfeld mit Raster. Jedes Quadrat ist ein Feld, etwa **Plains** (Ebene) oder **Forest** (Wald).

1. Bist du am Zug (**Player phase**, oder am Namen einer Einheit steht „'s turn“), klick auf dem Raster auf deine Einheit. Ihre Bewegungsreichweite erscheint auf dem Spielfeld. In der Zugreihenfolge, in der die Party zuerst zieht, wählst du erst unter dem Spielfeld, wer handelt, zum Beispiel mit **Begin Mira’s turn** (Zug von Mira beginnen).
2. Klick auf ein Zielfeld und dann auf **Confirm move** (Bewegung bestätigen). Mit **Reset move** (Bewegung zurücksetzen) wählst du neu.
3. Nach der Bewegung meldet das Spielfeld „Already moved — choose an action.“ Wähle **Attack**, **Skills**, **Item** (Gegenstand), **Defend** oder **Wait** (Warten). **Attack** erscheint nur, wenn ein Ziel in Reichweite ist. **Flee** steht oben neben **End turn** und fragt dich nach einer Bestätigung.
4. Bei **Attack** meldet das Spielfeld **Select a target** (Ziel auswählen). Klick auf einen Gegner. Die Angriffsvorschau zeigt das erwartete Ergebnis. Klick dort auf **Attack** (Angriff), um dich festzulegen. **← Back** (zurück) geht einen Schritt zurück.
5. Klick auf **End turn** (Zug beenden), wenn du fertig bist. In der Zugreihenfolge, in der die Party zuerst zieht, folgt dann die **Enemy phase**.

Zeigt das Spielfeld **Resolving…**, warte einen Moment. In Spielen, die vor Version 2.5.0 angelegt wurden, startet **Restart** (Neustart) den Kampf nach einer Bestätigung von vorn, auf demselben Schlachtfeld.

Wer wann handelt, hängt von **Turn order** (Zugreihenfolge) ab. Siehe [Zugreihenfolge](#turn-order). Spielfelder und Geländeregeln stehen unter [Taktische Kämpfe und Gelände](#tactical-battles-and-terrain).

<a id="choose-your-action-battles"></a>
## Choose-Your-Action-Kämpfe

Ein Choose-Your-Action-Kampf hat einen Kampfbildschirm, aber kein Spielfeld. Ist ein Charakter am Zug, wählst du eine Aktion und ihr Ziel. Die Erfolgschancen siehst du, bevor du dich entscheidest. Das Spiel würfelt und sagt, was passiert. Das passt zu Geschichten, in denen ein Kampf aus wenigen großen Entscheidungen besteht und Reden ein ebenso guter Ausweg ist wie Siegen.

- **In einem neuen Spiel** wählst du **Choose Your Action** unter **Kampfpräferenz** im Schritt **Welt** des Einrichtungsassistenten.
- **In einem laufenden Spiel** öffnest du **Chat-Einstellungen**, klappst **Kampfstil** auf und stellst **Kampfsystem** auf **Choose Your Action: pick each action, and the rules roll the dice**. Die Änderung gilt ab dem nächsten Kampf.

In einem Spiel ohne Regelsatz kämpft deine Party mit denselben Klassen, Fertigkeiten, Attributen und derselben Ausrüstung wie in jedem anderen [MRPG-Kampf](#battles-in-an-mrpg-game). Diese Dinge sind anders:

- **Ausweichen und Abfangen.** Jeder kann zusätzlich zu einem Angriff eine Haltung einnehmen. Ausweichen macht dich schwerer zu treffen und kostet Ausdauer. Beim Abfangen trifft jeder Angriff, richtet aber weniger Schaden an. Tempo und Glück verbessern das Ausweichen, Verteidigung und Resistenz das Abfangen.
- **Gelegenheiten.** Der Ort kann etwas bieten, das du nutzen kannst, etwa eine Lampe zum Umstoßen oder eine Deckung. Ein Gegner kann eine Schwachstelle haben, die du mit **Read the foe** findest. Sobald du die Schwachstelle einer Gegnerart kennst, siehst du sie beim nächsten Mal von Anfang an.
- **Reden.** Du kannst in jedem Zug versuchen zu reden. Die meisten Gegner geben erst nach, wenn sie weniger als die Hälfte ihrer Gesundheit haben, aber manche hören dir schon früher zu. Ein Gegner, den du dafür bezahlst, dass er geht, gibt die Hälfte der Erfahrung und hinterlässt keine Beute.
- **Gnade.** Haben alle verbliebenen Gegner aufgegeben, entscheidest du, ob du sie verschonst oder tötest.
- **Gegenstände.** Tränke, Heilmittel, Bomben und andere Dinge aus deinen Taschen, die du im Kampf verwenden kannst, stehen ebenfalls in der Liste. Einen Gegenstand zu benutzen verbraucht deine Aktion und entfernt ihn sofort aus deinen Taschen.

Der Kampf wird nach jedem Schritt gespeichert. Du kannst die Seite also neu laden oder später zurückkommen. Wenn du gewinnst, werden Erfahrung und Beute in die Bögen und Taschen deiner Party eingetragen. Egal, wie der Kampf endet: Der GM setzt die Geschichte anhand des Ergebnisses fort. Wie in jedem MRPG-Kampf beginnen alle noch lebenden Partymitglieder den nächsten Kampf mit voller Gesundheit.

<a id="choose-your-action-with-a-ruleset"></a>
### Choose Your Action mit einem Regelsatz

Mit einem Regelsatz legt dieser fest, welche Aktionen es gibt, wie ein Ziel darauf antworten kann und welche Würfel geworfen werden. Deine Party kämpft mit den Werten, Waffen und Kräften auf ihren Charakterbögen. Diese Dinge hängen vom Regelsatz ab:

- **Antworten.** Wenn dich ein Gegner angreift, wirst du möglicherweise gefragt, wie du reagierst, etwa mit Ausweichen oder einem Gegenangriff.
- **Für ein Ergebnis bezahlen.** Nach einem Wurf bekommst du möglicherweise die Gelegenheit, das Ergebnis zu ändern, etwa indem du Glück ausgibst oder Kosten in Kauf nimmst.
- **Schaden.** Eine Verletzung kann verlorene Gesundheit, markierte Kästchen, bleibende Folgen oder einen Zustand bedeuten. Ein Gegner kann auch eine Gefahr sein, die du schrittweise überwindest und die gar keine Gesundheit hat.
- **Nachgeben.** Manche Regelsätze lassen deine Party einen Kampf zu ihren eigenen Bedingungen aufgeben.

Alles, was ein Charakter verliert, ausgibt oder gewinnt, wird sofort auf seinem Bogen eingetragen. Munition ist die Ausnahme: Im Kampf wird ihr Verbrauch beim Schießen mitgezählt, und am Kampfende wird sie aus deinen Taschen entfernt. Was sich wann wieder auffüllt oder erholt, bestimmen die eigenen Regeln des Regelsatzes für Rasten und Heilung.

<a id="choose-your-action-in-a-multiplayer-room"></a>
### Choose Your Action in einem Mehrspielerraum

In einem Mehrspielerraum werden die Kämpfe eines Spiels mit Choose Your Action als Narrated-Kämpfe ausgetragen.

<a id="narrated-battles"></a>

## Narrated-Kämpfe

Wähle **Narrated** (erzählt), wenn du dich durch einen Kampf schreiben willst, statt ihn auf einem Kampfbildschirm auszutragen. Der GM beginnt und beendet den Kampf in der Geschichte. Du schreibst weiter im selben Eingabefeld: Sag, was dein Charakter tut, und der GM erzählt, was passiert, und entscheidet, wie es ausgeht. Hat dein Spiel Musik, läuft während des Kampfes Kampfmusik.

- **In einem neuen Spiel** wählst du **Narrated** unter **Combat preference** im Schritt **World** des Einrichtungsassistenten.
- **In einem laufenden Spiel** öffnest du **Chat settings**, klappst **Combat style** auf und stellst **Battle system** auf **Narrated: no battle screen, the Game Master narrates fights** (kein Kampfbildschirm, der Game Master erzählt die Kämpfe). Die Änderung gilt ab dem nächsten Kampf.

Ein Narrated-Kampf lässt alles weg, was zum Kampfbildschirm gehört:

- **Der Bildschirm.** Es gibt keine Lebensleisten, kein Aktionsmenü, kein Spielfeld und kein Kampfprotokoll.
- **Battle narration** (Kampferzählung) und **Turn order** (Zugreihenfolge). Beide Einstellungen sind ausgeblendet, solange Narrated gewählt ist.
- **Belohnungen.** Marinara lässt keine Beute fallen und vergibt keine Erfahrung. Charaktere mit MRPG-Klassen steigen durch diese Kämpfe also keine Stufen auf. Der GM kann in der Geschichte weiterhin Gegenstände geben.

Läuft die Kampfmusik nach einem Kampf weiter, hat der GM ihn noch nicht beendet. Schreib, was ihn beendet, zum Beispiel „Der letzte Bandit flieht, und wir kommen wieder zu Atem.“

### Narrated-Kämpfe mit einem Regelsatz

Verwendet das Spiel einen Regelsatz mit Kampfregeln, erzählt der GM weiterhin den Kampf. Marinara übernimmt dabei die Rechnungen, bei denen sich der GM leicht vertut:

- **Die erste Nachricht.** Die Nachricht, die den Kampf eröffnet, nennt die Gegner. Marinara ordnet jeden einer Kreatur aus dem Bestiarium des Regelsatzes zu. Ein Gegner, für den der Regelsatz keine Kreatur hat, kämpft mit Werten, die zur Stufe deiner Party passen.
- **Jede Runde.** Ab der zweiten Nachricht wählt Marinara die Aktionen aller Gegner und würfelt jeden Angriff, Zauber und Rettungswurf aus, bevor der GM schreibt. Der GM erzählt dann die Geschichte anhand dieser Ergebnisse.
- **Angriffe.** Die Nachricht zeigt für jeden Angriff oder Zauber deiner Party eine Würfelkarte mit dem Wurf, dem zu übertreffenden Wert und dem Schaden. Verwundet ein Gegner einen Charakter, nennt die Nachricht den Wurf des Gegners.
- **Gesundheit, Ressourcen und Zustände.** Marinara trägt Wunden, verbrauchte Ressourcen, verschossene Munition und Zustände in die Charakterbögen ein. Außerdem hält Marinara die Gesundheit jedes Gegners fest.
- **Sterben.** Hat der Regelsatz Todesrettungswürfe, würfelt Marinara sie für einen Charakter ohne verbleibende Trefferpunkte aus, einen pro Antwort.

Der GM entscheidet, welche Aktionen deiner Charaktere in der Geschichte vorkommen. Ein Charakter kann also etwas tun, womit du nicht gerechnet hast. Sieht eine Zahl auf einem Bogen falsch aus, korrigiere sie dort. Willst du jede Aktion selbst wählen, spiele Kämpfe mit **Rundenbasiert** oder **Taktisch**.

<a id="battles-in-an-mrpg-game"></a>

## Kämpfe in einem MRPG-Spiel

In einem Spiel mit MRPG-Klassen kämpft jedes Partymitglied mit seiner aktiven Klasse: ihren Werten, ihren Fertigkeiten und der Ausrüstung auf seinem Bogen (siehe [MRPG-Klassen](mrpg-classes.md)). Jeder Gegner hat einen Rang: Lakai, Standardgegner, Elitegegner oder Boss. Ein Panel neben dem Kampf zeigt, wer als Nächstes handelt, sowie Klasse, Stufe, Reihe und Ressourcen jedes Kämpfers und am Ende, was die Party erhalten hat.

### Züge, Fertigkeiten und Ressourcen

- **Zugreihenfolge.** Initiativewürfe gibt es nicht. Die Kämpfer handeln auf einer Zeitleiste. Jede Aktion verzögert den nächsten Zug eines Kämpfers. Je höher seine Speed, desto kürzer die Verzögerung. Schnelle Kämpfer handeln deshalb häufiger.
- **Fertigkeiten.** **Skills** führt die Fertigkeiten der aktiven Klasse und die mitgeführten Fertigkeiten auf, jeweils mit Kosten und einer Schätzung ihrer Wirkung. Magische Fertigkeiten kosten **MP**, die sich während des Kampfes nicht regenerieren. Andere Fertigkeiten kosten **Stamina**, die sich in jedem Zug ein wenig regeneriert.
- **Verteidigen.** Erhöht Defense bis zum nächsten Zug des Kämpfers um die Hälfte und stellt mehr Stamina wieder her.
- **Munition und Elemente.** Ein Marksman lädt im Panel neben dem Kampf eine Munitionsart, ein Channeler kanalisiert dort ein Element. Die Munition oder das Element zu wechseln ist kostenlos. Wenn du nichts auswählst, nimmt die KI die beste Option für das Ziel.

<a id="hitting-and-damage"></a>

### Treffer und Schaden

- **Trefferchance.** Sie steigt mit Skill und Luck des Angreifers und sinkt mit Speed und Luck des Ziels. Unter 25 % fällt sie nie.
- **Kritische Treffer.** Sie ergeben sich aus Skill des Angreifers gegen Luck des Ziels und verursachen doppelten Schaden.
- **Schaden.** Ein Waffenangriff verursacht Schaden in Höhe von Strength plus Angriffskraft, abzüglich der Defense des Ziels. Ein Zauber oder ein Treffer mit einem Stab, Zauberstab oder Fokus nutzt Magic gegen Resistance statt Strength gegen Defense. Die Angriffskraft wächst mit der Stufe ein wenig, so wie es bessere Ausrüstung tun würde.
- **Schadensarten.** Jeder Treffer hat eine Art: Hieb, Stich oder Wucht bei Waffen, ein Element (Feuer, Eis, Blitz, Wind, Holz, Erde, Wasser oder Metall), Licht, Dunkelheit, Gift oder rohe Magie (der Schaden, den ein Channeler verursacht, nachdem er das Kanalisieren beendet hat). Ein Gegner kann gegen eine Schadensart schwach sein (50 % mehr Schaden), ihr widerstehen (halber Schaden), gegen sie immun sein oder sie absorbieren. Sobald ein Treffer eine Schwäche oder Resistenz aufdeckt, zeigt das Spiel sie beim Gegner an, und die Party merkt sie sich für alle Gegner dieser Art. Elementare Schwächen von Gegnern folgen dem Zyklus der fünf Wandlungsphasen, in dem jedes Element das nächste überwindet: Holz spaltet Erde, Erde staut Wasser, Wasser löscht Feuer, Feuer schmilzt Metall und Metall schneidet Holz.

<a id="rows"></a>

### Reihen

Ein Turn-based-Kampf hat auf jeder Seite eine vordere und eine hintere Reihe. Ein Nahkampftreffer verursacht halben Schaden, wenn der Angreifer oder das Ziel in der hinteren Reihe steht, während Fernangriffe und Zauber beide Reihen mit vollem Schaden treffen. Steht niemand mehr in der vorderen Reihe einer Seite, wird die hintere Reihe dieser Seite zur vorderen. Jede Klasse hat eine Standardreihe. Du kannst die Reihe eines Charakters im Tab **Status** (Status) seines Bogens ändern. Tactical-Kämpfe haben keine Reihen: Die Positionen auf dem Spielfeld entscheiden, wer wen erreichen kann.

### Provokation, Aufgabe und Zähmen

- **Provoke.** Provoke eines Sentinels zwingt alle Gegner, den Sentinel 2 Züge lang anzugreifen. Kann ein Gegner den Sentinel auf einem Spielfeld nicht erreichen, rückt er so nah wie möglich heran und bereitet sich stattdessen vor.
- **Aufgeben.** Ein intelligenter Gegner, der am Verlieren ist, kann sich ergeben oder fliehen. Haben alle verbliebenen Gegner aufgegeben, fragt der Kampf **Spare them** (verschonen) oder **Finish them** (erledigen). Bei beiden Entscheidungen erhält die Party die Beute und Erfahrung der Gegner. Ein Gegner mit einem Schatz, der flieht, nimmt den Schatz mit.
- **Zähmen.** Ein Tracker kann ein wildes Tier zähmen, das weniger als 30 % HP hat. Das gezähmte Tier verlässt den Kampf und wird zu einem Gefährten. Den Gefährten behältst du auch, wenn du den Kampf danach verlierst.

### Nach dem Kampf

Gewinnst du einen Kampf, erhalten alle, die gekämpft haben, Erfahrung (siehe [Stufen und Erfahrung](mrpg-classes.md#levels-and-experience)). Der Siegesbildschirm listet die Beute und Erfahrung auf, die du aus dem Kampf bekommen hast, und das Abschlusspanel zeigt jede gewonnene Stufe in einer eigenen Zeile, mit dem Zuwachs der maximalen HP und MP, den anderen gestiegenen Werten und allen nun offenen Beförderungen. Verlierst du oder fliehst du, bekommst du keine Erfahrung. Ist **Permadeath** (dauerhafter Tod) an, ist ein Partymitglied, das am Kampfende am Boden liegt, dauerhaft tot.

In einem MRPG-Spiel bestimmt **Difficulty** (Schwierigkeit), wie viele Gegner kommen und wie stark sie sind, statt ihren Schaden zu multiplizieren. Auf **Brutal** können Gegner mehrere Stufen über der Party stehen.

## Boss-Mechaniken und Beute

Starke Gegner können Boss-Mechaniken haben, Sonderregeln, die der GM für genau diesen Kampf schreibt. Eine Mechanik greift nach Zeitplan, etwa alle paar Runden, oder sobald der Boss unter einen bestimmten Lebensstand fällt. Eine Mechanik kann die ganze Party treffen, den Boss stärken oder einen Statuseffekt verteilen. Löst eine aus, zeigt **Combat log** sie an, damit du reagieren kannst.

In einem MRPG-Spiel verändert sich außerdem jeder Boss einmal im Laufe des Kampfes. Fallen seine HP unter die Hälfte, entfernt er seine Statusleiden und ändert seine Kampfweise. Ein schneller Boss wird schneller, hat aber weniger Verteidigung, und ein gepanzerter Boss legt seine Rüstung ab, um schneller zu werden. Ein Boss, der Fernangriffe oder Zauber einsetzt, bereitet einen Zug lang einen Angriff auf die ganze Party vor, sodass du dich verteidigen oder den Boss vorher besiegen kannst. Ein Heiler-Boss errichtet einen Schild.

Gewinnst du, lassen die Gegner Beute fallen, die direkt in den Taschen der Party landet. Gegenstände haben eine Seltenheit, von common über uncommon, rare und epic bis legendary. Höhere Schwierigkeit verschiebt die Beute zu selteneren Gegenständen und wirft etwas mehr davon ab. Eine Benachrichtigung nennt, was gefallen ist, und der GM erfährt, dass die Beute schon in deinen Taschen ist.

Welche Gegenstände fallen, hängt von deinem Spiel ab. In einem Spiel, dessen Regelsatz eigene Beutetabellen hat, werfen die Gegner stattdessen die Gegenstände des Regelsatzes ab, und ein Regelsatz, der die eigenen Gegenstände von Game mode abschaltet, wirft nur die Gegenstände des Regelsatzes ab.

## Quick-Time-Events

Für schnelle Momente wie Ausweichen oder Verfolgen kann der GM ein Quick-Time-Event (QTE) auslösen. Ein Panel erscheint über dem Bildschirm mit einer schrumpfenden Countdown-Leiste, der Aufforderung **React quickly!** (schnell reagieren) und je einer nummerierten Schaltfläche pro Möglichkeit. Klick auf die gewünschte Aktion, bevor die Zeit abläuft, dann bekommst du einen Bonus. Je schneller du reagierst, desto größer der Bonus. Läuft die Zeit ab, kassierst du stattdessen einen Malus. Ein QTE kommt ohne Würfel aus.

Willst du QTEs ausschalten, etwa für Screenreader oder für Spiel ohne Zeitdruck, schalte im Schritt **Features** des Assistenten **Quick time events** aus.

## Kampf auf dem Handy

Auf dem Handy kleben die Aktionsschaltflächen am unteren Bildschirmrand. Panels, die keinen Platz finden, wandern in ein Panel, das sich von unten aufschiebt und bis zu vier Tabs hat: **Party** (Mitglieder und Lebensstand), **Mech** (die Sonderregeln des Kampfes, falls es welche gibt), **Cues** (Kampfsprüche der Kämpfer, falls es welche gibt) und **Log** (der Verlauf Runde für Runde). Tipp auf einen Tab, um sein Panel zu öffnen. Zum Schließen tippst du daneben oder auf die Schließen-Schaltfläche.

<a id="reference-legacy-games"></a>

## Referenz: Legacy-Spiele

Die Regeln in diesem Abschnitt gelten für **Legacy**-Spiele und für Spiele, deren Regelsatz seinen Charakterbogen in Marinaras eigenen Kämpfen verwendet. Ein Spiel mit **MRPG**-Klassen – also jedes neue Spiel – kämpft stattdessen nach den Regeln unter [Kämpfe in einem MRPG-Spiel](#battles-in-an-mrpg-game).

<a id="how-combat-math-works"></a>

### So rechnet der Kampf

Jede Runde entscheidet feste Würfelmathematik, nicht die KI. So bleibt der Kampf fair und nachvollziehbar. Ein d20 ist ein zwanzigseitiger Würfel (1 bis 20). Zu Tactical-Kämpfen siehe außerdem [Zugreihenfolge](#turn-order) und [Sicht, Deckung und Höhe](#sight-cover-and-height).

**Initiative.** Zu Beginn jeder Runde würfelt jeder Kämpfer einen d20 und addiert einen Bonus aus seiner Geschwindigkeit (Geschwindigkeit geteilt durch 5, abgerundet). Höhere Summen handeln zuerst. Ein Kämpfer setzt die Runde aus, wenn er eingefroren, betäubt oder gefesselt ist oder seine Geschwindigkeit auf 0 gefallen ist.

**Angriff und Verteidigung.** Greift ein Kämpfer einen anderen an:

1. Der Angreifer würfelt einen d20 und addiert einen Bonus aus seinem Angriffswert.
2. Der Verteidiger würfelt einen d20 und addiert einen Bonus aus seinem Verteidigungswert.
3. Ist die Summe des Angreifers niedriger, geht der Angriff daneben.
4. Ein kritischer Treffer gelingt bei einer natürlichen 20 oder wenn der Angreifer den Verteidiger um 10 oder mehr übertrifft.

**Schaden.** Bei einem Treffer ergibt sich der Grundschaden aus dem Angriffswert des Angreifers und wächst mit der Stufe. Dazu kommen zusätzliche d6, und höherstufige Kämpfer würfeln mehr davon. Ein kritischer Treffer multipliziert die Summe mit 1,5. Danach blockt die Verteidigung des Verteidigers bis zu 40 Prozent ihres eigenen Werts von diesem Schaden.

<a id="difficulty-scaling"></a>

#### Skalierung nach Schwierigkeit

In einem Legacy-Spiel wird der Schaden als Nächstes mit der **Difficulty** skaliert, die du im Einrichtungsassistenten festlegst. Modifikatoren durch Wetter und Statuseffekte wirken erst danach. Der Multiplikator gilt nur für Angriffe von Gegnern: Ein schwierigeres Spiel lässt die Gegner härter zuschlagen, während der Schaden deiner Party gleich bleibt.

| Schwierigkeit | Schadensmultiplikator der Gegner |
| --- | --- |
| Casual | 0,6 |
| Normal | 1,0 |
| Hard | 1,3 |
| Brutal | 1,6 |

Diese Multiplikatoren gehören zu Marinaras eigenen Regeln. Ein Regelsatz bringt seine eigenen Schwierigkeitsregeln mit.

### Statuseffekte und elementare Reaktionen

Ein MRPG-Spiel hat eigene Schadensarten (siehe [Treffer und Schaden](#hitting-and-damage)). Die Effekte seiner Fertigkeiten wie Poisoned, Asleep oder Slowed sind bei der jeweiligen Fertigkeit beschrieben.

Ein Statuseffekt verändert Angriff, Verteidigung, Geschwindigkeit oder HP eines Kämpfers vorübergehend. Buffs helfen, Debuffs schaden. Ein Status hält eine festgelegte Zahl an Runden und verfliegt dann. Gifteffekte zehren jede Runde an den HP, Regenerationseffekte füllen sie auf. Eingefroren, betäubt und gefesselt lassen den Kämpfer seinen Zug aussetzen.

Manche Angriffe und Fertigkeiten tragen ein Element. Das erste Element, das ein Ziel trifft, hinterlässt eine Aura, eine nachwirkende Spur. Trifft ein anderes Element dasselbe Ziel, löst das eine elementare Reaktion aus, die Bonusschaden bringt und oft einen Statuseffekt. Zu den Reaktionen zählen Melt, Shatter, Overload, Superconduct, Toxic Blaze, Purification, Eclipse und Electrotoxin. Sie entstehen automatisch, einschalten musst du sie nicht.

#### Elemente

Ein Legacy-Spiel nutzt die klassischen sechs Elemente: Feuer, Eis, Blitz, Gift, Heiliges und Schatten.

Regen und Stürme auf offenem Gelände schwächen Feuer und verstärken Blitz. In einem taktischen Kampf trifft ein Element härter gegen eines, das es schlägt, und schwächer gegen eines, dem es unterliegt.

## Referenz: taktische Kämpfe

<a id="tactical-battles-and-terrain"></a>

### Taktische Kämpfe und Gelände

<a id="battlefield-scenes"></a>

Beim Erstellen eines Spiels gibt es keine Schlachtfeldeinstellungen auszufüllen. Jeder Kampf erhält ein eigenes Spielfeld, generiert aus einem neuen Seed und der Vorgabe des GM für die Szene. Der GM liefert Umgebung, Formation und eine kurze Geländevorgabe, die Geländeabschnitte und Barrieren nahe der Mitte oder an einem Rand verlangen kann. Marinara erzeugt die genauen Felder und Startpositionen passend zum Ort des Kampfes: Ein Wald hat Bäume, zwischen denen du dich verstecken kannst, ein Dungeon hat Wände und Gänge, eine Stadt hat Straßen. Das akzeptierte Schlachtfeld wird gespeichert, sodass ein Neuladen dieses Spielfeld wiederherstellt.

Marinara prüft Vorgabe und Aufbau. Das angeforderte Gelände bleibt erhalten, und die Begegnung bleibt zugleich erreichbar.

Lassen sich die Bedingungen nicht vereinbaren, meldet der Kampf das Problem. **Use generated terrain** (generiertes Gelände verwenden) startet dann ohne die abgelehnten Geländeelemente. Marinara entfernt angeforderte Geländeelemente nie, ohne es dir zu sagen.

| Gelände | Gehen | Verteidigung und Ausweichen |
| --- | --- | --- |
| Ebene | Kostet 1 Bewegungspunkt | Kein Bonus |
| Wald | Kostet 2 Bewegungspunkte | +1 Verteidigung, +15 Prozentpunkte Ausweichen |
| Ruinen | Kostet 1 Bewegungspunkt | +1 Verteidigung, +10 Prozentpunkte Ausweichen |
| Berg, Wasser, Wand | Blockiert Gehen | Kein Bonus |

Einheiten mit einer etablierten Flug- oder Teleportationsfähigkeit bewegen sich anders:

- **Gehen** folgt erreichbaren Bodenfeldern. Gegnerische Einheiten versperren den Weg, und auf einem belegten Feld kann eine Einheit ihre Bewegung nicht beenden.
- **Fliegen** überquert Gelände und Einheiten für einen Bewegungspunkt pro Feld, auch im Wald. Eine fliegende Einheit kann über einem sonst blockierten Feld schweben, aber nicht auf einer anderen Einheit enden.
- **Teleportation** ignoriert Gelände und Einheiten dazwischen. Das Ziel muss in Bewegungsreichweite liegen, frei und begehbar sein. Es darf nicht in einer Wand, auf einem Berg oder über Wasser ohne Untergrund liegen.

Beide Sonderbewegungen nutzen das aktuelle Bewegungsbudget und die gerade (nicht diagonale) Felddistanz. Sie behalten die Verteidigungs- und Ausweichboni des Zielfelds und ignorieren Höhe. Die Flughöhe eines Fliegers, Decken sowie zauberspezifische Kosten und Sichtanforderungen werden nicht abgebildet. Beschwörungen gehören noch nicht zu Marinaras eigenem Kampfsystem.

<a id="turn-order"></a>

### Zugreihenfolge

Ein Tactical-Kampf verteilt die Züge auf eine von zwei Arten:

- **One at a time, by initiative** (einzeln nach Initiative): Jede Einheit bekommt einen Platz in einer ausgewürfelten Reihenfolge, und nur die Einheit, die am Zug ist, kann handeln. Das Spielfeld zeigt die Reihenfolge.
- **Your whole party, then the enemies** (erst die ganze Party, dann die Gegner): Jede Einheit der Party kann handeln, dann folgt die Gegnerphase. VN-Spiele nutzen diese Art.

Zum Ändern öffne **Chat settings**, klapp **Combat style** auf und wähle eine **Turn order**. Die Option erscheint, solange das **Battle system** auf Tactical steht, außer wenn der Regelsatz des Spiels seine Kämpfe selbst führt. Die Änderung gilt ab dem nächsten Kampf. Ein laufender Kampf behält seine Reihenfolge.

<a id="sight-cover-and-height"></a>

### Sicht, Deckung und Höhe

- **Sicht.** Wände und Berge blockieren die Sicht. Eine Einheit kann nur dann angreifen, eine Fertigkeit oder einen Gegenstand einsetzen, wenn sie das Ziel sieht.
- **Deckung.** Etwas zwischen Angreifer und Ziel schützt das Ziel. Ein Wald- oder Ruinenfeld dazwischen oder eine Wand oder ein Berg, die einen Teil der Sicht versperren, geben halbe Deckung. Eine Wand oder ein Berg, die den größten Teil der Sicht versperren, geben Dreivierteldeckung. Halbe Deckung zieht 15 Prozentpunkte von der Trefferchance ab, Dreivierteldeckung zieht 30 ab. Der Bonus des Feldes, auf dem das Ziel steht, und seine Deckung addieren sich nicht. Es gilt nur der größere der beiden Werte.
- **Höhe.** Auf einem Spielfeld mit Bergen ist ein Berg zwei Stufen hoch und der Boden um ihn herum eine Stufe hoch. Eine Stufe hinaufzugehen kostet einen Bewegungspunkt mehr, hinunterzugehen kostet nichts. Ein Absatz von zwei oder mehr Stufen ist eine Klippe, die niemand hinauf- oder hinuntergehen kann. Höheres Gelände blockiert außerdem die Sicht zwischen zwei niedrigeren Feldern. Ein Angriff von höherem Gelände nach unten erhöht die Trefferchance um 10, ein Fernangriff von höherem Gelände reicht ein Feld weiter, und niedrige Deckung wie ein Wald verbirgt ein Ziel nicht vor einem Angriff von oben.

## Verwandte Anleitungen

- [Game mode: Kämpfe mit einem Regelsatz](fighting-on-a-ruleset.md)
- [Game mode: Würfel und Fertigkeitsproben](dice-and-skill-checks.md)
- [Game mode: Party und NPCs](party-and-npcs.md)
- [Game mode: Erste Schritte](getting-started.md)
- [Kampfbegegnungen (Roleplay)](../roleplay/combat-encounters.md)
