# Game mode: Mit einem Regelsatz spielen

Ein Regelsatz sagt Marinara, wie ein Tabletop-System funktioniert: welche Würfel eine Probe wirft, was auf dem Charakterbogen steht, welche Ressourcen verbraucht werden, was eine Rast wiederherstellt und bei manchen Regelsätzen, wie ein ganzer Kampf ausgewertet wird. In dieser Anleitung erfährst du, wie du einen Regelsatz bekommst oder erstellst und seine Proben und Bögen nutzt, in Game mode und in Roleplay. Ein Spiel ohne Regelsatz nutzt Marinaras eigene Regeln, die in den anderen Game-Mode-Anleitungen beschrieben sind.

Wenn du einen Roleplay-Chat nach einem Regelsatz spielen möchtest, siehe [Roleplay: Nach einem Regelsatz spielen](../roleplay/rulesets.md).

<a id="get-a-ruleset"></a>

## Einen Regelsatz bekommen

So installierst du einen offiziellen Regelsatz wie 5e (SRD 5.1):

1. Öffne über das Sparkles-Symbol das Panel **Agents** (Agenten).
2. Wähle **Agent organizer** (Agentenverwaltung).
3. Such den Regelsatz. Regelsätze sind mit **Rules** gekennzeichnet.
4. Klick auf **Install** (Installieren).

Starte dann ein neues Spiel und wähl ihn aus (siehe unten). Regelsätze kommen aus drei Quellen:

- **Offizielle** Regelsätze installierst du wie oben beschrieben.
- **Community**-Regelsätze importierst du aus einer Datei oder aus dem GitHub-Repository eines Autors. Sie werden nach ihrer Herkunft abgelegt, etwa `local/ember-roads` oder `alice/v20`.
- **Eigene** Regelsätze erstellst du mit dem [Regelsatz-Baukasten](#make-your-own-ruleset).

Jeder dieser Regelsätze funktioniert auch in einem Roleplay-Chat. Siehe [Roleplay: Mit einem Regelsatz spielen](../roleplay/rulesets.md).

Der Import nutzt denselben Schalter **Import eigener Agenten erlauben** wie importierte Agenten (**Einstellungen → Erweitert → Gefahrenzone**). Solange er aus ist, bleiben importierte Regelsätze bei neuen Spielen außen vor, und Spiele, die bereits einen nutzen, funktionieren weiter. Ein Spiel mit einem importierten Regelsatz bleibt bei der Version, mit der es angelegt wurde. Sobald eine neuere Version importiert ist, zeigt das **Journal** die Schaltfläche **Dieses Spiel aktualisieren**, die das Spiel auf diese Version umstellt. Zurück zu einer älteren Version geht es nicht.

### Eine Regelsatzdatei importieren

Bevor du anfängst: Schalte **Import eigener Agenten erlauben** ein.

1. Öffne das Panel **Agenten** und wähle **Agenten importieren** (das Download-Symbol oben im Panel).
2. Wähle **Regelsatz für Game mode** und die `.json`- oder `.ruleset.json`-Datei des Regelsatzes.
3. Lies die Prüfung und wähle **Importieren**.

Der Regelsatz erscheint im Abschnitt **Regeln** des Panels und in der Auswahl **Regeln** des Einrichtungsassistenten. Mehr dazu, etwa zum Import einer geänderten Version, findest du unter [Deinen Regelsatz ausprobieren](../extending/writing-rulesets.md#try-your-ruleset). Wenn du eine Regelsatzdatei von Hand schreiben möchtest, siehe [Game-Mode-Regelsätze schreiben](../extending/writing-rulesets.md).

Die eigenen Texte eines Regelsatzes, etwa Fertigkeitsnamen, Zauber und Texte für den Game Master (GM), richten sich nach der unter **Settings** (Einstellungen) gewählten Sprache. Ein offizieller Regelsatz lädt nur die Übersetzung für diese Sprache herunter, holt beim Sprachwechsel eine neue und greift bei einer Sprache, die ihm fehlt, auf Englisch zurück. Ein aus einer Datei importierter Regelsatz behält nur die Übersetzung für die Sprache, die beim Import eingestellt war. Um zu wechseln, importierst du die Datei erneut.

## Einen Regelsatz für ein Spiel auswählen

**Rules** (Regeln) erscheint im Schritt **World** des Einrichtungsassistenten nur, wenn mindestens ein Regelsatz installiert ist, und nur bei einem neuen Spiel. Es ist unabhängig von **Combat preference**: **Rules** legt fest, wie Proben und Bögen funktionieren, und **Combat preference**, wie Kämpfe dargestellt werden.

1. Öffne im Einrichtungsassistenten den Schritt **World**.
2. Behalte unter **Rules** die Option **Marinara's own rules** (die eingebauten d20-Proben und der Bogen mit sechs Attributen) oder wähl einen Regelsatz wie **5e (SRD 5.1)**.
3. Lies die Zusammenfassung. Sie nennt, was der Regelsatz abdeckt, und enthält eine Zeile zu Kämpfen (siehe [Was in Kämpfen passiert](#what-happens-in-battles)).
4. Optional: Schalte **layers** (Ebenen) ein (siehe unten).
5. Prüf im Schritt **Party**, wer mit **Has a sheet** (Bogen vorhanden) und wer mit **Starts on a blank sheet** (beginnt mit leerem Bogen) gekennzeichnet ist. Ein Bogen enthält die Zahlen eines Charakters für diesen Regelsatz, etwa Attributswerte und Trefferpunkte. Ein leerer Bogen nutzt die Standardwerte des Regelsatzes. Du kannst ihn später ausfüllen.

Der Regelsatz wird beim Anlegen des Spiels festgelegt. Du kannst ihn später weder wechseln noch einen hinzufügen.

**Layers** sind benannte Varianten eines Regelsatzes, etwa Low magic oder Hard winter. Sie erscheinen als Schalter unter dem Regelsatz, jeweils mit einer kurzen Beschreibung. Eine Ebene kann:

- die Schwierigkeiten verschärfen,
- eine Auswahl auf dem Bogen einschränken,
- einige vorgefertigte Einträge aus der Auswahl des Bogeneditors ausblenden,
- ändern, was Händler verkaufen und welche Schätze als Beute anfallen,
- dem GM zusätzliche Anweisungen geben, auch für die Welt, die er baut.

Manche Ebenen schließen sich gegenseitig aus, und der Assistent deaktiviert die, die du nicht kombinieren kannst. Sobald das Spiel beginnt, stehen die Ebenen fest. Ein Bogen, der bereits etwas nutzt, das eine Ebene wegnimmt, behält es.

Einen Bogen legst du unter **Stats** im Charakter- oder Persona-Editor an (siehe [Regelsatzbögen](../characters/colors-and-stats.md#ruleset-sheets)). Das Spiel kopiert jeden Bogen, wenn es die Welt generiert, und nichts, was du im Spiel änderst, geht an den Charakter oder die Persona zurück. Ein Mitglied ohne Bogen bekommt einen leeren, auf dem jeder Wert dem Standard des Regelsatzes entspricht. Die Weltgenerierung erfindet nie Werte.

Eine geteilte Setup-Datei speichert, welchen Regelsatz sie verwendet. Importierst du eine Setup-Datei und hast diesen Regelsatz nicht oder nur in einer älteren Version, zeigt der Assistent, welchen Regelsatz die Datei verwendet hat, und das Spiel nutzt Marinaras eigene Regeln, sofern du ihn nicht installierst und auswählst.

<a id="what-happens-in-battles"></a>

## Was in Kämpfen passiert

Was ein Regelsatz im Kampf tut, hängt davon ab, wie er geschrieben wurde. Die Zeile unter dem Regelsatz im Assistenten sagt dir, welche Zeile der Tabelle zutrifft.

| Der Regelsatz | Kämpfe |
| --- | --- |
| Löst seine Kämpfe selbst auf, etwa 5e (SRD 5.1) | Werden nach den eigenen Regeln des Regelsatzes auf seinem eigenen Kampfbildschirm ausgetragen. Siehe [Kämpfe mit einem Regelsatz](fighting-on-a-ruleset.md). |
| Nutzt seinen Charakterbogen in Marinaras Kämpfen | Marinaras eigenes Kampfsystem mit Gesundheit, Zauberplätzen und Fähigkeiten aus dem Bogen (siehe unten). |
| Hat keine Kampfregeln | Marinaras eigenes Kampfsystem, genau wie ohne Regelsatz. Siehe [Kampf](combat.md). |

Steht **Combat preference** (bevorzugte Kampfart) auf **Narrated** (erzählt), gilt nichts davon: Der GM erzählt Kämpfe in der Geschichte. Siehe [Narrated-Kämpfe](combat.md#narrated-battles).

Nutzt ein Regelsatz seinen Charakterbogen in Marinaras Kampfsystem, wird der Bogen dabei so verwendet:

- Jedes Partymitglied beginnt den Kampf mit dem Ressourcenpool und den Zauberplätzen, die der Regelsatz für Kämpfe vorgesehen hat, mit den aktuellen Werten auf seinem Bogen.
- Fähigkeiten, die aus den Katalogen des Regelsatzes gewählt wurden, werden zu Fertigkeiten, wenn Marinaras Kampfsystem sie nutzen kann. Ein Eintrag, der nur etwas außerhalb des Kampfes beschreibt, eine Reaktion oder ein Eintrag, dessen Kosten in Marinaras Kampf nicht bezahlt werden können, bleibt außen vor.
- Trefferpunkte werden als Anteil am Maximum übernommen, nicht als Zahl des Bogens. Ein Charakter mit halber Gesundheit beginnt mit der Hälfte der Lebensleiste des Kampfbildschirms. So gerät ein Charakter mit 9 Gesundheit auf dem Bogen nie in einen Kampf, in dem ein Treffer 12 Schaden macht.
- Endet der Kampf, wird verlorene oder zurückgewonnene Gesundheit auf dieselbe Weise zurückübertragen, und ausgegebene Zauberplätze und Ressourcen werden so zurückgeschrieben, wie sie sind.

Der Rest bleibt unverändert. Die Würfelrechnung ist weiterhin die von Marinara (siehe [So rechnet der Kampf](combat.md#how-combat-math-works)), und Angriffswürfe, Rettungswürfe und Konzentration aus dem Tischrollenspiel werden nicht angewendet. Verlässt du einen Kampf, indem du die Nachricht löschst, in der er begann, wird nichts auf den Bogen zurückgeschrieben.

<a id="checks-on-a-ruleset"></a>

## Proben mit einem Regelsatz

Der GM fordert Proben an wie in jedem Spiel (siehe [Fertigkeitsproben](dice-and-skill-checks.md#skill-checks)), aber der Regelsatz legt fest, wie sie gewürfelt werden.

- Der GM nennt nur die Fertigkeit oder den Rettungswurf und legt eine Schwierigkeit fest. Er bekommt die Schwierigkeitsskala des Regelsatzes mitgeteilt, nicht die eingebaute. Eine Schwierigkeit darf so weit reichen wie diese Skala, auch über die 1 bis 40 von Marinaras eigenen Regeln hinaus. Ein Weg bleibt bei 1 bis 40: der Ersatzweg, der eine Probe würfelt, die in einem gespeicherten Zug noch aussteht.
- Marinara würfelt mit den Würfeln des Regelsatzes und addiert den Modifikator aus dem **Regelsatzbogen** des Charakters: den Attributsmodifikator, wenn die Fertigkeit oder der Rettungswurf ein Attribut nennt, den Bonus für die Ausbildungsstufe (ein Vielfaches eines Übungsbonus, ein fester Wert oder beides) und einen Zusatzbonus auf dem Bogen. Eingebaute Fertigkeitsboni und Attribute werden nicht verwendet.
- Die Ergebnisse folgen dem Regelsatz. Unter 5e (SRD 5.1) hat eine natürliche 20 oder 1 bei Proben und Rettungswürfen keine besondere Wirkung, eine natürliche 20, die die Schwierigkeit verfehlt, scheitert also.
- Fehlt das Paket des Regelsatzes oder ist es älter als das, mit dem das Spiel erstellt wurde, werden Proben ohne Zahlen gespeichert und bleiben ausstehend. Sie werden nie mit den Regeln eines anderen Systems gewürfelt.

Marinara traut keinen Zahlen, die der GM schreibt. Ein Tag, das fertig aussieht, wird neu gewürfelt und ersetzt, wenn sein Modifikator nicht der vom Bogen ist, wenn es eine andere Anzahl oder Größe von Würfeln geworfen hat als der Regelsatz, wenn der gezählte Würfel nicht der ist, den sein Wurfmodus behält, oder wenn es ein natürliches Ergebnis behauptet, das der Regelsatz nicht kennt.

### Was der GM einer Probe hinzufügen kann

| Der GM schreibt | Wirkung |
| --- | --- |
| `who="Name"` | Die Probe nutzt den Bogen dieses Partymitglieds. Ohne diese Angabe würfelt der Spieler. Ein Mitglied ohne Bogen würfelt auf einem leeren. Ein Name, der zu niemandem passt oder den zwei Mitglieder teilen, würfelt ohne Modifikator. Trägt ein Mitglied denselben Namen wie dein eigener Charakter, meint dieser Name trotzdem dich. Marinara verwendet nie den Bogen eines anderen. |
| `with="Ability"` | Würfelt die Fertigkeit oder den Rettungswurf mit einem anderen Attribut. Es zählt nur ein Attribut, das der Regelsatz deklariert. Alles andere wird ignoriert. |
| `difficulty="Hard"` | Nennt statt einer Zahl eine Stufe der Skala. Marinara würfelt gegen die Zahl dieser Stufe, und die gespeicherte Probe zeigt die Zahl. Ein unbekannter Name wird ignoriert. |
| Würfelplatzhalter | Können die Attribute, Fertigkeiten und Rettungswürfe des Regelsatzes nennen, und `PROF` für den Übungsbonus, wenn der Regelsatz einen hat. |

Einen Würfel, den du vor der Probe selbst geworfen hast, nutzt Marinara nur, wenn der Regelsatz einen einzelnen d20 würfelt. Ein Regelsatz mit anderen Würfeln, etwa 2d6 oder einem Pool, ignoriert ihn.

### Wie der Bogen einen Wurf verändert

- **Talismane, die einen Wurf verändern.** Der GM nennt den Talisman an der Probe, und Marinara zieht seine Kosten ab, wendet seine Wirkung an und würfelt. Ein Talisman, den du nicht gewählt hast oder nicht bezahlen kannst, wirkt nicht und kostet nichts.
- **Eine Ressource ausgeben, um einen Wurf zu verbessern.** Der GM gibt die Ausgabe an der Probe an. Marinara zieht die Punkte ab, fügt den damit gekauften Bonus hinzu und würfelt. Enthält der Pool nicht genug Punkte, wird nichts ausgegeben. Das Protokoll zeigt, was tatsächlich bezahlt wurde. Wie viel eine Probe kaufen darf, legt der Regelsatz fest: eine feste Zahl, eine Zahl auf deinem Bogen oder so viel, wie die Probe Würfel hat.
- **Automatische Modifikatoren vom Bogen.** Sagt der Regelsatz, dass eine Zahl auf dem Bogen bei bestimmten Würfen gilt, etwa schweres Gepäck bei jedem Brawn-Wurf, addiert Marinara sie zu jeder Probe, für die sie gilt, und die Würfelkarte nennt, was der Bogen hinzugefügt hat.
- **Fertigkeiten ohne Ausbildung.** Ein Regelsatz kann festlegen, dass eine Probe ohne Ausbildung Würfel oder Punkte kostet, eine Stufe schwerer ist oder gar nicht möglich ist. Eine Probe, die du nicht versuchen kannst, wird nicht gewürfelt, und die Erzählung sagt das. Dein Bogen zeigt für eine solche Fertigkeit keine Zahl, bis du sie erlernst.
- **Wunden.** Hat der Regelsatz eine Wundleiste und sagt, dass ihr Abzug für Würfe gilt, erschweren Verletzungen jede Probe. Unter einem Pool-Regelsatz nimmt der Abzug entsprechend viele Würfel aus dem Pool, aber nie unter den kleinsten Pool, den der Regelsatz erlaubt (bei manchen sind das null Würfel). Unter einem Regelsatz, der Würfel addiert, ist er ein fester Abzug. Die Probe nennt, wie viel angewendet wurde. Siehe [Der Regelsatzbogen](#the-ruleset-sheet).

Der GM hält außerdem Ressourcen, Zustände und Rasten jedes Charakters auf dem Bogen aktuell, und Marinara lehnt eine Änderung ab, die der Bogen nicht erlaubt.

### Regelsätze mit Würfelpools

Manche Systeme zählen erfolgreiche Würfel, statt einen Bonus zu addieren. Die Zahl auf dem Bogen gibt an, wie viele Würfel du wirfst, und du zählst die, die hoch genug ausfallen.

- **Die Zahl auf dem Bogen gibt die Anzahl der Würfel an.** Ein Wert von 3 und ein Beruf mit 2 ergeben fünf Würfel. Der Bogen zeigt „5 dice“ statt „+5“.
- **Die Schwierigkeit ist eine Anzahl von Erfolgen.** Eine schwere Aufgabe verlangt drei Erfolge, nicht eine Summe von 15. Die Skala des Regelsatzes sagt, wie viele jede Stufe braucht.
- **Marinara wirft und zählt.** Der Regelsatz legt fest, welche Augenzahlen zählen, ob eine hohe Augenzahl einen weiteren Würfel wirft oder doppelt zählt, ob niedrige Augenzahlen Erfolge aufheben und was als Patzer oder als herausragender Erfolg gilt. Die Würfelkarte zeigt jeden Würfel, hebt die hervor, die das Ziel erreicht haben, und vergleicht die Anzahl der Erfolge mit der benötigten Zahl. Ein großer Pool wird auf mehrere Zeilen verteilt. Die Karte zeigt keine Summe der Würfel, weil sie bei einer Poolprobe nicht addiert werden.
- **Der GM kann eine einzelne Probe anpassen**, wenn der Regelsatz es erlaubt: ein höheres oder niedrigeres Ziel pro Würfel, Würfel, die je nach Umständen hinzukommen oder wegfallen, und eine niedrigere Augenzahl, ab der Würfel neu geworfen werden oder doppelt zählen. Alles bleibt im Bereich des Regelsatzes. Eine Stufe der Skala kann ihr eigenes Ziel pro Würfel haben. Die Würfelkarte sagt es, wenn eine Probe eine andere als die übliche Augenzahl des Regelsatzes genutzt hat.
- **Würfel können neu geworfen werden**, wenn der Regelsatz eine Regel dafür hat. Der GM nennt sie an der Probe, und die niedrig gefallenen Würfel werden neu geworfen, einmal oder so lange, bis sie höher ausfallen. Du kannst auch eine Ressource ausgeben, um neu zu würfeln. Pro Wurf gilt nur eine Regel zum Neuwürfeln. Treffen zwei Regeln zu, verwendet Marinara die, bei der mehr Würfel neu geworfen werden.
- **Zwei Attribute können zusammen gewürfelt werden**, wenn der Regelsatz es vorsieht: Zwei Werte werden als ein Pool geworfen.
- **Auch eine erfolgreiche Probe kann einen Patzer enthalten.** Manche Regelsätze zählen einen Patzer, wenn mindestens die Hälfte der Würfel niedrige Augenzahlen zeigt. In diesem Fall behält eine Probe mit genügend Erfolgen ihr Ergebnis, und die Karte ergänzt, dass etwas schiefgegangen ist. Ganz ohne Erfolge ist es ein kritischer Fehlschlag.
- **Der GM liefert nie die Zahlen.** Ein Poolergebnis, das in der Erzählung steht, wird durch Marinaras eigenen Wurf ersetzt. Vorteil und ein vorab geworfener Würfel gelten nicht.
- **Dem GM einen Würfel jeder Größe zu zeigen, gilt hier nicht.** Die Würfel, die der GM sieht, sind zwanzigseitig. Eine Poolprobe wird blind gewürfelt und wie jeder blinde Wurf erzählt.

### Weitere Würfelarten eines Regelsatzes

Marinara wirft weiterhin die Würfel, und die Würfelkarte folgt dem Regelsatz:

- **Die höchsten Würfel behalten.** Wirf mehrere Würfel und lies den höchsten, die zwei oder die drei höchsten ab.
- **Gegen deinen Bogen würfeln.** Würfle gleich oder unter einer Zahl auf deinem Bogen, etwa einem Fertigkeitswert in Prozent.
- **Würfel mit eigenen Seiten.** Seiten können etwas anderes wert sein als ihre Zahl, etwa Minus, leer und Plus, oder Symbole tragen, etwa Erfolg, Vorteil und ihre Gegenteile.
- **Ergebnisse in Bereichen.** Eine Probe kann in einem Bereich landen, etwa einem kritischen Erfolg oder einem Erfolg mit Preis, statt einfach zu gelingen oder zu scheitern. Die Karte nennt den Bereich, und der GM erzählt ihn.
- **Einige Proben anders gewürfelt.** Ein Regelsatz kann die meisten Proben auf eine Art würfeln und einige nennen, die anders gewürfelt werden.

<a id="the-ruleset-sheet"></a>

## Der Regelsatzbogen

In einem Spiel mit Regelsatz beginnt jeder Charakterbogen mit einem Block **Ruleset sheet** (Regelsatzbogen). Sein Aufbau kommt aus dem Regelsatz, deshalb sieht ein 5e-Bogen anders aus als der Bogen eines anderen Systems. Ein Spiel ohne Regelsatz hat keinen solchen Block. Siehe auch [Character profiles](party-and-npcs.md#character-profiles).

| Teil | So funktioniert es |
| --- | --- |
| **Resources** (Ressourcen) | Trefferpunkte, Zauberplätze oder eine Klassenressource zeigen, was vom Maximum übrig ist. Nutze die Schaltflächen Minus und Plus oder gib eine Zahl ein. Eine Ressource mit temporärem Puffer zeigt außerdem **Temp**. |
| **Tracks** (Leisten) | Etwa für Erschöpfung. Du kannst jede Leiste innerhalb ihres Bereichs erhöhen und senken. |
| **Notes** (Notizen) | Kurze Textfelder, etwa dafür, worauf sich ein Charakter gerade konzentriert. |
| **Conditions** (Zustände) | Die Zustände, die der Charakter gerade hat. Such im Suchfeld nach einem weiteren, um ihn hinzuzufügen, und klick auf das X an einem Zustand, um ihn zu entfernen. |
| **States** (Live-Zustände) | Eine Gestalt oder Haltung: jeweils ein Wert aus einer Liste. Ein Live-Zustand kann Zahlen ändern, die auf ihn folgen, etwa Würfel, die Würfen hinzugefügt werden, und eine Rast kann ihn zurücksetzen. |
| **Rastschaltflächen** | Wenden eine der Rasten des Regelsatzes an. Was eine Rast wiederherstellt, legt der Regelsatz fest. Sie kann auch Ladungen von Gegenständen zurückbringen, etwa die eines Zauberstabs, und die Zeile unter den Schaltflächen nennt, was zurückgekommen ist. Unter 5e (SRD 5.1) stellt eine lange Rast Trefferpunkte und Zauberplätze wieder her und bringt die Hälfte der Trefferwürfel zurück, mindestens einen. |
| Zusammenfassung des Aufbaus | Attributsmodifikatoren, ausgebildete Fertigkeiten und Rettungswürfe sowie Werte, die der Regelsatz auswählt, etwa die Rüstungsklasse. |

**Wound tracks** (Wundleisten) sind eine Reihe von Kästchen statt einer Zahl, für Systeme, die Wunden markieren, statt Trefferpunkte zu zählen. Jedes Kästchen nennt eine Verletzungsstufe und zeigt den Abzug, der auf dieser Stufe für deine Würfe gilt.

1. Hat der Regelsatz mehr als eine Schadensart, wähle zuerst die Art.
2. Klick auf **Mark** (markieren) oder **Eine Markierung löschen**. Du kannst auch auf das nächste leere Kästchen klicken, um eine Markierung hinzuzufügen, oder auf das letzte markierte, um eine zu entfernen. Andere Kästchen reagieren nicht auf Klicks.

Eine schwerere Markierung belegt das höhere Kästchen und schiebt leichtere nach unten. Die Zeile unter der Leiste zeigt den aktuell geltenden Abzug und den Schaden, der nicht auf die Leiste passte. Manche Regelsätze nummerieren ihre Kästchen, statt sie zu benennen, und die Anzahl der Kästchen kann einem deiner Werte entsprechen. Manche Regelsätze setzen jede Markierung in das Kästchen, auf das der Schaden zielt. Bei diesen Regelsätzen kannst du auf jedes freie Kästchen klicken. **Eine Markierung löschen** entfernt die leichteste Markierung auf dem höchsten Kästchen, und eine volle Leiste lehnt eine neue Markierung ab, statt eine bestehende zu verstärken. Ein Regelsatz kann Kästchen aus einer Liste auf deinem Bogen hinzufügen und eine Rast oder Heilung nur eine Schadensart entfernen lassen.

### Wie der GM den Bogen ändert

Der GM hält den Bogen beim Erzählen aktuell. Wenn ein Charakter eine Ressource ausgibt, Schaden nimmt, geheilt wird, einen Zustand bekommt oder verliert, einen Live-Zustand wechselt oder rastet, trägt der GM die Änderung ein, und Marinara prüft die Änderung anhand des Bogens. Eine unmögliche Änderung, etwa ein Zauber ohne freien Zauberplatz, wird abgelehnt. Nichts ändert sich, und ein Hinweis sagt es dir.

Setzt ein Charakter etwas ein, das aus den Katalogen des Regelsatzes gewählt wurde, etwa einen Zauber oder ein Klassenmerkmal, nennt der GM es, und Marinara bezahlt den ganzen Preis: was der Regelsatz als Kosten angibt, plus eine Nutzung jedes Zählers, der dazugehört. Ein Zauber, der einen Zauberplatz kostet, wird von der Platzstufe bezahlt, die der Regelsatz nennt, und der GM kann eine höhere verlangen. Marinara steigt nie von selbst auf einen höheren Platz. Lässt sich ein Teil des Preises nicht bezahlen, wird das Ganze abgelehnt, und nichts wird ausgegeben. Kostet etwas nichts, etwa ein Zaubertrick, erzählt der GM es nur.

Manche Zahlen auf dem Bogen gehören dem Regelsatz: Eine Klassenressource, deren Maximum deiner Stufe folgt, oder Nutzungen, die einem Attributswert folgen, legt der Regelsatz fest und hält sie richtig, wenn du den Bogen bearbeitest. Ein Regelsatz kann außerdem eine Zahl aus dem aktuellen Stand einer Ressource oder Leiste errechnen, für jeden Wert eines Live-Zustands eine Zahl angeben, eine Spalte einer Liste aufsummieren (etwa das Gewicht der eingepackten Ausrüstung) oder eine Fertigkeit auf so eine Zahl begrenzen, sodass eine Fertigkeit schrumpfen kann, solange eine Ressource niedrig ist. Der Bogen des Spiels zeigt diese aktuellen Werte, und eine Probe oder ein Kampf nutzt den Wert des jeweiligen Moments. Der Bogeneditor auf einer Charakterkarte ist mit keinem Spiel verbunden und zeigt deshalb die Werte zu Spielbeginn.

Live-Werte gehören zu der Nachricht, in der sie entstanden sind. Wechselst du per Swipe (alternative Antwort) zu einer anderen Version eines Zuges oder generierst ihn neu, kehrt der Bogen auf den Stand vor diesem Zug zurück, damit nichts doppelt ausgegeben wird.

<a id="edit-the-ruleset-sheet"></a>

### Den Regelsatzbogen bearbeiten

Hier änderst du den Charakteraufbau selbst, etwa nach einem Stufenaufstieg.

1. Öffne den Bogen des Charakters und klick auf **Edit ruleset sheet** (Regelsatzbogen bearbeiten).
2. Ändere Werte, Felder, Listen wie Zauber sowie die Ausbildung in Fertigkeiten und Rettungswürfen. Berechnete Werte aktualisieren sich beim Tippen. Hat der Regelsatz einen Schritt-für-Schritt-Assistenten, wähl **Guided** (geführt), um jede Entscheidung Schritt für Schritt zu treffen (Werte, Fertigkeiten, Startausrüstung), oder **All fields** (alle Felder), um alles auf einmal zu sehen.
3. Klick auf **Save sheet** (Bogen speichern).

Es ist derselbe Editor wie auf der Charakterkarte. Zeilen lassen sich aus den Katalogen des Regelsatzes hinzufügen, Zellen, die der Regelsatz steuert, werden angezeigt, lassen sich aber nicht bearbeiten, und eine Liste, deren Regelsatztext sich geändert hat, bietet **Review** (prüfen) an. Speichern ändert nur die Kopie in diesem Spiel. Der Bogen, der am Charakter oder an der Persona gespeichert ist, wird von einem Spiel nie verändert.

Die separate Schaltfläche **Edit card** (Karte bearbeiten) bearbeitet den allgemeinen Bogen (Klasse, Fähigkeiten, Stärken) und lässt den Regelsatzbogen in Ruhe. Siehe [Einen Bogen von Hand bearbeiten](party-and-npcs.md#edit-a-sheet-by-hand).

Wenn es nicht funktioniert hat und das Paket des Regelsatzes entfernt wurde oder älter ist als das, mit dem das Spiel erstellt wurde, zeigt der Block stattdessen einen Hinweis. Proben lassen sich erst wieder würfeln, wenn das Paket erneut installiert ist.

## Der Party-Bogen und Fortschrittsuhren

Manche Regelsätze führen einen Bogen für die ganze Party, etwa für eine Crew oder eine Kompanie. Er erscheint auf dem Spielbildschirm nahe der Karte, unter dem Namen, den der Regelsatz ihm gibt. Klick auf den Namen, um ihn zu öffnen. Der GM hält ihn aktuell wie die Bögen der einzelnen Charaktere, und wo der Regelsatz es erlaubt, kannst du ihn auch selbst bearbeiten. Hat jemand anderes den Party-Bogen gespeichert, während du ihn bearbeitet hast, siehst du dessen Fassung. **Save** (Speichern) ersetzt sie durch deine, **Cancel** (Abbrechen) behält die andere.

Ein Regelsatz kann außerdem **Progress clocks** (Fortschrittsuhren) nutzen: Kreise, die in Segmente geteilt sind und die der GM füllt, während sich etwas aufbaut, etwa ein Alarm, der ausgelöst wird. Sie erscheinen nahe der Karte, jeweils mit der Zahl der gefüllten Segmente, und zeigen **Done** (fertig), sobald sie voll sind.

<a id="make-your-own-ruleset"></a>

## Einen eigenen Regelsatz erstellen

Mit dem Regelsatz-Baukasten erstellst du über ein Formular einen kleinen Regelsatz: wie Proben gewürfelt werden, was auf dem Bogen steht und welche Anweisungen der Erzähler oder GM erhält. Nutze ihn für ein System, das Marinara noch nicht hat. Ein selbst erstellter Regelsatz funktioniert wie ein installierter, in Roleplay und in Game mode: Er erscheint bei neuen Spielen in der Auswahl **Regeln** des Einrichtungsassistenten.

Du öffnest den Editor im Abschnitt **Chat-Einstellungen → Regelsatz** eines Roleplay-Chats. Räume im Mehrspielermodus haben diesen Abschnitt nicht.

Bevor du anfängst: Schalte **Import eigener Agenten erlauben** ein (**Einstellungen → Erweitert → Gefahrenzone**), denn der Editor speichert den Regelsatz auf dieselbe Weise wie ein Import.

1. Öffne einen Roleplay-Chat, dann **Chat-Einstellungen → Regelsatz**, und klick auf **Neuer Regelsatz…**.
2. Gib unter **Name** einen Namen ein.
3. Wähl unter **Dice** (Würfel), wie Proben gewürfelt werden (siehe die Tabelle unten). Die Auswahl trägt einen Grundstock an Attributen, Ressourcen und Leisten ein, den du ändern kannst.
4. Ändere **Difficulties** (Schwierigkeiten), **Stats** (Attribute), **Skills** (Fertigkeiten) und den Rest des Formulars. Die meisten Abschnitte haben eine kurze Erklärung unter ihrer Überschrift.
5. Klick auf **Create ruleset** (Regelsatz erstellen).

Marinara speichert den Regelsatz. In einem Chat ohne Regelsatz schaltet es den neuen außerdem ein. Ein Chat, der schon einen Regelsatz hat, behält ihn und seine Bögen. Um zu wechseln, wähl den neuen Regelsatz in der Liste.

Wenn ein installierter Regelsatz schon so würfelt, wie du es gewählt hast, nennt der Abschnitt **Dice** ihn. Jeder Regelsatz fügt jedem Charakter einen eigenen Bogen hinzu. Willst du einen Bogen pro Charakter behalten, spiel oder bearbeite deshalb diesen Regelsatz, statt einen weiteren zu erstellen.

| Würfel | So wird eine Probe gewürfelt |
| --- | --- |
| **d20 + modifier** (d20 + Modifikator) | Ein d20 plus Attribut und Fertigkeit, gegen einen Schwierigkeitswert. |
| **2d6 bands** (2d6 mit Ergebnisbereichen) | 2d6 plus das Attribut: 10 oder mehr ist ein starker Treffer, 7 bis 9 ein schwacher Treffer, 6 oder weniger ein Fehlschlag. |
| **Dice pool** (Würfelpool) | Ein Würfel pro Punkt in Attribut und Fertigkeit. Jeder Würfel, der den Zielwert erreicht, zählt. Du wählst d6 oder d10 und den Zielwert. |
| **Highest d6** (höchster d6) | Ein d6 pro Punkt, der höchste wird behalten: Eine 6 ist ein voller Erfolg, eine 4 oder 5 ein Teilerfolg, zweimal die 6 ein kritischer Erfolg. |
| **Percentile** (Prozentwurf) | Ein d100. Die Probe gelingt bei einem Ergebnis gleich dem Wert der Fertigkeit oder darunter. |
| **Hope and Fear** (Hoffnung und Furcht) | Zwei d12 plus das Attribut. Der höhere Würfel sagt, ob das Ergebnis mit Hoffnung oder mit Furcht einhergeht. |
| **No dice** (keine Würfel) | Es wird nichts geworfen. Attribut und Fertigkeit werden addiert und mit der Schwierigkeit verglichen. |

<a id="change-a-ruleset-you-made"></a>

### Einen selbst erstellten Regelsatz ändern

1. Schalte den Regelsatz für einen Roleplay-Chat ein.
2. Klick in **Chat settings → Ruleset** auf **Edit ruleset** (Regelsatz bearbeiten).
3. Nimm deine Änderungen vor und klick auf **Save new version** (neue Version speichern).

Der Chat wechselt zur neuen Version und behält jeden Bogen. Benennst du ein Attribut, eine Fertigkeit, eine Ressource oder eine Listenspalte um, bleibt erhalten, was jeder Charakter darin stehen hat. Ein anderer Chat mit demselben Regelsatz wechselt zur neuen Version, wenn du in diesem Chat auf **Add missing sheets** klickst. Ein Game-Mode-Spiel behält seine Version, bis du in seinem **Journal** auf **Dieses Spiel aktualisieren** klickst.

**Edit ruleset** erscheint bei einem Regelsatz, den du erstellt oder aus einer Datei importiert hast, wenn das Formular ihn vollständig abbilden kann: einer, den der Baukasten erstellt hat, oder eine von Hand geschriebene Datei, die nur nutzt, was das Formular zeigt. Bei einem Regelsatz aus einem Paket oder einem Repository fehlt die Schaltfläche. Der Baukasten öffnet nie einen Regelsatz, der etwas enthält, das das Formular nicht anzeigen kann, etwa Kampfregeln oder Kommentare. Beim Speichern können diese Teile deshalb nicht gelöscht werden. **Edit ruleset** erscheint außerdem nur in einem Chat, der nach der neuesten Version spielt. Klick in einem Chat mit einer älteren Version zuerst auf **Add missing sheets**.

<a id="lay-out-the-sheet"></a>

### Den Bogen gestalten

| Im Formular | Auf dem Bogen |
| --- | --- |
| Die Reihenfolge der Zeilen | Attribute, Fertigkeiten, Ressourcen, Leisten, Felder und Listen-Tabs erscheinen in der Reihenfolge des Formulars. Zieh eine Zeile an ihrem Griff, um sie zu verschieben, oder fokussiere den Griff und drück die Pfeiltasten nach oben und unten. |
| Die **Group** (Gruppe) eines Attributs oder einer Fertigkeit | Attribute oder Fertigkeiten mit derselben Gruppe stehen unter einer gemeinsamen Überschrift. |
| **Skill ranks** (Fertigkeitsränge) | Die Ränge, die du für jede Fertigkeit auf dem Bogen festlegst, jeweils mit dem, was sie hinzufügen: zur Summe bei einem d20- oder 2d6-Wurf, Würfel bei einem Pool, Punkte bei einem Prozentwurf. |
| **Show ranks on the sheet as** (Ränge auf dem Bogen anzeigen als) | Was der Bogen neben jeder ausgebildeten Fertigkeit und jedem Rettungswurf zeigt: **Check value (+2)** für den Probenwert, den **Rank name** (Rangname), **Dots (●●○)** für Punkte, **Roman numerals (II)** für römische Zahlen oder die **Rank number (2)** für die Rangnummer. Proben und die Kopie des Bogens, die der Erzähler bekommt, bleiben gleich. |
| **Practice meter** (Übungsanzeige) | Jede ausgebildete Fertigkeit zeigt, wie weit sie auf dem Weg zu ihrem nächsten Rang ist, von 0 bis 99 %. Übung in der Geschichte lässt die Anzeige steigen, und ein Rangaufstieg setzt sie zurück. Du kannst sie auf dem Bogen korrigieren. Hak unter **No meter for:** (keine Anzeige für) eine Gruppe an, um ihre Fertigkeiten auszunehmen. |
| **Number** (Zahl), **Bar** (Balken) oder **Dots** (Punkte) bei einer Ressource oder Leiste | Nur die Zahl, ein Füllbalken daneben oder eine Reihe von Punkten, bis zum Wert gefüllt, ein Punkt pro Wertpunkt. Mehr als 20 Punkte werden als Balken angezeigt. |
| **Lists** (Listen) | Jede Liste bekommt einen eigenen Tab, benannt nach der Liste, sofern du keinen anderen Tab-Namen eingibst. Listen mit demselben Tab-Namen teilen sich einen Tab. |
| Die Spalten einer Liste | Jede Zeile hat einen Namen und dazu deine Spalten: **Text**, **Number** oder **Checkbox** (Kontrollkästchen). Die erste Spalte mit Kontrollkästchen erscheint als Häkchen neben jedem Namen. |

<a id="tell-the-narrator-about-your-rules"></a>

### Dem Erzähler deine Regeln erklären

Der Abschnitt **Prompts** enthält die Anweisungen zu deinem Regelsatz, die der Erzähler oder der GM eines Spiels erhält. **Proben** und **Bögen aktuell halten** zeigen einen Standardtext; lass das jeweilige Feld leer, um ihn zu verwenden. Zeilenumbrüche werden zu Leerzeichen. Namen und Prompts dürfen keine eckigen Klammern oder doppelten geschweiften Klammern enthalten, weil die Tags und Makros des Erzählers sie verwenden.

| Feld | Wofür es da ist |
| --- | --- |
| **Checks** | Wann eine Probe angefordert wird und wie Fertigkeit und Schwierigkeit gewählt werden. |
| **Keeping the sheets** | Wie sich die Bögen im Spiel ändern. |
| **Rules reference** (Regelreferenz) | Hausregeln und alles andere, was der Erzähler immer vor sich haben soll. |
| **World (Game mode)** | Wird einmal gelesen, wenn ein Spiel in Game mode mit dem Regelsatz angelegt wird, damit seine Welt zu den Regeln passt. |

## Verwandte Anleitungen

- [Game mode: Kämpfe mit einem Regelsatz](fighting-on-a-ruleset.md)
- [Game mode: Würfel und Fertigkeitsproben](dice-and-skill-checks.md)
- [Game mode: Party und NPCs](party-and-npcs.md)
- [Charakterfarben und Roleplay-Werte: Regelsatzbögen](../characters/colors-and-stats.md#ruleset-sheets)
- [Regelsätze für Game mode schreiben](../extending/writing-rulesets.md)
