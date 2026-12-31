# Kämpfe im Regelsatz

Diese Seite hilft dir zu entscheiden, wie dein Regelsatz an einem Kampf beteiligt ist: Der `battle`-Block lässt Marinaras Kampfsystem Werte vom Charakterbogen verwenden, und der `combat`-Block löst den gesamten Kampf nach den eigenen Regeln des Regelsatzes auf, mit dessen Bestiarium, Brett, Reaktionen und vergleichenden Proben. Sie richtet sich an Regelsatz-Autoren. Bevor du anfängst, lies [Regelsätze für Game mode schreiben](writing-rulesets.md).

Wenn dein Regelsatz etwas braucht, das die Engine noch nicht kann, [öffne ein Issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) im Repository von Marinara Engine und beschreibe, was deine Regeln brauchen.

Abschnitte auf dieser Seite:

- [Kämpfe: Den Bogen Marinaras Kampfsystem bereitstellen](#battles-lending-the-sheet-to-marinaras-combat)
  - [Was ein Kampf vom Bogen liest und zurückschreibt](#what-a-battle-reads-from-the-sheet-and-writes-back)
  - [Wie aus einem Eintrag eine Fertigkeit wird](#how-an-entry-becomes-a-skill)
- [Kampfregeln: Ein Kampf, den deine eigenen Regeln auflösen](#combat-a-fight-your-own-rules-resolve)
  - [Was der Server im Kampf mit deinem Block macht](#what-a-fight-does-with-your-block-on-the-server)
  - [Auf dem Bildschirm](#on-screen)
- [Alle Schlüssel](#every-key)
  - [Aktionen und Zustände](#actions-and-conditions)
  - [Schaden und Zahlen, die ein Zustand verändert](#damage-and-numbers-a-condition-changes)
  - [Stufen, die als Zustände zählen](#levels-that-count-as-conditions)
  - [Vergleichende Proben, Sterben, Schaden und Bedrohung](#contests-dying-damage-and-threat)
  - [Schlüssel, die an anderer Stelle erklärt werden](#keys-explained-elsewhere)
- [Angriffe und Schaden](#attacks-and-damage)
  - [Was ein Kampf aus `mechanics` liest](#what-a-fight-reads-from-mechanics)
- [Wie Würfe aufgelöst werden](#how-rolls-are-resolved)
  - [Vier Erfolgsgrade](#four-degrees-of-success)
  - [Ein Kampf mit Würfelpools: `dice-pool`](#a-fight-thrown-in-pools-dice-pool)
  - [Ein Kampf mit Symbolwürfeln: `symbol-pool`](#a-fight-thrown-in-symbol-dice-symbol-pool)
- [Rettungswürfe, Zustände und Sterben](#saves-conditions-and-dying)
  - [Rettungswürfe gegen Zustände, Schaden oder Magie](#saves-against-conditions-damage-or-magic)
  - [Zustände mit einem Wert](#conditions-with-a-value)
  - [Sterben als ein Zähler](#dying-as-one-counter)
- [Züge, Aktionen und vergleichende Proben](#turns-actions-and-contests)
  - [Spätere Angriffe und Aktionen, die mehr kosten](#later-attacks-and-actions-that-cost-more)
  - [Vergleichende Proben: Packen, Stoßen, Losreißen](#contests-grabbing-shoving-breaking-free)
- [Kreaturen und Gegner](#creatures-and-opponents)
  - [Kreaturen: Ein Bestiarium für Kämpfe](#creatures-a-bestiary-a-fight-reads)
- [Positionen: Ein Kampf auf einem Brett](#positions-a-fight-on-a-board)
  - [Bewegung und Gehen, das eine Aktion kostet](#movement-and-walking-that-costs-an-action)
  - [Andere Arten der Bewegung und Fliegen](#other-ways-of-moving-and-flying)
  - [Nahkampfreichweite, Fernkampfreichweite und Flächen](#reach-range-and-areas)
  - [Sichtlinie, Deckung und Höhe](#line-of-sight-cover-and-height)
  - [Angriffe auf jemanden, der weggeht](#strikes-at-somebody-walking-away)
  - [Was ein Gegner auf dem Brett macht](#what-an-opponent-does-with-a-board)
- [Fenster: Den Kampf für eine Entscheidung anhalten](#windows-holding-the-fight-open)
  - [Angeben, auf welchen Moment ein Eintrag wartet](#saying-which-moment-an-entry-waits-for)
  - [Auf einen bestimmten Zauber oder nur bestimmte Schläge antworten](#answering-one-spell-or-only-some-blows)
  - [Stürze, Verbündete, Ziele und Zuganfänge](#falls-allies-targets-and-turn-starts)
- [Noch nicht umgesetzt](#not-yet)

<a id="battles-lending-the-sheet-to-marinaras-combat"></a>
## Kämpfe: Den Bogen Marinaras Kampfsystem bereitstellen

Standardmäßig liest ein Kampf den Charakterbogen nicht. Er erstellt seine Kämpfer wie bisher, und die Trefferpunkte auf dem Bogen eines Charakters ändern sich durch den Kampf nicht.

Ein optionaler `battle`-Block ändert das: Der Kampf liest die Zahlen vom Bogen und schreibt das Kampfergebnis auf den Bogen zurück. **Dadurch folgt der Kampf nicht deinen Regeln.** Würfelberechnung, Treffer und Schadenshöhe bestimmt weiterhin Marinara. Deshalb wird Gesundheit als Anteil des Maximums übertragen, nicht als deine eigene Zahl. Ein auf dem Bogen halb gesunder Charakter beginnt den Kampf mit der Hälfte der von Marinara erzeugten Gesundheitsleiste. Dein Gesundheitspool von 9 Punkten wird nie direkt in einen Kampf übernommen, in dem ein Treffer 12 Schaden verursacht.

```json
"battle": {
  "health": { "pool": "grit" },
  "energy": { "pool": "luck" },
  "skills": [{ "list": "knacks" }]
}
```

- `health`: Erforderlich. Der laufende Pool für die Trefferpunkte des Charakters im Kampf. Er muss zu `sheet.live.pools` gehören und darf keine Liste mit Pool-Zeilen sein. Eine Gesundheitsleiste schreibst du als `{ "track": "harm" }`, wie im Block `combat`.
- `energy`: Optional. Ein vom Kampf verbrauchbarer laufender Pool, der zur MP-Leiste wird. Er muss sich von `health` unterscheiden, weil der Kampf keine Trefferpunkte für Fertigkeiten ausgeben kann.
- `slots`: Optional. Laufende Pools, aus denen ein Kampf jeweils einen Platz verbraucht, mit einer `level`-Angabe von 1 bis 9: `[{ "pool": "slots_1", "level": 1 }]`. Jede Stufe und jeder Pool dürfen nur einmal vorkommen.
- `skills`: Optional, höchstens acht. Die Bogenlisten, deren Zeilen zu Kampffertigkeiten werden. Es zählen nur Zeilen aus einem deiner Kataloge und nur dann, wenn ihr ursprünglicher Eintrag einen `mechanics`-Block hat. Eine von Hand eingegebene Zeile beschreibt keine Wirkung in Zahlen. `onlyWhen` nennt eine gesetzte boolesche Spalte, etwa für einen vorbereiteten Zauber. `alwaysWhen` nennt eine Spalte samt Wert, die eine Zeile trotzdem zulassen, etwa Zauber, die ohne Vorbereitung gewirkt werden. `alwaysWhen` ist eine Ausnahme zu `onlyWhen` und wird abgelehnt, wenn `onlyWhen` fehlt.

<a id="what-a-battle-reads-from-the-sheet-and-writes-back"></a>
<a id="what-is-carried-in-and-what-is-carried-out"></a>
### Was ein Kampf vom Bogen liest und zurückschreibt

**Hinein**, für jedes Gruppenmitglied mit im Spiel vorhandenem Bogen: Der Anteil des Gesundheitspools an seinem Maximum bestimmt die Füllung der Gesundheitsleiste zu Kampfbeginn. Der Energiepool wird zu MP, jeder Platzpool zu den Plätzen seiner Stufe und die markierten Zeilen zu Fertigkeiten. Maximale Trefferpunkte, Angriff, Verteidigung, Geschwindigkeit und Stufe bleiben Marinaras eigene Zahlen. Ein Charakter mit 0 im Gesundheitspool beginnt den Kampf am Boden. Ein Charakter über null beginnt nie mit weniger als einem Trefferpunkt, damit ein kleiner Anteil niemanden durch Rundung außer Gefecht setzt.

**Heraus**, sobald der Kampf endet: Der verbliebene Anteil der Gesundheitsleiste wird auf die eigene Skala des Gesundheitspools zurückgerechnet. Die Differenz zum Kampfbeginn wird als Schaden oder Heilung angewendet. Energie und Plätze sind Anzahlen statt Anteile und werden unverändert zurückgeschrieben. Alles folgt denselben Regeln wie die Schaltflächen des Bogens. Eine vom Bogen abgelehnte Änderung wird übersprungen und gemeldet, nicht erzwungen. Hat ein Kampf die Trefferpunkte eines Kämpfers nicht verändert, schreibt er überhaupt keine Gesundheitsänderung. Die beiden Umrechnungen können deshalb nicht von selbst einen Bogen verändern.

**In keiner Richtung**: Angriffswürfe, Rettungswürfe, Konzentration und die Zusatzwirkung höherer Kosten. Der `mechanics`-Block kann diese Angaben für ein Kampfsystem deklarieren, das sie liest. Ein `battle`-Block wendet sie nicht an, und dein Regelsatz sollte das auch nicht behaupten.

Ein abgebrochener Kampf schreibt nichts zurück. Löschst du die Nachricht, in der er begonnen hat, oder erreicht der Kampf sein Ende nicht, ändert sich der Bogen nicht.

<a id="how-an-entry-becomes-a-skill"></a>
### Wie aus einem Eintrag eine Fertigkeit wird

Der `mechanics`-Block eines Katalogeintrags wird so gelesen:

- `kind` wird zum Typ der Fertigkeit. `utility`- und `rider`-Einträge und alles mit `reaction` entfallen, weil Marinaras Kampfsystem sie nicht unterstützt.
- `amount` bestimmt die Stärke als Multiplikator des eigenen Angriffs des Kämpfers, nicht als Schadenszahl. Größere Würfel ergeben niemals eine schwächere Fertigkeit. Der Multiplikator bleibt im Bereich, den bereits generierte Fertigkeiten verwenden.
- `range` und `area.size` werden durch `units.distance.perCell` des Katalogs geteilt, um Rasterzellen zu erhalten. Sie werden nie auf null abgerundet. Eine Explosion verwendet ihren Radius, ein Kegel oder eine `box` die halbe Größe, eine Linie oder eine `wall` eine Zelle. Ein `attack` oder `debuff` mit Fläche trifft alle abgedeckten Gegner, ein `heal` oder `buff` mit Fläche hat weiterhin ein einziges Ziel, und `friendlyFire` wird beachtet.
- `damageType` wird zum Element der Fertigkeit. `targets` wird nicht übertragen: Marinaras Kampfsystem entscheidet anhand des Fertigkeitstyps, auf wen Heilung, Verstärkung oder Angriff zielen dürfen.
- `cost` auf dem Energiepool wird zu MP-Kosten; mehrere Energiekosten werden addiert. `cost` von genau einem Zauberplatz verbraucht einen Platz dieser Stufe. Marinaras Kampfsystem berechnet eine Energiemenge oder einen Platz, nie beides. Einträge mit Kosten von zwei Plätzen, Plätzen zweier Stufen oder einem Platz plus Energie werden deshalb im Kampf ausgelassen. Dasselbe gilt für Kosten auf anderen Pools, etwa Trefferpunkten oder Klassenressourcen, weil die Engine sie sonst kostenlos gewähren würde.
- `buff` oder `debuff` wird zu Marinaras eigener Verstärkung oder Schwächung. Andere im Eintragstext versprochene Wirkungen, etwa das Entfernen eines Zustands auf dem Bogen, werden im Kampf nicht angewendet. Lass `mechanics` bei Einträgen weg, deren Wirkung nur außerhalb eines Kampfes sinnvoll ist.

`coverage.combat` bleibt davon getrennt und behält seine Bedeutung: Setze es nur, wenn Kämpfe deinen Systemregeln folgen.

<a id="combat-a-fight-your-own-rules-resolve"></a>
## Kampfregeln: Ein Kampf, den deine eigenen Regeln auflösen

Der obige `battle`-Block stellt einem Kampf die Zahlen des Bogens bereit, während Marinara weiter rechnet. Der optionale `combat`-Block beschreibt dagegen, wie deine Regeln einen Kampf AUFLÖSEN. Er legt die Parameter einer von der Engine bereitgestellten Kampfart fest, genauso wie `resolution` die Parameter einer Probenart festlegt. Die Namen darin wählst du selbst. Es gibt drei Kampfarten: `attack-vs-defense`, bei der Würfel addiert und mit einer Zahl verglichen werden, `dice-pool`, bei der ein Kampf die eigenen Pools deines `dice-pool`-Regelsatzes wirft und Erfolge zählt (siehe unten „Ein Kampf mit Würfelpools“), und `symbol-pool`, bei der ein Kampf die Erzählwürfel deines `symbol-pool`-Regelsatzes wirft und die verbleibenden Symbole ausgibt (siehe unten „Ein Kampf mit Symbolwürfeln“).

**Ein Spiel mit einem Regelsatz, der `combat` deklariert, kämpft nach deinem Block.** Die Werte der Gruppe kommen von ihren eigenen Bögen, die Gegner aus deinem Bestiarium oder deiner Bedrohungsskala. Jeder Zug wird mit deinen Würfeln aufgelöst. Alles, was ein Charakter verbraucht oder verliert, wird unmittelbar auf seinen Bogen zurückgeschrieben; das Schließen des Tabs mitten im Kampf verliert also nichts. Der Kampfbildschirm verwendet deine Bezeichnungen: Das Menü listet deine Angriffe und Fähigkeiten auf, und der Bildschirm zeigt deine Budgets, deine Zustände und ein Protokoll mit der tatsächlichen Rechnung. Noch nicht unterstützte Funktionen stehen unter „Noch nicht umgesetzt“.

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "grit" },
  "defense": { "derived": "guard" },
  "initiative": { "dice": { "count": 2, "sides": 6 }, "modifier": { "abilityMod": "wits" } },
  "attackRoll": { "dice": { "count": 2, "sides": 6 } },
  "economy": { "budgets": [{ "id": "act", "label": "Action", "per": "turn", "count": 1 }] },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act" }],
  "standard": ["dodge", "help"],
  "conditions": [
    { "condition": "shaken", "effects": ["own-attacks-disadvantage", "ends-on-damage"] },
    { "condition": "pinned", "effects": ["cannot-act", "speed-zero"] }
  ]
}
```

Das ist eine gekürzte Kopie des Ember-Roads-Blocks: Die vollständige Fassung in [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) enthält außerdem `distance`, Bewegung, Reichweite, einen `wounded`-Zustand, Stufen, Proben, vergleichende Proben und eine Bedrohungsskala. Die 5e-Testkopie der Engine verwendet dieselben Schlüssel für ein d20-System:

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "hp" },
  "defense": { "field": "ac" },
  "initiative": { "dice": { "count": 1, "sides": 20 }, "modifier": { "derived": "initiative" } },
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "advantage": true,
    "naturals": { "max": "critical", "min": "miss" },
    "critical": "double-dice"
  },
  "economy": {
    "budgets": [
      { "id": "action", "label": "Action", "per": "turn", "count": 1 },
      { "id": "bonus", "label": "Bonus action", "per": "turn", "count": 1 },
      { "id": "reaction", "label": "Reaction", "per": "turn", "count": 1 }
    ],
    "movement": { "field": "speed" }
  },
  "abilities": [
    {
      "list": "spells",
      "onlyWhen": "prepared",
      "alwaysWhen": { "column": "level", "equals": 0 },
      "budget": "action",
      "toHit": { "derived": "spell_attack" },
      "saveDifficulty": { "derived": "spell_save_dc" }
    }
  ],
  "concentration": { "text": "concentration", "save": "con_save", "floor": 10, "fromDamage": 0.5 }
}
```

<a id="what-a-fight-does-with-your-block-on-the-server"></a>
### Was der Server im Kampf mit deinem Block macht

Ein Spiel mit einem Regelsatz, der `combat` deklariert, erhält einen entsprechend aufgelösten Kampf im selben gespeicherten Kampfdatensatz wie bisher:

- **Wer teilnimmt.** Der Game Master nennt die Beteiligten. Die Engine liest die Werte jedes Gruppenmitglieds vom eigenen Bogen. Ein Mitglied ohne Bogen für deinen Regelsatz wird namentlich abgelehnt, statt nicht von dir verfasste Zahlen zu erhalten.
- **Woher die Gegnerwerte stammen**, in dieser Reihenfolge: die vom Game Master benannte Bestiariumkreatur; eine Kreatur, deren Beschriftung dem Gegnernamen entspricht; ein vom Game Master für diesen Kampf vorgeschlagener und auf deine Bedrohungsskala begrenzter Werteblock; zuletzt eine einfache Kreatur aus den Zahlen der Stufe. Jeder Rückgriff und jede Begrenzung wird in einfachen Worten protokolliert. Ohne Bestiariumeintrag, Vorschlag und Bedrohungsskala lehnt die Engine den Kampf ab, statt Werte zu erfinden.
- **Deine Bögen sind der Datensatz.** Gesundheit, Pools, Zustände, Konzentration und Zähler deiner Sterberegel werden nach jeder angenommenen Aktion über die Bogenregeln geschrieben. Ein Neuladen mitten im Kampf zeigt dadurch exakt den hinterlassenen Zustand. Es gibt keine abschließende Kampfabrechnung, die davon abweichen könnte.
- **Das Menü legt fest, was erlaubt ist.** Jeder Handelnde, Spieler wie Gegner, wählt eine ID aus demselben von deinem Block erzeugten Menü. Ein von der Engine gesteuerter Gegner verwendet ihre Taktik. Ein vom Game Master gesteuerter Gegner soll eine ID aus genau diesem Menü wählen, sieht deine Zahlen und erfährt nie vorab das Würfelergebnis.
- **Deine Würfel.** Ein Kampf führt seinen eigenen Seed und Positionszähler. Nach dem Laden von der Festplatte setzt er damit dieselbe Würfelfolge fort.

<a id="on-screen"></a>
### Auf dem Bildschirm

Der Kampf läuft auf dem Kampfbildschirm in deinen Begriffen. Das Menü enthält deine Angriffe, Fähigkeiten, vergleichenden Proben und aufgeführten Standardaktionen, jeweils mit Kosten aus deinen Budgets und Pools. Angezeigt werden Zugreihenfolge, Runde, alle benannten Zustände mit verbleibenden Runden, temporäre Punkte, Konzentration und die beiden Zähler deiner Sterberegel. Eine Sterberegel mit `kind: "value"` erscheint als ein Zähler, der als Pips gezeichnet wird, mit Verwundet und Verdammt daneben, wenn sie über 0 liegen. Das Protokoll nennt jede Probe: "Miras Erholungsprobe: 15 gegen 12, Erfolg. Sterbend 2 auf 1." Die Zusammenfassung des Kampfes für den Game Master nennt Sterbend, Verwundet und Verdammt mit ihren Zahlen. Das Protokoll zeigt die echte Rechnung in deinen Begriffen, etwa: "Juno greift Rust jackal mit Road axe an: 8 (5 + 3) + 3 = 11 gegen Guard 6, ein Treffer." Jede angenommene Aktion wird sofort auf den Bogen geschrieben. Beim Neuladen mitten im Kampf werden daher die richtigen Zahlen angezeigt. Nach dem Kampf wird der Game Master angewiesen, diese Zahlen nicht erneut zu verändern.

Ein Kampf mit Positionen erscheint auf dem Brett statt auf der Porträtbühne. Siehe Positionen für die Bedienung. Jede Entfernung auf dem Brett, im Menü und im Protokoll verwendet DEINE Einheit, etwa: "Juno bewegt sich für 6 Schritte auf 4, 6 und hat noch 2 Schritte übrig."

<a id="every-key"></a>
## Alle Schlüssel

Hier findest du jeden Schlüssel des `combat`-Blocks mit seinen möglichen Werten und seiner Wirkung.

- `kind`: `"attack-vs-defense"` (eine Seite würfelt gegen die Verteidigung der anderen; ein Treffer verursacht Schaden), `"dice-pool"` (siehe „Ein Kampf mit Würfelpools“) oder `"symbol-pool"` (siehe „Ein Kampf mit Symbolwürfeln“). Jeder folgende Schlüssel bedeutet bei allen drei Kampfarten dasselbe. Jede Kampfart liest die Zahlen auf ihre eigene Weise.
- `health`: Erforderlich. Was Schaden im Kampf verringert. Entweder `{ "pool": "grit" }`, ein laufender Pool, den er verringert und dessen etwaiger temporärer Puffer zuerst Schaden aufnimmt, oder `{ "track": "harm" }`, eine Wundleiste, die er MARKIERT. Eine Wundleiste braucht daneben `damageKinds`. Oder `{ "track": "wounds" }` für eine einfache Leiste (ohne `levels` oder `boxes`), die sich von ihrem `min` bis zu ihrem `max` FÜLLT (Capability API 1.383): Schaden addiert die Punkte, Heilung zieht sie ab, und eine Leiste auf ihrem `max` bedeutet das Aus im Kampf, wie ein Pool auf null. Wounds in Genesys ist eine solche Leiste, mit dem Wound Threshold als `max`; geht man in einem System erst JENSEITS der Schwelle zu Boden, liegt das `max` um eins darüber. Eine einfache Gesundheitsleiste beginnt auf ihrem `default` (nicht auf einem `startFrom`), darf nicht auf ihrem `max` beginnen und nimmt kein `damageKinds` an. Ein vom Bogen berechnetes `max` gehört jeweils dem Charakter selbst, wie das Maximum eines Pools. Keine Leiste gewährt temporäre Punkte.
- `defense`: Erforderlicher Wertverweis. Ein vom Spieler eingegebenes Feld oder ein von dir berechneter abgeleiteter Wert.
- `initiative`: Erforderlich. Die zu Beginn einmal gewürfelten Würfel und ein optionaler Modifikatorverweis. Bei Gleichstand gewinnt der höhere Modifikator, danach die Reihenfolge beim Aufstellen des Kampfes. `"each": "round"` würfelt die Initiative aller zu Beginn jeder neuen Runde erneut, mit dem Modifikator, wie er dann steht (ein Modifikator, der eine Wundleiste liest, ist nach einer Verwundung also niedriger), und die Runde beginnt bei dem, der in der neuen Reihenfolge vorn liegt. Capability API 1.47. Ein `dice-pool`-Kampf kann die Initiative stattdessen als Pool werfen: `pool` (ein Wertverweis) gibt die Zahl der Würfel an, und deren Erfolge plus `plus` ergeben die Zahl, ohne `dice` oder `modifier` daneben. `resource`, das `pool` braucht, behält diese Zahl und lässt Angriffe sie verschieben (siehe unten „Initiative, die Angriffe verschieben“). Capability API 1.48.
- `attackRoll`: Erforderlich bei `attack-vs-defense` und abgelehnt bei `dice-pool` und `symbol-pool`, die die Pools aus deiner `resolution` würfeln. Die Würfel; ob zweimal gewürfelt und ein Wurf behalten wird (`advantage`); die Wirkung der äußersten Seiten eines einzelnen Würfels (`naturals.max`: `critical`, `hit` oder `none`; `naturals.min`: `miss` oder `none`); und die Wirkung eines kritischen Treffers auf den Schaden (`critical`: `double-dice` würfelt die Schadenswürfel erneut, `max-dice` addiert ihre höchsten Augenzahlen einmal, `double-total` verursacht doppelt so viel, wie der Schlag gewürfelt hat, `none` ist ein gewöhnlicher Treffer; siehe [Vier Erfolgsgrade](#four-degrees-of-success)). Besondere Augenzahlen setzen wie bei Proben einen einzelnen Würfel voraus. Rettungswürfe im Kampf verwenden dieselben Würfel. `criticalFrom` erweitert den Bereich kritischer Augenzahlen: ein vom Bogen des Angreifers gelesener Wert, der die niedrigste natürliche Augenzahl angibt, die als kritischer Treffer zählt, etwa `{ "field": "critical_from" }` für einen Champion in 5e, auf dessen Bogen 19 steht. Er wird auf die höchste Seite des Würfels begrenzt, ein Wert unter 2 bedeutet überhaupt keinen Bereich (nur die höchste Seite, wie bei einem Charakter, dessen Feld auf 0 belassen ist), und er braucht einen einzelnen Würfel mit `naturals.max` auf `critical`. Capability API 1.81. `outcomes: "resolution"` lässt Angriffe und Rettungswürfe deine Ergebnisbereiche lesen (siehe [Vier Erfolgsgrade](#four-degrees-of-success)). `multipleAttack` (Capability API 1.856) zieht von jedem Angriff nach dem ersten eines Zuges einen Abzug ab: `steps` listet die Abzüge, von -100 bis 0, bis zu sechs, und der letzte wiederholt sich. `[-5, -10]` bedeutet kein Abzug beim ersten Angriff, -5 beim zweiten und -10 beim dritten und jedem danach. `lighter` nennt die Schritte für Angriffe, die mit `lighter` markiert sind, und seine optionale `column` eine boolesche Spalte, die die Zeilen deiner `attacks`-Listen markiert. Ein dice-pool- oder symbol-pool-Kampf lehnt `multipleAttack` ab, weil der Abzug nur bei einer Würfelsumme funktioniert. Siehe [Spätere Angriffe und Aktionen, die mehr kosten](#later-attacks-and-actions-that-cost-more).
- `economy`: Erforderlich. `budgets` listet auf, was in einem Zug ausgegeben werden kann. Jedes Budget hat eine ID, eine Beschriftung, `per` (`turn` füllt zu Beginn des eigenen Zuges auf, `round` zu Beginn einer neuen Runde) und `count`. Das ZUERST deklarierte Budget ist das Hauptbudget; es bezahlt Standardaktionen. `movement` ist ein optionaler Wertverweis für die Bewegungsweite eines Zuges in deiner eigenen Entfernungseinheit. Er wird bei Kämpfen auf einem Brett gelesen; siehe Positionen. `movementCosts` (Capability API 1.864) lässt Gehen ein Budget kosten, siehe **Gehen, das eine Aktion kostet** unter [Positionen](#positions-a-fight-on-a-board).
- `attacks`: Optional. Bogenlisten, deren Zeilen Waffen sind. `name` nennt die Textspalte für den Zeilennamen, `damage.dice` die Würfelspalte. `toHit.ability`, `toHit.proficiency`, `toHit.bonus`, `damage.ability`, `damage.bonus` und `damage.type` nennen jeweils eine Spalte derselben Liste. Eine `ability`-Spalte ist ein `enum` mit einer deiner Attributs-IDs; andere Werte addieren nichts. Eine `proficiency`-Spalte ist ein `boolean`; ist sie gesetzt, wird dein Übungsbonus addiert. Eine Zeile ohne lesbare Würfel ist kein Angriff. Ein Seil in derselben Liste bleibt also nur ein Seil. `toHit.skill` nennt eine `enum`-Spalte mit einer deiner Fertigkeits-IDs: Die Zeile addiert denselben Bonus wie eine Probe dieser Fertigkeit. Nennt sie ein eigenes `ability`, ersetzt dieses das Attribut der Fertigkeit, genau wie `with=` bei einer Probe (Capability API 1.47). `abilityChoices` ordnet einem Wert der Attributsspalte der Zeile zwei oder mehr deiner Attributs-IDs zu (Capability API 1.793): Eine Zeile, die diesen Wert liest, greift mit dem Attribut an, das den höchsten Bonus zum Treffen liefert, und verursacht ihren Schaden mit demselben Attribut. Dafür steht Finesse aus SRD 5.1, geschrieben als `{ "finesse": ["str", "dex"] }` mit `finesse` unter den Werten der Spalte. Der Wert wird abgelehnt, wenn er selbst ein Attribut ist, eines nennt, das deinem Charakterbogen fehlt, oder von keiner Attributsspalte angeboten wird. `toHit.sheetBonus` (Capability API 1.800) addiert eine Zahl vom Bogen zum Treffen: `value` ist ein beliebiger Wertverweis, und `when: { "column": ..., "equals": ... }` beschränkt ihn auf die Zeilen, deren Spalte diesen Wert enthält. Archery aus SRD 5.1, „+2 Bonus auf Angriffswürfe mit Fernkampfwaffen“, liest das `listSum` einer Merkmalsspalte bei Zeilen, deren `reach` 0 ist; ein geworfener Dolch erhält also keinen Bonus. `strikes` ist ein optionaler Wertverweis, der angibt, wie viele Angriffe du jedes Mal erhältst, wenn du das Budget dieser Liste ausgibst. Wählt der Charakter eine Zeile, während er keine Angriffe in Reserve hat, wird das Budget verbraucht und der Rest vorgemerkt. Solange Angriffe vorgemerkt sind, kostet jede Zeile mit `strikes` überhaupt kein Budget. Andere Waffen, andere Ziele und Bewegung dazwischen ergeben sich so von selbst aus dem Menü. `strikesCappedBy` nennt eine boolesche Spalte, die IHRE EIGENE Zeile auf einen einzelnen Angriff begrenzt, egal wie viele die Liste kauft. Das ist für Waffen gedacht, die pro Zug nur einmal schießen, unabhängig von der Angriffsanzahl ihres Trägers; dafür steht die Loading-Eigenschaft von SRD 5.1. Bei einer Liste, die ohnehin nur einen Angriff pro Budgetverbrauch kauft, wäre das bedeutungslos und wird abgelehnt. Die vorgemerkten Angriffe gehören dem KÄMPFER, nicht einer Liste. Deklarieren zwei Waffenlisten eines Charakters beide `strikes`, greifen ihre Zeilen auf denselben Vorrat zu. Er wird am Ende des Zuges gelöscht, der ihn gekauft hat. Ohne `strikes` gibt die Liste einen Angriff pro Budgetverbrauch, wie alle Kämpfe vor dieser Erweiterung.

  ```json
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "strikes": { "field": "attacks_per_action" },
    "damage": { "dice": { "column": "damage" } }
  }
  ```

<a id="actions-and-conditions"></a>
### Aktionen und Zustände

- `abilities`: Optional. Bogenlisten, deren katalogmarkierte Zeilen Fähigkeiten sind, mit denselben Filtern `onlyWhen` und `alwaysWhen` wie `battle.skills`. Die Wirkung bestimmt `mechanics` des jeweiligen Eintrags. Der Block legt das standardmäßig verbrauchte `budget`, den addierten `toHit` eines Angriffswurfs und die `saveDifficulty` für Rettungswürfe gegen den Eintrag fest. Ein Eintrag mit einem eigenen Rettungswurf oder einem zum Beenden eines angewendeten Zustands wird abgelehnt, wenn seine Zielliste keine `saveDifficulty` hat: Ein Rettungswurf ohne Schwierigkeit wäre immer erfolgreich. Mit Capability API 1.108 wählt `byColumn: { "column": "class", "values": { "cleric": { "toHit": { "derived": "spell_attack_cleric" }, "saveDifficulty": { "derived": "spell_dc_cleric" } }, "wizard": { "toHit": { "derived": "spell_attack_wizard" }, "saveDifficulty": { "derived": "spell_dc_wizard" } } }` die Verweise nach der Klasse einer Zeile aus. Ein Kleriker 3 / Magier 2 kann den Angriff des Klerikers aus Übungsbonus plus Wisdom und die Schwierigkeit aus 8 plus diesem Angriff ableiten und die des Magiers stattdessen aus Intelligence. Die Spalte muss in der Liste der Quelle existieren, und `values` enthält 1 bis 20 Einträge. Jeder Eintrag kann einen der beiden Verweise ersetzen; ein ausgelassener Verweis, ein fehlender Spaltenwert oder ein nicht aufgeführter Wert behält den eigenen Verweis der Quelle. Der Kampf, die Zeilenzusammenfassung des Bogens und die Zusammenfassung des Game Master lesen dieselben Zahlen pro Zeile. Sowohl `stamp` als auch `byColumn` erfordern schemaVersion 2 und capabilityApi 1.108 oder neuer. `actions` (Capability API 1.856) ist `{ "column": "beats" }`: wie viel seines Budgets eine Nutzung einer Zeile verbraucht, gelesen aus einer Zahlenspalte derselben Liste. Es zählt eine ganze Zahl von 1 bis 10. Eine leere Zelle, eine 0 oder alles andere wird als 1 gelesen. Das eigene `mechanics.actions` eines Eintrags kommt zuerst. Siehe [Spätere Angriffe und Aktionen, die mehr kosten](#later-attacks-and-actions-that-cost-more). `invented: false` (Capability API 1.874): Ein vom Game Master erfundener Gegner erhält nichts aus dieser Liste, ob Boss oder nicht – etwa die Zauber eines 2e-Pakets. Der Bogen einer Bestiariumkreatur erhält sie weiterhin, ebenso der Bogen der Gruppe. Nur `false` wird akzeptiert; lass den Schlüssel weg, damit erfundene Gegner die Liste haben dürfen.
- `standard`: Optional, aus der geschlossenen Liste `dash`, `disengage`, `disarm`, `dodge`, `help`, `hide`, `ready`, `search`. `dodge` (Angriffe gegen den Ausweichenden werden zweimal gewürfelt, der schlechtere Wurf zählt) und `help` (der nächste Angriff des unterstützten Verbündeten wird zweimal gewürfelt, der bessere zählt) werden immer aufgelöst. `dash` (noch einmal dieselbe Bewegungsweite) und `disengage` (in diesem Zug greift dich niemand für das Weggehen an) werden auf einem Brett aufgelöst und ohne Brett nur protokolliert. `hide` markiert seinen Nutzer nur als versteckt, sofern `combat.hiding` daraus keinen echten Wurf macht (Capability API 1.287). `ready` markiert seinen Nutzer nur als bereit und hebt keine Aktion auf, sofern `combat.readying` nicht gesetzt ist (Capability API 1.288); [Ready](ruleset-mechanics.md) beschreibt beides. `search` sucht nach Versteckten und braucht `combat.hiding`; `disarm` entschärft eine Falle, deren Zone das erlaubt (siehe [Zonen in Stufen, Glyphen und Fallen](ruleset-mechanics.md#zones-in-stages-glyphs-and-traps)).
- `standardCosts`: Optional (Capability API 1.856). Was eine Standardaktion vom ersten Budget verbraucht, wenn das mehr als eins ist: `{ "ready": 2 }` lässt Ready zwei kosten. Jeder Preis ist eine ganze Zahl von 1 bis 10, und jede genannte Aktion muss in deiner `standard`-Liste stehen. Eine Standardaktion, die ein Eintrag auf einem anderen Budget gewährt, kostet weiterhin eins von diesem Budget.
- `standardEffects`: Optional. Fügt einer Standardaktion weitere Wirkungen hinzu. Derzeit unterstützen das nur `dodge` und `help`. `{ "dodge": { "saves": ["dex_save"] } }` nennt die Rettungswürfe, die ein ausweichender Charakter für die Dauer des Ausweichens zweimal würfelt, wobei der bessere zählt. Nenne nur auf dem Bogen deklarierte Rettungswürfe und nur dann, wenn `standard` auch `dodge` enthält. Ohne diese Angabe bleibt Ausweichen wie bisher: schwerer zu treffen und sonst nichts. `{ "help": { "beside": true } }` (Capability API 1.771) bietet Help nur neben einem Gegner an, und die Hilfe gilt nur gegen einen Gegner, der neben dem Helfer stand; dafür muss `help` in deiner `standard`-Liste stehen.
- `conditions`: Optional. Bildet DEINE Zustands-IDs auf ihre Wirkungen ab. Bogen und Kampf verwenden dadurch dieselben Zustände, und ein vergifteter Charakter bleibt danach vergiftet. Die Wirkungsliste ist geschlossen: `own-attacks-advantage`, `own-attacks-disadvantage`, `attacks-against-advantage`, `attacks-against-disadvantage`, `attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `cannot-act`, `cannot-react`, `speed-zero`, `half-move-to-stand`, `ends-on-damage`, `own-saves-advantage`, `own-saves-disadvantage`, `own-checks-advantage`, `own-checks-disadvantage`, `resist-all`, `cannot-target-source`, `cannot-target-source-side` (1.278), `cannot-approach-source`, `cannot-heal` (1.191), `cannot-heal-nonmagical` (1.261), `attacks-against-no-advantage` (1.417), `cannot-harm` (1.457) und `criticals-against-normal` (1.510). Die letzten fünf erklärt [Mechanik von Regelsatzeinträgen](ruleset-mechanics.md). `failsSaves` nennt Rettungswürfe, die der Zustand ohne Wurf scheitern lässt. Die sechs Wirkungen mit Entfernungs- oder Bewegungsbezug (`attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `speed-zero`, `half-move-to-stand`, `cannot-approach-source`) werden auf einem Brett gelesen und sagen ohne Brett nichts aus; siehe Positionen. Ein Kämpfer mit `cannot-react` wird nie gefragt, ob er jemanden angreifen möchte, der weggeht. Ein Zustand kann außerdem folgende Schlüssel haben:
  - `modifiers`: Die Zahlen, die der Zustand verändert, solange er besteht. Siehe unten „Zahlen, die ein Zustand verändert“.
  - `saves`: Welche deiner Rettungswürfe die beiden Rettungswurfwirkungen und jeder Modifikator für Rettungswürfe betreffen. Ohne Angabe gelten sie für alle. `saves` wird abgelehnt, wenn der Zustand weder eine Rettungswurfwirkung noch einen Modifikator für Rettungswürfe hat.
  - `skills`: Welche deiner Fertigkeiten die beiden Probenwirkungen und jeder Modifikator für Proben betreffen, der keine eigenen `skills` nennt. Ohne Angabe gelten sie für alle. `skills` wird abgelehnt, wenn der Zustand weder eine Probenwirkung noch einen Modifikator für Proben hat. Die vergleichenden Proben eines Kampfes würfeln die eigenen Probenwerte des Kampfes, keine Fertigkeiten; etwas, das auf Fertigkeiten eingegrenzt ist, erreicht sie also nie. Eine Probe außerhalb eines Kampfes mit einer dieser Fertigkeiten liest es (siehe [Proben außerhalb eines Kampfes](ruleset-items.md#checks-outside-a-fight)). Capability API 1.53.
  - `whileSourceInSight`: Was nur gilt, solange der Verursacher im Sichtfeld des Betroffenen ist. `true` macht den gesamten Zustand davon abhängig. Eine Liste eigener Wirkungen begrenzt nur diese und lässt den Rest bestehen. Das braucht etwa eine Furchtwirkung, die weiteres Annähern unabhängig davon verhindert, ob die Quelle sichtbar ist. Eine nicht im Zustand enthaltene Wirkung wird abgelehnt. Ohne Brett kann keine Sichtlinie unterbrochen werden; dann gilt alles in beiden Fällen.
  - `endsWhenSourceDown`: Der Zustand endet, sobald sein Verursacher zu Boden geht.
  - Sinne (Capability API 1.127): Das `lacks` eines Zustands nennt Sinne, die sein Betroffener nicht hat, und das `mechanics.needs` eines Katalogeintrags oder das `needs` einer Kreaturenaktion nennt Sinne, die ein Ziel haben muss, damit sie auf es wirken. Für Deafened in 5e schreibst du `"lacks": ["hearing"]`, für Command `"needs": ["hearing"]` in seine Mechanik. Ein tauber Betroffener fehlt im Zielmenü von Command. Eine Fläche oder Wirkung auf mehrere Ziele, die Gehör braucht, überspringt dieses Ziel vollständig: kein Rettungswurf, kein Schaden, keine Zustände. Sobald Deafened endet, ist das Ziel wieder zulässig. Jede Liste hat ein bis vier verschiedene Sinn-IDs in den eigenen Worten des Regelsatzes; die Engine kennt keine Namen von Sinnen.
  - Nur nutzbar, solange der Bogen es zulässt (Capability API 1.166): Das `mechanics.usableWhen` eines Katalogeintrags ist `{ "value": <value reference>, "atLeast": n, "atMost": n }` (eine Grenze oder beide). Im Kampf wird der Eintrag im Zug seines Besitzers oder in einem Reaktionsfenster nur angeboten, solange der vom Bogen, Live-Zustand und den Gegenständen seines Besitzers gelesene Wert innerhalb der Grenzen liegt; er wird bei jedem Zeichnen des Menüs gelesen. Protection in 5e braucht einen Schild in der Hand: `"usableWhen": { "value": { "itemStat": { "from": "worn", "pick": "count", "category": "shield" } }, "atLeast": 1 }`. Das „keine schwere Rüstung“ von Rage ist dasselbe mit `"atMost": 0` auf der Zahl schwerer Rüstungen. Eine als Werteblock geschriebene Kreatur hat keinen Bogen, daher gilt diese Grenze für sie nicht.
  - Zustände, die nur auferlegt werden, solange der Bogen des Auferlegenden es zulässt (Capability API 1.167): Ein `applies`-Eintrag an der Mechanik eines Katalogeintrags oder an der Nutzung eines Gegenstands kann `"when"` tragen, in derselben Form wie `usableWhen`. Es wird in dem Moment, in dem der Zustand auferlegt würde, vom Bogen, Live-Zustand und den Gegenständen dessen gelesen, der ihn auferlegt, und ein Eintrag außerhalb seiner Grenzen wird übersprungen; die anderen gelten weiterhin. Rage in 5e legt innerhalb der Grenze von vier Einträgen `raging` und einen von drei Schadenszuständen auf: `{ "condition": "raging_damage_2", "duration": { "rounds": 10 }, "when": { "value": { "derived": "barbarian_level" }, "atMost": 8 } }`, dann `raging_damage_3` mit `"atLeast": 9, "atMost": 15` und `raging_damage_4` mit `"atLeast": 16`. Wer ohne Bogen auferlegt, legt jeden Eintrag auf. Der Werteblock einer Kreatur und das `onEnd` eines Zustands haben keinen Bogen eines Auferlegenden zum Lesen; `when` wird dort daher abgelehnt. Erfordert schemaVersion 2 und capabilityApi 1.167 oder neuer.
  - Kreaturentypen und Zielprüfungen (Capability API 1.168): `combat.creatureTypes` listet auf, was ein Kampfbeteiligter sein kann, `{ "types": [{ "id": "dragon", "label": "Dragon" }, ...], "tags": [{ "id": "devil", "label": "devil" }], "field": "race", "default": "humanoid" }`. Eine Kreatur nennt ihren eigenen `type` und ihre `tags`; der Typ eines Charakters ist der Wert des Text- oder Auswahlfelds `field`, wenn er einer der Typen ist, sonst `default` (Charaktere in 5e sind Humanoide). Eine Zielprüfung ist `{ "types": [...], "tags": [...] }` und besteht bei jeder einzelnen Übereinstimmung; ein Kampfbeteiligter ohne Typ und ohne Tags passt nie. Sie steht an drei Stellen: Das `targetIs` eines Schadensbestandteils fügt diesen Bestandteil nur einem passenden Ziel zu (ein Drachentöter: `"plus": [{ "dice": "3d6", "type": "slashing", "targetIs": { "types": ["dragon"] } }]`, Weihwasser: `{ "dice": "2d6", "type": "radiant", "targetIs": { "types": ["fiend", "undead"] } }`); das `targetIs` eines `applies`-Eintrags legt diesen Zustand nur einem passenden Ziel auf; und `mechanics.targetTypes: { "is": test, "not": test }` sagt, wer überhaupt gewählt oder erfasst werden darf (Animal Friendship: `{ "is": { "types": ["beast"] } }`; Sleep: `{ "not": { "types": ["undead"] } }`). Eine Fläche übergeht jeden, den `targetTypes` ausschließt. Eine Vorhersage zählt einen `targetIs`-Bestandteil nur gegen ein Ziel, das er erreichen würde; der einfache Durchschnitt auf dem Bogen lässt ihn weg. Das Kampfpanel und der Game Master sehen Typ und Tags jedes Kampfbeteiligten. Erfordert schemaVersion 2 und capabilityApi 1.168 oder neuer.
  - Enden von Zuständen (Capability API 1.125): Charm Person verwendet `"endsWhen": ["harmed-by-source-side"]`. Schaden über null durch den, der ihn auferlegt hat, oder durch jemanden auf dessen Seite, oder ein Angriff, ein Rettungswurf oder ein schädlicher Zustand, den diese auf seinen Betroffenen richten, beendet ihn, nachdem die schädliche Aktion vollständig aufgelöst ist, auch wenn der Angriff verfehlt oder der Rettungswurf gelingt. `"saveWhenDamaged": true` wiederholt einen Zugrettungswurf bei Schaden: Jeder Schaden über null wiederholt das `saveEnds` der auferlegenden Aktion mit deren gespeicherter Schwierigkeit; ein Erfolg beendet ihn. Ohne gespeicherten Rettungswurf oder gespeicherte Schwierigkeit wird nichts gewürfelt. Hypnotic Pattern verwendet `"endsWhen": ["damaged"]` und `"shakeOff": { "budget": "action" }`: Jeder Schaden über null beendet ihn sofort, oder ein anderer Kampfbeteiligter auf der Seite des Betroffenen kann in seinem eigenen Zug dieses Budget ausgeben, um ihn zu beenden. `shakeOff.reach` ist in der Entfernungseinheit des Regelsatzes angegeben und beträgt standardmäßig eine Zelle; ohne Brett wird keine Entfernung gemessen. Die Aktionsökonomie muss ihr Budget deklarieren. `endsWhen` hat einen bis sechs verschiedene Einträge; die übrigen sind `attacked` und `ally-harmed-in-sight` (Capability API 1.278) sowie `healed` und `healed-by-magic` (Capability API 1.684). Diese Schlüssel lassen das Enden beim Zu-Boden-Gehen der Quelle und das Enden der Konzentration unverändert. Für einen Rettungswurf nur bei Schaden über null, nie zu Beginn oder am Ende eines Zuges, verwende `saveEnds.at: "damaged"` (Capability API 1.129): Der Eintrag für Dominate Person ist `{"condition":"dominated","duration":"until-save","saveEnds":{"save":"wis_save","at":"damaged"}}` und würfelt einmal pro Schlag mit der gespeicherten Schwierigkeit der auferlegenden Aktion, ohne `saveWhenDamaged` zu brauchen.
  - `value` (Capability API 1.860): die Zahl, die ein Zustand hat, etwa frightened 2. Sie ist `{ "max": 4, "decreases": { "at": "turn-end", "by": 1 } }`, und `decreases` ist optional. Siehe [Zustände mit einem Wert](#conditions-with-a-value).
  - Änderungen an der Aktionsökonomie (Capability API 1.76), für Wirkungen wie Haste und Slow:
    - `budgets`: `[{ "budget": "haste", "flat": 1 }]` gibt seinem Betroffenen in jedem Zug so viel mehr (oder weniger) eines Zugbudgets, nie unter null. Nur ein Budget, das sich mit `per` pro Zug auffüllt, lässt sich so verändern. Ein Budget kann mit `"count": 0` für eines deklariert werden, das nur ein Zustand füllt, und der Bildschirm zeigt es nur, solange jemand etwas davon hat. Ein erfundener Gegner gibt nie eines aus.
    - `grants`: `{ "budget": "haste", "standard": ["dash", "disengage", "hide"], "attacks": true, "items": true }` sagt, wofür dieses Budget ausgegeben werden darf: für die genannten Standardaktionen (aus der eigenen `standard`-Liste des Regelsatzes, nie auf dem ersten Budget, wo jede Standardaktion bereits liegt), für einen Waffenangriff mit einem einzelnen Schlag (auch wenn eine Aktion normalerweise mehr Angriffe gewährt; bei einer Kreatur ein Angriff ihres Werteblocks auf ein Ziel, nie ein Mehrfachangriff) und für die Nutzung eines Gegenstands: `true` für jeden Gegenstand oder `{ "tags": ["mundane"] }` nur für einen Gegenstand mit einem dieser Gegenstands-Tags (Use an Object in 5e ist die Nutzung eines gewöhnlichen Gegenstands, nie die Aktivierung eines magischen Gegenstands). Sie werden angeboten, sobald das Budget, das sie sonst verbrauchen würden, aufgebraucht ist, und nur im eigenen Zug des Betroffenen: Eine Gewährung bezahlt nie eine Reaktion.
    - `exclusive`: `["action", "bonus"]`, zwei Budgets, von denen ein Zug nur eines ausgibt: Wird eines ausgegeben, leert das das andere.
    - `attacksPerTurn`: Wie viele Angriffe (Aktionen, die zum Treffen würfeln, jeder angreifende Teil einer Folge und eine vergleichende Probe, die die Stelle eines Angriffs einnimmt, etwa ein Packen) sein Betroffener höchstens in seinem eigenen Zug ausführen darf, egal wie viele Angriffe eine Aktion gewährt. Eine Reaktion im Zug eines anderen wird weder begrenzt noch gezählt.
    - `onEnd`: `{ "applies": [{ "condition": "lethargic", "duration": { "rounds": 1 } }] }`, die Zustände, die er auferlegt, wenn er endgültig endet (er läuft ab, ein Rettungswurf oder Schaden beendet ihn, die Konzentration bricht), nie, wenn er erneut auferlegt wird. Jeder auferlegte Zustand hält eine bestimmte Anzahl `rounds` (nie `"until-save"` oder `"instant"`). Wird ein Zustand mitten im eigenen Zug des Betroffenen auferlegt, beginnen seine Runden mit dem nächsten Zug; eine Runde ist also der ganze nächste Zug.
  - Wenn ein Kampf endet, wie auch immer er endet, verschwindet jeder Zustand, den er mit einer Dauer in Runden, einem `endsAfter` oder Konzentration auferlegt hat, vom Bogen, ohne `onEnd` auszulösen, und die Konzentration endet. Ein Zustand ohne Zeitbegrenzung (das Liegen nach einem Sturz) bleibt.

<a id="damage-and-numbers-a-condition-changes"></a>
### Schaden und Zahlen, die ein Zustand verändert

`own-saves-advantage` und sein Gegenstück würfeln den Rettungswurf wie einen Angriff zweimal und behalten einen Wurf; sie heben sich gegenseitig auf. `own-checks-advantage` und sein Gegenstück tun dasselbe mit der Seite des Betroffenen in einer vergleichenden Probe, wo ein Kampf seine Attributsproben ablegt, und mit seinen Proben außerhalb eines Kampfes. `resist-all` halbiert jede Schadensart zusätzlich zu den eigenen Resistenzen des Ziels und hebt sich auf dieselbe Weise mit einer Verwundbarkeit auf. `cannot-target-source` verhindert, dass der Betroffene irgendetwas auf den Verursacher richtet (`cannot-target-source-side`, 1.278: oder auf jemanden auf dessen Seite, sofern diese nicht seine eigene ist). `cannot-approach-source` verhindert, dass er näher an diese Person herangeht als seine aktuelle Zelle, einschließlich des gesamten Weges. Ein Umweg zu einer ebenso weit entfernten Zelle wird weiterhin angeboten; ein Weg, der zwischendurch näher vorbeiführt und auf der anderen Seite endet, nicht.

```json
{ "condition": "restrained", "effects": ["own-saves-disadvantage"], "saves": ["dex_save"] }
```

**Schaden, den ein Zustand verändert (Capability API 1.133).** `damage` verändert, was sein Betroffener verursacht; `damage-taken` verändert, was sein Betroffener erleidet. Beide nehmen `flat`, `dice` (und `minus`) oder `times: 0.5 | 2` an. Additionen erfolgen einmal pro Angriffstreffer, auch wenn der Treffer mehrere Schadensbestandteile hat; kritische Treffer verdoppeln die hinzugefügten Würfel so, wie der Regelsatz seine anderen Würfel verdoppelt. Rettungswürfe und automatische Treffer erhalten keine, es sei denn, die Änderung setzt `alsoUnrolled` (Capability API 1.471 oder neuer). `times` multipliziert den ganzen Treffer nach den Additionen und vor der Resistenz und rundet die Summe über seine Bestandteile hinweg einmal ab. Hinzugefügte Mengen treffen mit ihrem eigenen `damageType` auf Resistenz, ohne `damageType` mit der Art des Treffers. Additionen derselben Art kommen vor der Resistenz zu dieser Menge hinzu.

`attacks` ist `weapon`, `spell` oder `any` (Standard). Zeilen von Angriffslisten und Angriffe angelegter Gegenstände sind Waffen, ebenso Angriffswürfe von Werteblöcken gegen ein einzelnes Ziel; Katalogfähigkeiten (einschließlich des Zauberwirkens von Kreaturen) und Gegenstandsnutzungen sind Zauber- oder andere Angriffe. `blow: "melee" | "ranged"` folgt 1.118; eine Wurfwaffe in Reichweite gilt also als Nahkampf. `ability` nennt das Attribut, das für den Angriffswurf gewählt wurde: das Attribut einer Zeile oder das erste beste Attribut, das ein Gegenstand anbietet (einschließlich Finesse). Eine Werteblockaktion hat keines, sofern sie nicht ihre eigene `ability` nennt; eine Werteblockaktion ohne Attribut passt also nie zu einer Attributseinschränkung. `attacks`, `blow` und `ability` grenzen auch eine Änderung an `attacks` ein, `blow` außerdem eine an `defense` (siehe [Änderungen an Angriffswürfen](ruleset-mechanics.md#changes-to-attack-rolls)). Andere Modifikatorziele lehnen sie ab, und nur die beiden Schadensziele nehmen `damageType` an. `fromSource: true` gibt es für `damage-taken`: Der Treffer muss von dem kommen, der den verfolgten Zustand auferlegt hat. Ein nicht verfolgter Zustand, eine Stufe oder ein Gegenstand hat keine auferlegende Quelle und kann nicht passen. Es steht auch bei einer `attacks-taken`-Änderung mit `mode` (Capability API 1.502).

Deklariere in 5e diese Zustands-IDs auf dem Bogen und setze dann diese Einträge in `combat.conditions`:

```json
[
  {
    "condition": "divine_favor",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "dice": "1d4", "damageType": "radiant" }]
  },
  {
    "condition": "rage",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "blow": "melee", "ability": "str", "flat": 2 }]
  },
  {
    "condition": "enfeebled",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "ability": "str", "times": 0.5 }]
  },
  {
    "condition": "hunters_mark",
    "modifiers": [{ "to": "damage-taken", "attacks": "weapon", "fromSource": true, "dice": "1d6" }]
  }
]
```

Divine Favor und Rage kommen auf ihren Wirkenden, Ray of Enfeeblement und Hunter's Mark auf ihr Ziel. Hex verwendet den `damage-taken`-Eintrag der Markierung mit `attacks: "any"` und `damageType: "necrotic"`. Stufen und bei Gegenständen die Wirkungen von `worn`, `carried` und dem `otherwise` einer Anforderung teilen sich diese Modifikatoren. Das Angriffsmenü zählt nur die eigenen Additionen und Multiplikatoren des Betroffenen; Schaden, der von einer Markierung auf dem Ziel abhängt, wird dort nie eingerechnet. Bogen- und Promptzusammenfassungen beschreiben die eigenen Schadensmodifikatoren des Betroffenen, und die Kampfansicht beschreibt auch eingehende. Pakete, die eines der beiden Ziele verwenden, erfordern schemaVersion 2 und capabilityApi 1.133 oder neuer, auch wenn der Gegenstand in einer separaten Katalogdatei liegt.

**Zahlen, die ein Zustand verändert.** Jeder Eintrag in `modifiers` nennt, was er verändert (`to`), und um wie viel:

- `defense`: die Zahl, die ein Angriff gegen den Betroffenen erreichen muss. Eine feste Zahl oder `atLeast` für eine Untergrenze (siehe [Änderungen an Proben, Verteidigung und Deckung](ruleset-mechanics.md#changes-to-checks-defense-and-cover)).
- `attacks`, `saves`, `checks`: die eigenen Angriffswürfe, Rettungswürfe und Proben des Betroffenen in vergleichenden Proben. Eine feste Zahl oder `dice`, die bei jedem dieser Würfe gewürfelt werden (`"1d4"`); `minus: true` zieht die Würfel ab, statt sie zu addieren.
- `speed`: wie weit der Betroffene geht, in deiner eigenen Entfernungseinheit (`flat`), oder `times` 0,5 oder 2 für die Hälfte oder das Doppelte, angewendet nach allen festen Änderungen. Wird wie `speed-zero` nur auf einem Brett gelesen.
- `health-max`: `times` 0,5 und nichts anderes halbiert das Gesundheitsmaximum des Betroffenen, abgerundet und nie unter 1 (Capability API 1.115). Eine Gesundheitsleiste aus Kästchen hat kein Maximum, das sich halbieren ließe. Gesundheit über dem halbierten Maximum geht bei Kampfbeginn verloren, und Heilung geht nie darüber hinaus.
- `damage`, `damage-taken`: oben beschrieben.
- `attacks-taken`, `checks-taken`, `save-difficulty`: Angriffe gegen den Betroffenen und Proben, um ihn zu finden, beide nur mit `mode`, sowie die Schwierigkeit der Rettungswürfe, die der Betroffene verlangt, um eine feste Zahl. Siehe [Mechanik von Regelsatzeinträgen](ruleset-mechanics.md).

Ein Modifikator mit einem festen Wert darf auch `kind` tragen, und ein Zustand, der einen `value` hält, darf `perValue` anstelle von `flat` schreiben (auch in einem `budgets`-Eintrag). Beides ist Capability API 1.860: siehe [Zustände mit einem Wert](#conditions-with-a-value).

Ein Modifikator für `checks` darf eigene `skills` nennen und einer für `saves` eigene `saves`; sie grenzen ihn dann anstelle der Angaben des Zustands ein. Beide dürfen mit `mode: "advantage"` oder `"disadvantage"` zweimal würfeln lassen. Das zählt zusammen mit den gleichnamigen Wirkungen und hebt sich wie diese auf, mit oder ohne Zahl daneben; ein Zustand kann also Sneak erschweren und zugleich Climb erleichtern. Diese drei Schlüssel brauchen Capability API 1.53. Auch eine Änderung an `attacks` nimmt `mode` an (Capability API 1.247).

```json
{ "condition": "muddy", "modifiers": [{ "to": "checks", "skills": ["sneak"], "mode": "disadvantage" }] }
```

Eine feste Zahl trägt ihr eigenes Vorzeichen, und 0 wird abgelehnt. Jeder Modifikator erscheint im Protokoll neben dem Wurf, den er verändert hat, mit dem Namen des Zustands („12 + 5 + 3 (Blessed) = 20“), und Trefferchance und Gewinnchance im Menü berücksichtigen ihn. Verschiedene Zustände addieren sich; derselbe Zustand zweimal bleibt ein einziger Zustand.

```json
"conditions": [
  { "condition": "blessed", "modifiers": [{ "to": "attacks", "dice": "1d4" }, { "to": "saves", "dice": "1d4" }] },
  { "condition": "shielded", "modifiers": [{ "to": "defense", "flat": 5 }] },
  { "condition": "slowed", "modifiers": [{ "to": "speed", "times": 0.5 }, { "to": "defense", "flat": -2 }] }
]
```

<a id="levels-that-count-as-conditions"></a>
### Stufen, die als Zustände zählen

- `levels`: Optional. Stufen einer laufenden Leiste, die als Zustände zählen, solange die Leiste hoch genug steht. So drückt man einen Zustand aus, der sich in Stufen verschlimmert, etwa Erschöpfung. Jeder Eintrag nennt eine einfache `track` (keine Wundleiste), die Stufe `at`, ab der er beginnt, und was er bewirkt, mit denselben `effects`, `modifiers`, `failsSaves`, `saves` und `skills` wie ein Zustand. Jede von der Leiste erreichte Stufe zählt; sie addieren sich also, während die Leiste steigt. Eine Stufe hat keine Quelle und endet nur, wenn der Wert der zugehörigen Leiste sinkt. `half-move-to-stand`, `ends-on-damage`, `cannot-target-source`, `cannot-target-source-side` und `cannot-approach-source` werden daher bei einer Stufe abgelehnt. Nur ein Kämpfer mit Bogen hat Leisten. Das Protokoll nennt eine Stufe nach ihrer Leiste und Zahl („- 1 (Heat 3)“).

  Anstelle von `track` kann eine Stufe einen `derived`-Wert lesen (Capability API 1.54), der mit Live-Zustand und Gegenständen des Charakters berechnet wird, sodass niemand etwas ankreuzen muss: Ember Roads verlangsamt jeden, der 10 Bulk oder mehr trägt.

  ```json
  {
    "derived": "bulk_carried",
    "at": 10,
    "modifiers": [
      { "to": "speed", "flat": -2 },
      { "to": "checks", "skills": ["sneak"], "flat": -1 }
    ]
  }
  ```

  Eine Schwelle, die sich von Charakter zu Charakter unterscheidet („mehr als das Fünffache von Strength“), ist ein abgeleiteter Wert, der sie abzieht: `scale` mit -1 ergibt den abzuziehenden Teil, und eine `sum` aus beidem ist das, was die Stufe liest.

  ```json
  "levels": [
    { "track": "exhaustion", "at": 1, "effects": ["own-checks-disadvantage"] },
    { "track": "exhaustion", "at": 2, "modifiers": [{ "to": "speed", "times": 0.5 }] },
    { "track": "exhaustion", "at": 3, "effects": ["own-attacks-disadvantage", "own-saves-disadvantage"] },
    { "track": "exhaustion", "at": 4, "modifiers": [{ "to": "health-max", "times": 0.5 }] },
    { "track": "exhaustion", "at": 5, "effects": ["speed-zero"] },
    { "track": "exhaustion", "at": 6, "defeats": true }
  ]
  ```

  `"defeats": true` nimmt den Betroffenen bei Kampfbeginn endgültig aus dem Kampf, bevor sich jemand bewegt (Capability API 1.115). Die Engine wendet `defeats` und den Gesundheitsverlust durch ein halbiertes Maximum nur einmal bei Kampfbeginn an; jede andere Stufe wird gelesen, sobald die Zahl gelesen wird, die sie verändert.

  Auch Gegner führen Leisten (Capability API 1.115). Einer ohne Bogen beginnt mit den `tracks`, die ihm gegeben werden, nach deinen Leisten-IDs: Eine Kreatur, die der Game Master vorschlägt, kann sie nennen (`"tracks": { "exhaustion": 2 }`), ebenso ein Bestiariumgegner, der in einen Kampf gestellt wird. Die `conditionImmunities` einer Kreatur können eine Leiste nennen, die eine Stufe liest; dann berührt sie keine Stufe dieser Leiste, mit Bogen oder ohne: die gegen Erschöpfung immunen Untoten und Konstrukte in 5e.

  Modifikatoren, Stufen und die Probenwirkungen brauchen Capability API 1.45.

<a id="contests-dying-damage-and-threat"></a>
### Vergleichende Proben, Sterben, Schaden und Bedrohung

- `checks` und `contests`: Optional. Was eine vergleichende Probe liest, und die vergleichenden Proben, die jeder im Kampf beginnen darf: Packen, Stoßen, Losreißen. Siehe unten „Vergleichende Proben“. Capability API 1.43.
- `concentration`: Optional. Das laufende `text`-Feld für die aufrechterhaltene Wirkung, der durch Schaden erzwungene `save`, die Untergrenze `floor` der Schwierigkeit und `fromDamage`, der Anteil des erlittenen Schadens, der die Schwierigkeit bestimmt, wenn er höher als `floor` ist. Der Beginn einer zweiten Konzentrationsfähigkeit beendet die erste. Ein misslungener Rettungswurf beendet die Konzentration und entfernt die von ihr aufrechterhaltenen Zustände.
- `dying`: Optional, mit `kind: "saves"` oder `kind: "value"`. Bei `"saves"` die beiden Leisten für die Würfe – die nötige Anzahl entspricht jeweils ihrem Maximum –, die `dice`, `succeedAt`, die Wirkungen der äußersten Augenzahlen (`naturals.max`: `revive-1` oder `success`; `naturals.min`: `one-failure` oder `two-failures`), die Kosten von Schaden am Boden (`damageWhileDown`, `criticalWhileDown`) und die `condition` eines niedergestreckten Charakters. Ohne diesen Block liegt ein Charakter bei null am Boden und wird durch Heilung wieder aufgerichtet. Bei `kind: "value"` gilt stattdessen die Regel eines einzigen Zählers, der steigt und fällt; siehe „Sterben als ein Zähler“ weiter unten. Capability API 1.875.
- `damageTypes`: Optional. Die Schadenstypen deines Systems, ohne Beachtung der Groß- und Kleinschreibung abgeglichen.
- `damageKinds`: Erforderlich, wenn `health` eine Wundleiste nennt, und bei einem Pool oder einer einfachen Leiste abgelehnt. Nur die Markierungen einer Wundleiste speichern eine Schadensart. Siehe [Wundleisten](ruleset-sheets.md#wound-tracks-health-that-is-a-track-not-a-number). Der Block bestimmt, welche der `kinds` der Leiste ein Treffer markiert und wie viele Kästchen er ankreuzt. `default` gilt für alles nicht Zugeordnete, einschließlich Treffern ganz ohne Typ. `byType` bildet deine `damageTypes` auf Arten ab. Die Schlüssel werden wie die Typen ohne Beachtung der Groß- und Kleinschreibung abgeglichen; `"Fire"` und `"fire"` sind daher ein Schlüssel, und die Angabe beider wird abgelehnt. `marks` hat keinen Standard, weil die beiden Antworten gegensätzlich sind: `"per-point"`, wenn der Schadenswurf Gesundheitsstufen zählt – drei Schaden markieren drei Kästchen, und ein Punkt Schadensminderung lohnt sich –, oder `"per-blow"`, wenn nur zählt, ob ein Treffer ankommt – dann markiert er unabhängig von seiner Stärke ein Kästchen. Auch ein Treffer mit mehreren Schadensbestandteilen markiert dabei nur ein Kästchen und verwendet die schwerste angekommene Art. Gib an, welches Modell dein System nutzt. `{ "default": "bashing", "byType": { "fire": "aggravated" }, "marks": "per-point" }`.
- `pool`: Erforderlich bei `dice-pool`, abgelehnt bei den beiden anderen Arten. Siehe „Ein Kampf mit Würfelpools“.
- `spendLimits`: Optional. Wie viel eines laufenden Pools ein Kämpfer im Kampf pro `turn` oder pro `round` ausgeben darf, gleich welcher Kampfart: `[{ "pool": "blood", "max": { "derived": "blood_per_turn" }, "per": "turn" }]`. `max` wird einmal zu Kampfbeginn gelesen. Kosten über das hinaus, was vom Limit übrig ist, sind nicht bezahlbar und fehlen daher im Menü, egal wie viel im Pool ist. Ein Limit pro Zug beginnt zu Beginn des eigenen Zuges seines Besitzers neu, eines pro Runde, wenn eine Runde beginnt. Ein mit direkten Zahlen geschriebener Gegner bezahlt nichts von einem Bogen, ein Limit bindet ihn also nie; ein als Bogen geschriebener Gegner bezahlt aus seinen eigenen Pools und unterliegt dem Limit wie jeder andere. Capability API 1.47.
- `threat`: Optional und für ein Bestiarium erforderlich. `tiers` ist die Skala für die Gegnerauswahl: ID, Beschriftung, `health`-Bereich, `defense`, `toHit`, `damagePerRound`-Bereich und `saveDifficulty`. Jede ausgelieferte Kreatur nennt eine dieser Stufen. Ein nicht vorab geschriebener Gegner wird auf die vom Game Master gewünschte Stufe begrenzt, damit nichts außerhalb deiner Skala landet. Der Bereich `damagePerRound` beschreibt den Schaden einer Kreatur gegen EIN Ziel pro Runde, einschließlich ihrer gesamten Angriffsfolge. Eine Stufe kann `worth` tragen, den Wert, mit dem eine Kreatur dieser Stufe auf ein Begegnungsbudget angerechnet wird (die Erfahrungspunkte nach Herausforderungsgrad in 5e), und `threat` kann `budget` tragen, das festlegt, was ein Kampf für die Gruppe, die ihn bestreitet, enthalten darf (Capability API 1.803):
  - `level`: die Zahlenfelder, deren Summe die Stufe eines Mitglieds ergibt (5e: eines pro Klasse).
  - `steps`: die Schwierigkeitsschritte, beginnend mit dem niedrigsten, jeweils `{ "id", "label" }`.
  - `byLevel`: `[{ "level": 5, "worth": [500, 750, 1100] }]`, ein Wert je Schritt für ein Mitglied ab dieser Stufe, mit aufsteigenden Stufen.
  - `crowd`: optional, `[{ "from": 2, "times": 1.5 }]`, der Faktor, mit dem der Wert der Gegner multipliziert wird, sobald es mindestens so viele sind; `smallParty` und `largeParty` lassen bei einer Gruppe unterhalb der ersten Grenze eine Zeile weiter oben lesen und bei einer Gruppe oberhalb der zweiten eine Zeile weiter unten (die Multiplikatoren von 5e 2014). Lass es für das Budget von SRD 5.2 weg, das die Werte unverändert addiert.
  - `forGame`: optional, der Schritt, auf dem jede Game-Schwierigkeit (`casual`, `normal`, `hard`, `brutal`) gespielt wird. Ohne Angabe nehmen sie die Schritte der Reihe nach; alle, die über den letzten hinausgehen, werden auf dem letzten gespielt.
  - `floor`: optional, von 0,1 bis 1 (Capability API 1.879), der Anteil des Budgets, den ein Kampf mindestens wert sein soll. Ist ein erfundener Kampf weniger wert, hebt die Engine seine erfundenen Gegner einzeln um jeweils eine Stufe an, beginnend mit dem niedrigsten. Das wiederholt sie, bis der Kampf diesen Anteil erreicht oder keine weitere Anhebung ins Budget passt. Kreaturen aus dem Bestiarium werden nie angehoben.

  Der Game Master erfährt den Wert jeder Stufe und das Budget der Gruppe, bevor er einen Kampf schreibt. Ein von ihm erfundener Kampf mit einem höheren Wert wird herabgestuft: Der erfundene Gegner mit dem höchsten Wert wird um eine Stufe herabgesetzt, und das wird wiederholt, bis der Kampf ins Budget passt; ein Kampf mit einem Boss darf den nächsthöheren Schritt erreichen. Eine Kreatur aus dem Bestiarium und eine, die aus einem früheren Kampf zurückkehrt, werden mit ihren bestehenden Werten gezählt, und einen vom Autor einer Story geschriebenen Kampf verändert die Engine nicht. Was herabgestuft wurde, steht in den Anpassungen des Kampfes.

<a id="keys-explained-elsewhere"></a>
### Schlüssel, die an anderer Stelle erklärt werden

Schlüssel, die weiter unten auf dieser Seite erklärt werden: `symbols` (Ein Kampf mit Symbolwürfeln), `damage` (Mindestschadenswürfel), `daze` (Ein Treffer, der benommen macht), `creatureTypes` und `sizes` (Kreaturen), `styles`, `distance`, `ranged`, `cover`, `elevation` und `opportunity` (Positionen) sowie `signatureAtTurnStart` (Fenster). `hiding` und `readying` sind oben unter `standard` beschrieben.

Schlüssel, die auf anderen Seiten erklärt werden:

- `roundSeconds`: wie viele Sekunden Spielzeit eine Runde dauert, von 1 bis 3.600 (5e: 6). Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `display`: wie der Kampfbildschirm dein System darstellt: ein kurzer Name für die Verteidigungsspalte, das Ausblenden dieser Spalte und welche Ressourcen des Bogens unter einem Zug angezeigt werden. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `offHand`: aus welchem Budget ein zweiter Angriff mit einer Waffe in der anderen Hand bezahlt wird und ob sein Schaden einen positiven Attributsmodifikator behält. Ohne diesen Schlüssel gibt es keine Angriffe mit der Nebenhand. Siehe [Gegenstände im Regelsatz](ruleset-items.md).
- `sheetHides`: Spalten in Bogenlisten, deren Wörter Resistenzen, Verwundbarkeiten, Immunitäten oder Zustandsimmunitäten hinzufügen. Siehe [Gegenstände im Regelsatz](ruleset-items.md).
- `poses`: bei welchen aktiven Zuständen der betroffene Charakter schleichend dargestellt wird und welche Fähigkeiten durch Beten gewirkt werden. Wird nur von der Bilddarstellung und den Kampfmarkierungen gelesen. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `mounts`: das Reiten auf einer willigen Kreatur derselben Seite. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `underwater`: Kämpfen unter Wasser und Luftanhalten. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `jumping`: Weit- und Hochsprünge. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `languages`: welche Zeilen einer Bogenliste die Sprachen eines Charakters nennen. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `senses`: Sinne, die dort funktionieren, wo Augen nicht helfen, etwa Dunkelsicht, Blindsicht und wahre Sicht, bis zu 12. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `sight`: wie sich Ungesehenbleiben auf Angriffe auswirkt, welcher Sinn das Sehen ist und wie Dunkelheit und Licht im Kampf wirken. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `components`: was für den Einsatz von etwas nötig sein kann, etwa die verbalen, somatischen und materiellen Komponenten von 5e, bis zu 8. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `casting`: wie viele Zauber in einen Zug passen, etwa nach der Bonusaktions-Zauberregel von 5e. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `behavior`: wie jeder von der Engine gespielte Kämpfer im Kampf vorgeht (Temperament, Rolle, Ziele und mehr), sofern sein Kreaturentyp oder Werteblock nichts anderes vorgibt. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `minds`: wie klug die Engine für einen von ihr gespielten Kämpfer taktisch vorgeht, abgelesen an einem seiner Attributswerte in bis zu fünf Stufen. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).
- `morale`: wann ein von der Engine gespielter Kämpfer den Mut verliert und ob er flieht oder sich ergibt. Siehe [Mechaniken für Regelsatzeinträge](ruleset-mechanics.md).

<a id="attacks-and-damage"></a>
## Angriffe und Schaden

So wird aus einem Angriff, einem Zauber oder einer Nutzung aus dem Menü ein Wurf und eine Menge.

<a id="what-a-fight-reads-from-mechanics"></a>
### Was ein Kampf aus `mechanics` liest

`kind` entscheidet, ob `amount` Schaden oder Heilung bedeutet. Alles mit `reaction` fehlt im Menü, ebenso `utility`, sofern der Eintrag nicht verändert, was der Zug selbst enthalten darf; siehe unten. `attackRoll` würfelt mit dem `toHit` der Liste gegen die Verteidigung des Ziels; `autoHit` überspringt das vollständig. `save` würfelt den eigenen Rettungswurf des Ziels gegen die `saveDifficulty` der Liste. `onSuccess` legt fest, ob bei Erfolg die Hälfte oder nichts übrig bleibt. `targetCount` bestimmt die Zahl der Ziele. Eine Fähigkeit ohne Angriffswurf – etwa eine Fläche mit Rettungswürfen für alle oder etwas, das automatisch trifft – würfelt ihre Würfel EINMAL für alle Ziele. Eine Fähigkeit mit Angriffswurf je Ziel würfelt ihren Schaden bei jedem Treffer neu. `applies` setzt Zustände auf die betroffenen Ziele. Jeder hat eine `duration` von `instant` oder `until-dispelled` (ohne eigene Zeitbegrenzung; er bleibt, bis etwas ihn entfernt), `until-save` (braucht daneben `saveEnds`), `this-action` (endet, sobald die beantwortete Aktion abgeschlossen ist) oder `{ "rounds": n }`. Optional nennt `saveEnds` den Rettungswurf und dessen Wiederholung bei `turn-end` oder `turn-start` (oder `damaged`, `action`, `source-turn-start` oder `days`; siehe [Was sie beendet](ruleset-mechanics.md#what-ends-them)). Runden zählen die eigenen Züge des Betroffenen jeweils an deren Ende herunter; `{ "rounds": 1, "at": "turn-start" }` zählt sie jeweils an deren Beginn, und so drückt man „bis zum Beginn deines nächsten Zuges“ aus. `"of": "source"` (Capability API 1.119) zählt stattdessen die Züge dessen, der ihn auferlegt hat, beginnend mit dessen nächstem; so drückt man „bis zum Ende deines nächsten Zuges“ für jemand anderen aus. Das `{ "duration": { "rounds": 1, "of": "source" }, "endsAfter": "attacked" }` von Guiding Bolt gibt dem nächsten Angriffswurf gegen sein Ziel vor dem Ende des nächsten Zuges des Wirkenden Vorteil. Verlässt die Quelle den Kampf, zählen die Runden in den eigenen Zügen des Betroffenen. Das `delays` eines Kampfzustands (Capability API 1.120) kann Aktionen des Betroffenen verzögern. Nutzt er eine Aktion aus einem seiner `catalogs` und bezahlt sie mit seinem `budget`, würfelt die Engine einen Würfel mit `chance.sides` Seiten. Bei `chance.atLeast` oder mehr wird die Aktion verzögert. Zu Beginn des nächsten Zuges des Betroffenen wird sie mit dem Budget dieses Zuges abgeschlossen und normal aufgelöst, einschließlich Reaktionen darauf. Kann er nicht handeln oder hat er nichts von diesem Budget übrig, geht die Aktion verloren. Was sie gekostet hat, bleibt in jedem Fall verbraucht. Slow in 5e ist `"delays": { "catalogs": ["spells"], "budget": "action", "chance": { "sides": 20, "atLeast": 11 } }`. `endsAfter` entfernt den Zustand nach dem ersten `own-attack` (dem nächsten Angriffswurf des Betroffenen), `own-hit` (seinem nächsten treffenden Waffenangriff, Capability API 1.503), `attacked` (dem nächsten Angriffswurf gegen den Betroffenen), `attacked-by-source` (dem nächsten durch den Urheber des Zustands, Capability API 1.502) oder `own-save` (dem nächsten Rettungswurf des Betroffenen), auch wenn noch Runden übrig sind; `{ "duration": { "rounds": 1 }, "endsAfter": "own-attack" }` bedeutet also „bei seinem nächsten Angriff vor dem Ende seines nächsten Zuges“. Ein Zustand, der einen Angriff lang hält, gilt für den gesamten Angriff einschließlich seines Schadens. Legt derselbe Treffer eine neue Kopie des Zustands auf, bleibt diese bestehen. Beides braucht Capability API 1.45. `temporary` gewährt temporäre Punkte auf dem Gesundheitspool. Sie addieren sich nie; der größere Puffer bleibt. `scales` erhöht die Menge um die zusätzlichen WÜRFEL, die seine Tabelle für den gelesenen Wert vorgibt. `cost` wird über den eigenen `use`-Befehl des Bogens bezahlt. `budget` ändert, welches Budget der Eintrag verbraucht.

`plus` enthält neben `amount` bis zu drei WEITERE Mengen desselben Treffers. Jede wird getrennt gewürfelt und typisiert, etwa „und 2d6 Feuer“. Ein Bestandteil lautet `{ "dice": "2d6", "flat": 1, "type": "fire" }` und kann einen eigenen `save` tragen: `{ "save": "con_save", "difficulty": 13, "onSuccess": "none" | "half" }`. Diesen würfelt das ZIEL auch dann, wenn die Aktion bereits einen anderen Rettungswurf verlangt hat. Bei Erfolg lässt `none` nichts von diesem Bestandteil übrig und `half` die Hälfte; der Rest des Treffers bleibt in beiden Fällen unberührt. Ohne `difficulty` wird die Zahl des Rettungswurfs der Aktion verwendet, danach die `saveDifficulty` der Liste. Ein kritischer Treffer verdoppelt die Würfel jedes Bestandteils nach derselben Regel wie die der ersten Menge. Ein Bestandteil ohne `type` verwendet die Schadensart des Treffers. Der gesamte Treffer bleibt EINE Konzentrationsprüfung mit dem summierten Schaden und eine Prüfung auf Niedergeschlagenwerden. Ein Bestandteil braucht ein `amount`, zu dem er gehört; `heal` trägt keinen.

```json
{
  "kind": "attack",
  "attackRoll": true,
  "amount": { "dice": "1d8" },
  "damageType": "piercing",
  "plus": [{ "dice": "2d6", "type": "fire" }]
}
```

Drei Schlüssel beschreiben die Wirkung eines Eintrags auf das Aktionsbudget des Zuges. Ein `utility`-Eintrag mit mindestens einem davon wird angeboten statt verworfen:

- `free`: Der Eintrag kostet überhaupt kein Budget. Die unter `cost` genannten Ressourcen werden trotzdem bezahlt. Gleichzeitig darf kein `budget` angegeben sein.
- `gives`: Bis zu vier Angaben wie `[{ "budget": "action", "count": 1 }]`. Die Nutzung erhöht diese Budgets sofort. Der neue Bestand ist auf das normale Zugbudget plus Zugabe begrenzt, damit sich nichts für spätere Züge ansparen lässt.
- `standard`: `{ "actions": ["dash", "disengage", "hide"], "budget": "bonus" }`. Der Besitzer darf diese Standardaktionen mit DIESEM Budget bezahlen. Sie werden neben den gewöhnlichen Aktionen als `standard:<id>@<budget>` angeboten. Besteht der Eintrag nur aus dieser Erlaubnis, bleibt er selbst dem Menü fern, denn eine Erlaubnis ist keine auswählbare Aktion.

Zwei weitere Schlüssel sagen, was ein Angriff oder eine Nutzung kostet (Capability API 1.856). Sie stehen an jedem Eintrag, der aus dem Menü genommen wird, und am `use` eines Gegenstands:

- `actions`: eine ganze Zahl von 1 bis 10, wie viel seines Budgets eine Nutzung verbraucht. Ohne Angabe eins. Der ganze Preis kommt aus einem Budget: dem eigenen des Eintrags (seinem `budget` oder dem seiner Liste) oder einem, das die `grants` eines Zustands dafür anbieten. Zusätzliche Aktionen, die ein Zustand zum eigenen Budget des Eintrags hinzufügt, zählen zum Preis. Ein gewährtes Budget ist getrennt und wird nie zum eigenen des Eintrags addiert, zwei auf dem einen und eins auf dem anderen bezahlen also keine Nutzung, die drei kostet. Eine Nutzung wird nur angeboten, solange ein Budget den ganzen Preis hält. Sie darf nicht neben `free` stehen, nicht an einem Eintrag, der nur eine `standard`- oder `hiding`-Erlaubnis gibt, weil niemand einen solchen Eintrag nutzt, und nicht neben einem `rescue`, das kein `budget` nennt, weil kein Budget dafür aufkommen würde. Die eigene Zahl des Eintrags kommt vor der `actions`-Spalte der Liste.
- `lighter: true`: Ein Angriff mit diesem Eintrag nimmt die `lighter`-Schritte von `combat.attackRoll.multipleAttack` anstelle der gewöhnlichen. Er wird abgelehnt, sofern diese Schritte nicht geschrieben sind. Das `attack` eines Gegenstands nimmt denselben Schlüssel.

Siehe [Spätere Angriffe und Aktionen, die mehr kosten](#later-attacks-and-actions-that-cost-more).

Ein Eintrag mit `kind: "rider"` ist PASSIV: Niemand wählt ihn aus, er steht nie im Menü und fügt dem ersten passenden Treffer eines Zeitraums automatisch einen weiteren Schadensbestandteil hinzu. Er trägt `rider` und keine anderen aktiv auszuführenden Angaben:

```json
{
  "kind": "rider",
  "rider": {
    "on": "hit",
    "sources": ["attacks"],
    "requires": { "column": "finesse" },
    "when": ["advantage", "ally-adjacent-no-disadvantage"],
    "oncePer": "turn",
    "amount": { "dice": "1d6" }
  },
  "scales": {
    "from": { "field": "level" },
    "table": [
      [1, 0],
      [3, 1]
    ]
  }
}
```

`sources` nennt die Angriffslisten, auf die der Zusatzeffekt wirkt, und `requires` eine als wahr gewertete Spalte ihrer Zeilen. So kann ein Zusatzeffekt seine Einschränkung auf bestimmte Waffen beschreiben, ohne dass die Engine wissen muss, was eine Waffe ist. Fehlen beide Angaben, gilt der Zusatzeffekt für jeden Treffer seines Besitzers. Eine aus der Tasche gehaltene Waffe ist keine Zeile; `weapons` (Capability API 1.70) nennt daher zusätzlich die Gegenstands-Tags, bei denen der Effekt auslöst: `"weapons": { "tags": ["finesse", "ranged"] }` löst bei einem Treffer mit einer gehaltenen Waffe aus, die eines dieser Tags trägt, einschließlich ihres Schlags mit der Nebenhand. Wer nur `weapons` nennt, löst bei keiner Zeile aus, und wer nur Zeilen nennt, bei keiner gehaltenen Waffe. Bei `when` reicht EINE Bedingung: `advantage` ist der letztlich angewendete Vorteil des Angriffswurfs. `ally-adjacent` ist ein aufrecht stehender, handlungsfähiger Verbündeter des Angreifers, auf einem Brett höchstens eine Zelle vom Ziel entfernt und ohne Brett an beliebiger Position. `ally-adjacent-no-disadvantage` (Capability API 1.126) verlangt außerdem, dass der endgültige Wurf nach dem Aufheben von Vorteil und Nachteil nicht mit Nachteil erfolgt; das obige Beispiel verwendet es für Sneak Attack. `target-hurt` (Capability API 1.393) ist ein Ziel unter voller Gesundheit; `target-surprised` und `target-not-yet-acted` (Capability API 1.544) sind ein überraschtes Ziel und eines, das noch keinen Zug hatte. `oncePer` ist `turn` (frisch zu Beginn jedes Zuges, damit auch ein Angriff während eines fremden Zuges einen Zusatzeffekt tragen kann), `round` oder `own-turn` (nur im eigenen Zug des Besitzers, Capability API 1.393). `amount` wächst mit den eigenen `scales` des Eintrags. `type` ist die Schadensart und verwendet standardmäßig die des Treffers.

<a id="how-rolls-are-resolved"></a>
## Wie Würfe aufgelöst werden

Diese Abschnitte erklären, wie ein Wurf anhand von Erfolgsgraden, gezählten Erfolgen oder Symbolen ausgewertet wird.

<a id="four-degrees-of-success"></a>
### Vier Erfolgsgrade

Manche Systeme lesen einen Angriff oder einen Rettungswurf als eines von vier Ergebnissen: einen kritischen Erfolg, einen Erfolg, einen Fehlschlag oder einen kritischen Fehlschlag. Setz `attackRoll.outcomes` auf `"resolution"`, und der Kampf liest die Bereiche, die du in `resolution.outcomes` deklariert hast, statt eines bloßen Treffers oder Fehlschlags. Die Bereiche zu deklarieren reicht allein nicht: Ohne diesen Schalter würfelt und vergleicht ein Kampf wie bisher. Es braucht Capability API 1.855.

Der Schalter hat fünf Voraussetzungen, ohne die der Regelsatz abgelehnt wird:

- `resolution.kind` ist `"dice-sum"`, weil nur ein summierter Wurf einen Abstand über einer Verteidigung oder einer Schwierigkeit hat.
- `resolution.outcomes` ist deklariert und wird `by: "margin"` gelesen, also wie weit der Wurf über der Verteidigung oder der Schwierigkeit liegt.
- `attackRoll.dice` ist ein einzelner Würfel.
- `attackRoll.naturals` ist `none` für `max` und für `min`. Lass die Bereiche stattdessen durch eine natürliche Augenzahl wandern, mit `resolution.outcomes.naturals: "shift"`.
- Es gibt kein `criticalFrom`.

Jeder Bereich wird über seine Flags gelesen, nicht über seinen Namen:

| Bereich              | Ein Angriff ist    | Ein einfacher Rettungswurf bekommt |
| -------------------- | ------------------ | ---------------------------------- |
| Kritisch und Erfolg  | ein kritischer Treffer | keinen Schaden                 |
| Erfolg               | ein Treffer        | die Hälfte, abgerundet             |
| Fehlschlag           | ein Fehlschlag     | alles                              |
| Kritisch und Fehlschlag | ein Fehlschlag  | das Doppelte                       |

Ein Kampf mit einem Rettungswurf verwendet denselben Würfel wie der Angriff (`attackRoll.dice`), sodass dieselben Bereiche auch die Rettungswürfe lesen. Das Ergebnis eines Rettungswurfs folgt seinem Bereich, sodass jede Regel, die fragt, ob ein Rettungswurf gelungen ist, die Antwort des Bereichs sieht. Eine Legendary Resistance verwandelt einen Fehlschlag in einen gewöhnlichen Erfolg, sodass bei einem einfachen Rettungswurf die Hälfte des Schadens bleibt. Evasion lässt bei jedem Erfolg nichts durch und bei jedem Fehlschlag die Hälfte. Das `failedBy` eines Rettungswurfs liest weiterhin den numerischen Abstand, nicht den Bereich, sodass eine natürliche 20, die einen Fehlschlag in einen Erfolgsbereich hebt, nichts daran ändert, wie weit der Wurf darunterlag. Schadensmodifikatoren aus Zuständen greifen erst nach dem Anteil, den ein einfacher Rettungswurf übrig lässt, so wie sie nach `half` greifen.

`onSuccess: "basic"` ist ein weiterer Wert für einen Rettungswurf. Er steht neben `none`, `half` und `negates` beim `save` einer Aktion oder eines Eintrags und neben `none` und `half` beim eigenen save eines `plus`-Bestandteils. Er wird abgelehnt, sofern `attackRoll.outcomes` nicht `"resolution"` ist.

`critical: "double-total"` verursacht doppelt so viel, wie der Schlag gewürfelt hat, Würfel und fester Anteil zusammen, für die erste Menge und jeden `plus`-Bestandteil. Es verdoppelt die skalierte Gesamtsumme, während `double-dice` nur die Würfel erneut würfelt und den festen Teil unangetastet lässt. Die eigenen Schadensmodifikatoren des Angreifers werden mitverdoppelt, positive wie negative, die Schadensminderungen des Ziels jedoch nicht. Ein Bestandteil, den es nur bei einem kritischen Treffer gibt, wird nicht noch einmal verdoppelt. Es funktioniert mit und ohne die Einstellung `outcomes`.

Ein Angriffsereignis nennt den Bereich des endgültigen Ergebnisses, und das Kampfprotokoll gibt diesen Bereich statt „hit“, „miss“ oder „critical“ aus. Wenn ein Effekt das Ergebnis nach dem Wurf ändert, etwa wenn Adamantine einen kritischen Treffer in einen Treffer verwandelt, nennt das Ereignis den Bereich des Regelsatzes für das neue Ergebnis oder keinen Bereich, wenn keiner darauf passt. Das `outcome` des Ereignisses ist weiterhin `hit`, `miss` oder `critical`.

Ein Rettungswurfereignis nennt den Bereich, in dem sein Wurf gelandet ist. Wenn eine Legendary Resistance einen misslungenen Rettungswurf in einen Erfolg verwandelt, behält das Rettungswurfereignis seinen gewürfelten Bereich, und im Protokoll folgt ihm eine Legendary-Resistance-Zeile.

Vergleichende Proben lesen dieselben Bereiche. Eine vergleichende Probe mit `defenderDc`, `onCriticalWin` oder `onCriticalLoss` liest ihren Abstand zu dieser Zahl mit diesen Bereichen: Ein kritischer Erfolg kann mehr bewirken als ein Erfolg, und ein kritischer Fehlschlag kann dem Handelnden einen Zustand auferlegen. Siehe [Gegen die eigene DC des Ziels gewürfelt](#rolled-against-the-targets-own-dc).

Das sind die Erfolgsgrade der 2e-Remaster-Regeln, wobei eine natürliche 20 oder eine natürliche 1 das Ergebnis um einen Bereich verschiebt:

```json
"resolution": {
  "kind": "dice-sum",
  "dice": { "count": 1, "sides": 20 },
  "outcomes": {
    "by": "margin",
    "naturals": "shift",
    "tiers": [
      { "id": "critical_success", "label": "Critical success", "atLeast": 10, "success": true, "critical": true },
      { "id": "success", "label": "Success", "atLeast": 0, "success": true },
      { "id": "failure", "label": "Failure", "atLeast": -9 },
      { "id": "critical_failure", "label": "Critical failure", "critical": true }
    ]
  }
},
"combat": {
  "kind": "attack-vs-defense",
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "naturals": { "max": "none", "min": "none" },
    "critical": "double-total",
    "outcomes": "resolution"
  }
}
```

Ein Rettungswurf als `{ "save": "reflex", "difficulty": 20, "onSuccess": "basic" }` bekommt dann bei einem kritischen Erfolg nichts, bei einem Erfolg die Hälfte, bei einem Fehlschlag alles und bei einem kritischen Fehlschlag das Doppelte. Was ein Bereich dem Ziel auferlegt – etwa einen Zustand mit einem Wert bei einem Fehlschlag und einem höheren Wert bei einem kritischen Fehlschlag –, wird mit `on` geschrieben (siehe [Zustände mit einem Wert](#conditions-with-a-value)).

<a id="a-fight-thrown-in-pools-dice-pool"></a>
### Ein Kampf mit Würfelpools: `dice-pool`

Ein `dice-pool`-Regelsatz zählt Erfolge, statt Würfel zu addieren, und seine Kämpfe können das auch. `"kind": "dice-pool"` setzt voraus, dass `resolution.kind` den Wert `"dice-pool"` hat, und liest den Bogen so, wie es deine Pool-Proben bereits tun: **Jede Zahl, die ein Wurf addiert, ist eine Anzahl Würfel, und jede Zahl, die er erreichen muss, ist eine Anzahl Erfolge.** Du verwendest dieselben Schlüssel wie in anderen Kämpfen:

- Ein Trefferwert (der einer Angriffszeile, das `toHit` einer Fähigkeitsliste, der einer Kreaturenaktion) ist der Pool, den ein Angriff wirft. Der Würfel, der Zielwert, den ein Würfel erreichen muss, und die Augenzahlen, bei denen verdoppelt, explodiert, gestrichen und gepatzt wird, stammen aus deiner `resolution`. Die Wundleiste, die dein `resolution.penaltyFrom` nennt, zieht ihren Abzug vom Pool ab, wie bei einer Probe.
- `defense` ist die Zahl der Erfolge, die ein Angriff braucht, und nie weniger als einer. Der Modifikator eines Zustands für `defense` und Deckung (`cover.bonus` oder `cover.threeQuarters`) addieren sich dazu.
- Jeder Erfolg über die benötigte Anzahl hinaus fügt einen Schadenswürfel hinzu. Ein Patzer verfehlt immer. Kritische Treffer gibt es nicht. Ein starker Treffer erhält stattdessen zusätzliche Schadenswürfel.
- Die Zahl eines Rettungswurfs ist sein Pool und seine Schwierigkeit die Zahl der nötigen Erfolge. Eine vergleichende Probe wirft die Probe jeder Seite als Pool, und die Seite mit mehr Erfolgen gewinnt.
- Der Modifikator eines Zustands für Angriffe, Rettungswürfe oder Proben besteht aus hinzugefügten oder abgezogenen Würfeln; er ist also eine `flat`-Zahl, und ein gewürfelter Modifikator (`dice`) wird abgelehnt.
- Schaden wird mit dem Würfeltyp deines Regelsatzes gewürfelt. Das `dice` einer Menge (einer Kreatur oder eines Eintrags) legt die Anzahl der Würfel fest und muss deinen Würfeltyp verwenden. Ihr `flat`-Teil zählt als automatische Erfolge und wird nicht gewürfelt. Bei der Schadenswürfelspalte einer Angriffszeile wird die Anzahl gelesen, `damage.ability` addiert den Wert dieses Attributs als Würfel, und `damage.bonus` addiert automatische Erfolge. `perCostStep` und `scales` fügen wie bisher Würfel hinzu. Heilung und temporäre Punkte sind Mengen und werden wie bisher addiert.
- Initiative ist eine Summe (`initiative.dice` und `modifier`) oder ein Pool, wenn du einen verlangst (`initiative.pool`, siehe unten), und eine Sterberegel behält ihre eigenen Würfel.

Was ein Pool-Kampf darüber hinaus würfelt, steht in seinem `pool`-Block:

```json
"pool": {
  "advantage": true,
  "damageTarget": 6,
  "soak": { "roll": true, "byKind": { "knock": { "abilityMod": "sinew" } } }
}
```

- `advantage`: ob ein Wurf mit Vorteil oder Nachteil zweimal gewürfelt wird. Bei Vorteil zählt der Wurf mit mehr Erfolgen (ein Patzer zählt weniger als jeder Wurf ohne Patzer). Ohne diesen Schlüssel würfelt ein Kampf nur einmal, selbst wenn ein Zustand Vorteil gewährt.
- `damageTarget`: der Zielwert je Würfel, gegen den Schadens- und Schadensminderungswürfel geworfen werden. Ohne Angabe der Standardzielwert deiner Auflösung. Diese Würfel zählen jede Augenzahl ab diesem Wert einmal und sonst nichts: Bei ihnen wird nichts verdoppelt, nichts explodiert, nichts gestrichen und nichts gepatzt.
- `soak`: was ein Ziel vom Schaden eines Treffers abzieht, nach Schadensart. `all` ist ein Wertverweis für jede Art und `byKind` einer pro Art deiner Gesundheitsleiste, der für seine Art Vorrang vor `all` hat; eine Art, die von keinem der beiden erfasst wird, wird nicht absorbiert. Mit `"roll": true` wirft das Ziel so viele Würfel gegen den Schadenszielwert, und jeder Erfolg zieht einen Punkt ab. Mit `"roll": false` wird die Zahl von den Schadenswürfeln abgezogen, bevor sie geworfen werden; sie berührt also nie automatische Erfolge, die eine geworfene Schadensminderung wie jeden anderen Erfolg abzieht. Der Schaden sinkt nie unter 0. Gegen einen Treffer, der keinen Schaden verursacht hat, würfelt das Ziel keine Schadensminderung. Eine Kreatur gibt ihre eigenen Zahlen als `soak: { "all": 1, "byKind": { "knock": 3 } }` an; dafür muss das `soak` des Blocks festlegen, wie Schadensminderung genommen wird. Resistenz, Verwundbarkeit, Immunität und `resist-all` gelten nach der Schadensminderung für den Rest.
- `hardness`: ein Wertverweis für die Härte eines Kämpfers, wo Initiative eine Zahl ist, die Angriffe verschieben. Siehe [Rüstung und getragene Wirkungen im Kampf](ruleset-items.md#armor-and-worn-effects-in-a-fight).

Die Engine würfelt den Schaden für jedes Ziel getrennt, weil jedes Ziel seine eigenen zusätzlichen Erfolge und seine eigene Schadensminderung hat. Der zweite Bestandteil eines Schlags und ein Zusatzeffekt sind jeweils ein eigener Schadenspool ihrer eigenen Art, ohne zusätzliche Würfel aus dem Treffer. Das Menü sagt einen Pool exakt voraus: die Chance, die nötigen Erfolge zu erreichen, und den erwarteten Schaden nach der Schadensminderung des ersten Ziels.

Gravewatch ist so geschrieben: Seine Wächter werfen einen Grundwert und eine Tätigkeit, absorbieren Knock-Schaden mit Sinew und Tear-Schaden überhaupt nicht, dürfen pro Zug einen Punkt Resolve ausgeben und würfeln die Initiative jede Runde neu.

**Ansagen in umgekehrter Reihenfolge ist nicht umgesetzt.** Manche Systeme lassen alle ihre Aktion ansagen, bevor jemand handelt, die Langsamsten zuerst. In einem Kampf, in dem jeder Kämpfer eine Aktion wählt, sobald er an der Reihe ist, ändert eine vorherige Ansage nichts, was eine Regel liest; ein Schlüssel hätte also nichts auszudrücken.

<a id="minimum-damage-dice"></a>
#### Mindestschadenswürfel

Ein Pool-Kampf kann selbst gegen starke Schadensminderung eine Mindestanzahl an Schadenswürfeln garantieren, wie **Overwhelming** in Exalted:

```json
"damage": { "minimum": { "derived": "overwhelming" } }
```

Das ist `combat.damage.minimum`, ein Wertverweis, der vom aktuellen Bogen des **Angreifers** gelesen wird. Nachdem statische Schadensminderung Würfel vom ersten Schadenspool eines Treffers abgezogen hat, wird der Pool auf mindestens diese Zahl angehoben. Es sind ganze Würfel, abgerundet und zwischen null und `resolution.pool.max` begrenzt, keine automatischen Erfolge: Jeder verbleibende Würfel kann scheitern. Gewürfelte Schadensminderung zieht nach dem Schadenswurf weiterhin Erfolge ab; sie verkleinert keinen Würfelpool, das Minimum schützt Erfolge also nicht vor ihr. Resistenz und Immunität gelten weiterhin. Schläge im ausgebenden Stil ignorieren das Minimum, so wie sie Waffenschaden und Schadensminderung ignorieren; Schläge im nehmenden Stil verwenden es.

Eine Waffe kann das gemeinsame Minimum mit `item.attack.damage.minimum` überschreiben. Es nimmt dieselben Wertverweise auf ihren Träger an oder `{ "stat": "overwhelming" }` für einen der eigenen Zahlenwerte des Gegenstands. Auch eine deklarierte Null überschreibt das gemeinsame Minimum. Das unterscheidet sich vom bestehenden `floor` einer Waffe, das eine Schadensmenge nach der Schadensminderung garantiert. Zusätzliche Schadensbestandteile und Zusatzeffekte erhalten kein weiteres Minimum. Der Kampfdatensatz und das Protokoll zeigen das aufgelöste Minimum neben den Würfeln. Sowohl der Kampfschlüssel als auch der Waffenschlüssel brauchen in einem Paket **Capability API 1.146**, auch für Waffen in externen Katalogdateien.

<a id="a-hit-that-dazes"></a>
#### Ein Treffer, der benommen macht

```json
"daze": {
  "over": { "abilityScore": "stamina" },
  "measure": "damage",
  "condition": "dazed",
  "text": "The blow leaves them reeling until their next turn passes."
}
```

`combat.daze` ist für Pool-Kämpfe gedacht. `over` liest den aktuellen Bogen des **Ziels** unmittelbar vor dem Treffer. Ein einzelner Treffer muss nach Schadensminderung, Rettungswürfen und Resistenz **echt mehr** Schaden verursachen als diese Zahl. Seine Schadensbestandteile zählen zusammen; getrennte Treffer summieren sich nie zu einer Benommenheit. Auf einer Leiste, die pro Schlag markiert, zählt ein schadender Treffer als eine Stufe. Ein Schlag, der Initiative statt Gesundheit nimmt, kann nicht benommen machen. `measure` ist derzeit nur `"damage"`.

Das Ziel setzt genau seinen nächsten Zug aus. Weitere benommen machende Treffer vor diesem Zug lassen nicht noch mehr Züge aussetzen. Auch im ausgesetzten Zug werden die verbleibenden Runden von Zuständen heruntergezählt und die übrigen Änderungen am Zugende durchgeführt, einschließlich Rundenwechseln und neuer Initiativewürfe. Speichern und Neuladen des Kampfes bewahrt das anstehende Aussetzen. `condition` nennt, wenn angegeben, einen deklarierten Bogenzustand. Der Kampf markiert ihn, bis der ausgesetzte Zug vorbei ist oder der Kampf endet. Ein bereits vorhandener Zustand bleibt bestehen; Zustandsimmunität verhindert die Markierung, aber nicht das Aussetzen. `text` ist optionaler Erzähltext, keine weitere Wirkung. Das Protokoll und der Kampfkontext des Game Master halten den Treffer und das Aussetzen fest. Der Schlüssel braucht **Capability API 1.147**.

<a id="the-target-chooses-the-wound-kind"></a>
#### Das Ziel bestimmt die Wundart

Ergänze `remap` in der bestehenden Zuordnung `combat.damageKinds`; behalte ihr `default`, `byType` und `marks`:

```json
"damageKinds": {
  "default": "bashing",
  "byType": { "bullet": "lethal", "fire": "aggravated" },
  "marks": "per-point",
  "remap": [
    { "when": { "field": "vampire" }, "from": "lethal", "to": "bashing", "tags": ["firearm"] }
  ]
}
```

Ein Pool-Kampf bestimmt zuerst mit seiner gewöhnlichen Zuordnung die Art des Angriffs und liest dann das `when` jeder Umordnung am **Ziel**. Eine Zahl ungleich null schaltet die Regel ein. `from` und `to` müssen beide Arten der Gesundheitswundleiste sein. Die erste passende Regel gewinnt; Umordnungen werden nicht verkettet. Höchstens 12 dürfen angegeben werden. Mit `tags` muss mindestens eines zum Angriff passen: Eine Waffe trägt bereits `item.tags`, und Katalogmechaniken und Kreaturenschaden tragen bereits `qualities`. Diese Namen stammen aus `items.tags`. Ohne `tags` kann jeder Angriff dieser Art passen. Ein neues Feld für Angriffs-Tags ist nicht nötig.

Die sich ergebende Art bestimmt sowohl die **Schadensminderung** als auch die Wundmarkierungen. So kann der tödliche Treffer einer Schusswaffe gegen einen Vampir zu Schlagschaden werden und die Schadensminderung für Schlagschaden verwenden; dieselbe Schusswaffe gegen jemand anderen oder eine Klinge gegen diesen Vampir behält ihre gewöhnliche Art. Der ursprüngliche _Schadenstyp_ des Angriffs bleibt für Resistenz und Immunität unverändert. Jeder Schadensbestandteil verwendet seine eigene Art und die Tags des Angriffs. Der Kampfdatensatz und das Protokoll zeigen die ursprüngliche und die umgeordnete Art, und die Schadensvorhersage liest dieselbe Regel. Eine einfache Kreatur ohne Bogen kann einen konstanten Verweis erfüllen, aber keine Bogenwerte für diese Regeln liefern; gib ihr dafür einen Kreaturenbogen. Nur der neue Schlüssel `remap` braucht **Capability API 1.148**; ältere Zuordnungen von Schadensarten behalten ihre bisherige Kompatibilität.

<a id="initiative-that-attacks-move"></a>
#### Initiative, die Angriffe verschieben

Manche Pool-Systeme führen die Initiative den ganzen Kampf über als Zahl und lassen Angriffe sie verschieben: Eine Angriffsart nimmt sie dem Ziel weg, eine andere gibt die eigene des Angreifers als Schaden aus, und ein Kämpfer, dessen Initiative auf einen festgelegten Wert fällt, bricht zusammen. Ein `dice-pool`-Kampf kann das ausdrücken (Capability API 1.48):

```json
"initiative": {
  "pool": { "abilityMod": "nerve" },
  "plus": 3,
  "resource": {
    "base": 3,
    "styles": [
      { "id": "press", "label": "Press", "takes": { "gain": 1 } },
      { "id": "telling", "label": "Telling blow", "spends": { "onMiss": [[0, 1], [6, 2], [11, 3]] } }
    ],
    "crash": { "at": 0, "condition": "reeling", "bonus": 5, "recoverAfter": 3 }
  }
}
```

- **Die Eröffnung.** Jeder wirft zu Kampfbeginn `pool` Würfel, und die Erfolge plus `plus` sind seine Zahl. `resource` braucht daher `pool`: Ein summierter Initiativewurf legt nur die Zugreihenfolge fest. Das `initiativeModifier` einer Kreatur ist ihr Pool, weil jede Zahl, die ein Pool-Kampf addiert, aus Würfeln besteht. Die Zahl bleibt erhalten: Sie wird nie neu geworfen (`each` wird neben `resource` abgelehnt), und zu Beginn jeder Runde wird die Reihenfolge nach den aktuellen Zahlen sortiert.
- **Stile.** Jeder Angriff (eine Angriffszeile, eine Fähigkeit oder ein Katalogeintrag, der zum Treffen würfelt und Schaden verursacht, eine Kreaturenaktion, die das tut, und eine aus anderen Aktionen zusammengesetzte Aktion) wird einmal pro Stil angeboten, und ein Spieler wählt den Stil vor dem Ziel. Bis zu vier Stile; jeder nimmt oder gibt aus, und mindestens einer nimmt. Eine Wahl ohne Stil erfolgt im ersten; eine Wahl in einem Stil, in dem der Angriff nicht angeboten wird, wird abgelehnt. Ein Angriff behält den Stil, in dem er ausgeführt wurde, bis er vorbei ist, auch wenn eine Antwort die Zahl seines Urhebers ändert, bevor er trifft.
- **Ein nehmender Stil.** Bei einem Treffer wird der Schaden wie üblich geworfen (die zusätzlichen Würfel aus dem Treffer, die Würfel der Waffe, Schadensminderung nach Art, automatische Erfolge), und der Schaden wird von der Initiativezahl des Ziels statt von seiner Gesundheit abgezogen. Der Angreifer gewinnt diese Menge plus `gain`.
- **Ein ausgebender Stil.** Wird nur angeboten, solange die Zahl des Angreifers über der Zusammenbruchsgrenze liegt (0 ohne `crash`), und nie für eine aus anderen Aktionen zusammengesetzte Aktion, weil die Zahl für einen einzelnen Schlag ausgegeben wird. Bei einem Treffer entspricht die Anzahl der Schadenswürfel der Zahl des Angreifers zum Zeitpunkt des Angriffs. Sie werden gegen den Schadenszielwert gewürfelt. Sonst zählt nichts: keine Waffenwürfel, keine zusätzlichen Würfel aus dem Treffer, keine automatischen Erfolge und keine Schadensminderung. Der Treffer markiert Gesundheit mit der eigenen Schadensart des Angriffs. Hat der Angriff mindestens ein Ziel getroffen, kehrt die Zahl des Angreifers danach zu `base` zurück. Hat er alle Ziele verfehlt, verliert der Angreifer die Menge, die `onMiss` für seine Zahl zum Zeitpunkt des Angriffs vorgibt. `onMiss` ist eine Stufentabelle aus aufsteigenden Paaren `[at least, lose]`. Unterhalb der ersten Stufe geht nichts verloren.
- **Zusammenbruch.** Fällt die Zahl eines Kämpfers auf `crash.at` oder darunter, ist er zusammengebrochen. Er erhält die `condition` (einen deiner eigenen Zustände, optional), und wer den Zusammenbruch verursacht hat, erhält `bonus`. Lässt ein Fehlschlag den Angreifer zusammenbrechen, bekommt niemand den Bonus. Ein zusammengebrochener Kämpfer kann keinen ausgebenden Stil nutzen. Der Zusammenbruch endet und der Zustand wird entfernt, sobald seine Zahl wieder über `crash.at` steigt, nach `recoverAfter` seiner eigenen Züge (seine Zahl kehrt zu Beginn dieses Zuges zu `base` zurück) oder wenn der Kampf endet. Ein Kämpfer mit einem Eröffnungswurf von `crash.at` oder niedriger beginnt den Kampf zusammengebrochen. `base` muss höher als `crash.at` sein, sonst würde die Rückkehr zu `base` ihn erneut zusammenbrechen lassen.

Das Menü zeigt für jeden Stil eine eigene Vorhersage: die Trefferchance und wie viel Initiative ein nehmender Stil nehmen oder welchen Schaden ein ausgebender verursachen würde. Die Statusanzeige zeigt die Zahl aller Beteiligten, und das Protokoll nennt jede Änderung samt Grund: „Ada gewinnt 5 Initiative für den Zusammenbruch von Rats und steht bei 14.“ Die Auswahl der Engine wägt einen Schlag im nehmenden Stil einen Zug voraus ab: erst nehmen und dann ausgeben gegen jetzt ausgeben und danach erneut von `base` aus.

<a id="a-fight-thrown-in-symbol-dice-symbol-pool"></a>
### Ein Kampf mit Symbolwürfeln: `symbol-pool`

Ein `symbol-pool`-Regelsatz liest Symbole statt Zahlen, und seine Kämpfe können das ebenfalls. Die Engine führt damit den gesamten Kampf aus, ohne den Game Master zu fragen, was ein Vorteil bewirkt. `"kind": "symbol-pool"` setzt voraus, dass `resolution.kind` den Wert `"symbol-pool"` hat und liest den Bogen so, wie deine Symbolproben es bereits tun:

- Ein Trefferwert gibt die Würfel des Angreifers an. Auf einem Bogen besteht die Zahl einer Angriffszeile aus ihrem Attribut und den Rängen ihrer Fertigkeit zusammen: Die größere Zahl gibt an, wie viele Würfel geworfen werden, die kleinere, wie viele davon aufgewertet werden, so wie `pool.build: "larger-upgraded"` eine Probe zusammenstellt. Eine Kreaturenaktion gibt das mit `toHit` (ihren Würfeln) und `upgrades` (wie viele davon aufgewertet werden) an. Das braucht einen Pool mit einem `upgrade`-Würfel, der nicht mit `sum` zusammengestellt wird.
- `defense` gibt an, wie viele Schwierigkeitswürfel gegen die Würfel des Angreifers geworfen werden. Die `defense` einer Kreatur ist ihre eigene Anzahl davon. Deckung und der Modifikator eines Zustands auf `defense` fügen Schwierigkeitswürfel hinzu.
- Der Modifikator eines Zustands auf Angriffe, Rettungswürfe oder Proben sowie der von deinem `penaltyFrom` genannte Wundabzug sind Verstärkungswürfel, wenn sie helfen, und Komplikationswürfel, wenn sie behindern. Sie sind daher `flat`-Zahlen; ein gewürfelter Modifikator (`dice`) wird abgelehnt. Ein Wurf mit Nachteil (große Entfernung, Nachteil durch einen Zustand) wirft einen weiteren Komplikationswürfel, ein Wurf mit Vorteil einen weiteren Verstärkungswürfel.
- Netto-Erfolge (so viele, wie dein `success.needed` angibt) lassen einen Schlag treffen. Die Zahl eines Rettungswurfs steht für seine Würfel, seine Schwierigkeit für die gegnerischen Würfel. Eine vergleichende Probe wirft die Würfel beider Seiten, und die mit mehr Netto-Erfolgen gewinnt. Initiative darf als Pool geworfen werden (`initiative.pool`); ihre Netto-Erfolge sind die Zahl.
- Schaden wird wie in einem `attack-vs-defense`-Kampf addiert. Jeder Netto-Erfolg fügt einem Treffer `damage.perSuccess` (eins) hinzu, entweder jeder Erfolg (`"counts": "all"`) oder nur die über die zum Treffen nötigen hinaus (`"beyond"`). Die Schadensminderung des Ziels wird vom gesamten Schlag abgezogen, nie unter null.
- Es gibt weder Patzer noch eine Verdopplung eines Schadenswurfs. Ein kritischer Treffer wird durch eine Ausgabe gekauft.

Was die Symbole bewirken, legt der `symbols`-Block fest:

```json
"symbols": {
  "damage": { "perSuccess": 1, "counts": "all" },
  "soak": { "all": { "derived": "soak" } },
  "spends": [
    { "id": "boost", "label": "Boost an ally", "by": "attacker", "symbol": "a", "cost": 1, "boost": { "dice": 1, "on": "attacker-ally" } },
    { "id": "crit", "label": "Critical", "by": "attacker", "symbol": "a", "cost": 2, "when": "hit", "critical": true, "condition": { "id": "injured", "on": "target", "rounds": 3 } },
    { "id": "triumph", "label": "Triumphant blow", "by": "attacker", "symbol": "t", "cost": 1, "when": "hit", "critical": true, "damage": 2 },
    { "id": "strain", "label": "Overextend", "by": "target", "symbol": "h", "cost": 2, "track": { "id": "strain", "by": 1, "on": "attacker" } },
    { "id": "setback", "label": "Opening", "by": "target", "symbol": "h", "cost": 1, "setback": { "dice": 1, "on": "attacker" } },
    { "id": "despair", "label": "Weapon slips", "by": "target", "symbol": "d", "cost": 1, "condition": { "id": "disarmed", "on": "attacker" } }
  ]
}
```

- `soak`: Was ein Ziel von jedem Treffer abzieht, von seinem Bogen gelesen. `all` ist ein Wertverweis für jede Schadensart und `byKind` einer je Art deiner Gesundheitsleiste, der für seine Art Vorrang vor `all` hat. Eine Kreatur gibt ihre eigene Schadensminderung als `soak: { "all": 2 }` an; dafür muss dieses `soak` deklariert sein.
- `spends`: Bis zu 16 Optionen, die mit den nach einem Angriffswurf übrig gebliebenen Symbolen gekauft werden können. Für `cost` Einheiten von `symbol` wird eine Option einmal gekauft, und `max` (eins) sagt, wie oft ein Wurf sie kaufen darf. Eine Ausgabe, die eine `condition` oder einen `critical` gibt, wirkt einmal, ihr `max` bleibt also eins. Keine zwei Ausgaben legen bei demselben Wurf denselben Zustand (oder zwei derselben `oneAtATime`-Art) demselben Ziel auf. Eine Ausgabe wird nicht gekauft, wenn sie nichts bewirken würde: Ihr Zustand kann nicht auferlegt werden (das Ziel ist immun oder hat schon einen Zustand dieser Art), oder ihre Leiste hat keinen Platz für einen ganzen Schritt in diese Richtung (Platz, den eine frühere Ausgabe desselben Wurfs bereits verbraucht haben kann). `by` sagt, welche Seite sie wählt: Der Angreifer gibt die ihm günstigen Symbole aus (Vorteil, Triumph), das Ziel die ihm günstigen (Bedrohung, Verzweiflung). Ein bestimmtes Symbol kann nur von einer Seite ausgegeben werden. Erfolge können nie für eine Ausgabe verwendet werden, weil sie bereits über den Treffer entscheiden und seinen Schaden erhöhen.
- `when`: Wird nur bei einem `hit`, nur bei einem `miss` oder bei beidem gekauft (`any`, der Standard). `damage` (Schaden, der vor der Schadensminderung zum Treffer hinzukommt) und `critical` (der Treffer ist kritisch, sodass eine Klausel mit `onCritical` greift und das Protokoll ihn als kritisch ausweist) brauchen `"when": "hit"` und `"by": "attacker"`.
- Was eine Ausgabe bewirkt, beliebig kombiniert: `condition` legt jemandem einen deiner Zustände auf, für `rounds` oder bis etwas ihn beendet; `track` verschiebt eine einfache Live-Leiste um `by` (Anstrengung, Stress), nie die Gesundheitsleiste; `boost` und `setback` fügen dem nächsten Wurf des Betroffenen in diesem Kampf so viele Würfel hinzu, die dieser Wurf verbraucht. `on` ist `attacker`, `target`, `attacker-ally` oder `target-ally`. Ein Verbündeter ist der nächste dieser Seite, der einen Zug macht; eine Ausgabe, für die es keinen solchen Verbündeten gibt, wird nicht gekauft.
- `worth`: Optional. Der Wert, den die KI der Ausgabe in Schadenspunkten beimisst. Ohne Angabe berechnet die Engine ihn aus den Wirkungen: Schaden zählt seine Punkte, ein Zustand ist zwei wert, ein Würfel auf den nächsten Wurf etwas mehr als einen halben, ein Leistenschritt einen halben. Diese Werte zählen, wenn die Wirkung der Gegenseite schadet oder wenn sie auf der eigenen Seite des Wählenden eine Leiste senkt oder einen Verstärkungswürfel hinzufügt. Eine Ausgabe, die ihrem Wählenden nichts wert ist, wird nie gekauft.

Die Engine kauft für jede Seite die Ausgaben, die für ihre vorhandenen Symbole am meisten wert sind, für Spieler wie für Gegner, und nennt jede im Protokoll. Ein Spieler kann die Ausgaben stattdessen selbst wählen. Ist auf dem Kampfbildschirm „Choose my own symbol spends“ angekreuzt, hält der Kampf an, sobald ein Wurf einem seiner Gruppenmitglieder eine Ausgabe ermöglicht. Der Spieler kann dann Ausgaben einzeln auswählen, die Engine den Rest wählen lassen oder nichts weiter ausgeben. Seine Wahl unterliegt denselben Regeln wie die der Engine (Kosten, `max`, `when` und was tatsächlich wirken würde). Für alle anderen wählt weiterhin die Engine. Ein Regelsatz braucht dafür nichts. Symbole, die niemand ausgibt, bleiben auf dem Wurf, damit der Game Master sie erzählen kann. Die Menüvorhersage zählt jeden möglichen Ausgang des Wurfs: die Trefferchance und den Schaden eines Treffers mit seinen Erfolgen und Ausgaben nach Schadensminderung. Die KI bewertet jeden Angriff danach und zieht ab, was die Ausgaben der Gegenseite sie kosten würden.

**Was beim Game Master bleibt.** Die Kosten einer Ausgabe gehören dem Regelsatz, nicht der einzelnen Waffe. Eine Waffe kann daher keinen eigenen kritischen Wert haben: Du schreibst den kritischen Treffer als Ausgabe, die alle Waffen teilen. Auf Tabellen für kritische Treffer würfelt der Game Master. Vorteil auf einem Rettungswurf, einer Probe oder einer vergleichenden Probe kauft nichts: Nur der Wurf eines Angriffs wird ausgegeben. Eine Aufwertung der Schwierigkeitswürfel im Kampf ist nicht umgesetzt.

<a id="saves-conditions-and-dying"></a>
## Rettungswürfe, Zustände und Sterben

Diese Abschnitte erklären, wovor ein Rettungswurf schützt, wie Zustände mit einem Zahlenwert funktionieren und wie das Sterben funktioniert.

<a id="saves-against-conditions-damage-or-magic"></a>
### Rettungswürfe gegen Zustände, Schaden oder Magie

Ein Modifikator mit `to: "saves"` kann `against` tragen. Es braucht mindestens eines von `conditions` (Zustands-IDs des Bogens), `damage` (Schadensarten) oder `magic: true`. Eine einzelne Übereinstimmung genügt. Setzt du zusätzlich `saves`, muss der Rettungswurf auch zu `saves` passen. Verwende den `mode: "advantage"` des Modifikators, nicht `effects`, um Vorteil auf diese Weise einzugrenzen. Diese Modifikatoren funktionieren bei Zuständen, bei erreichten Stufen von Leisten oder abgeleiteten Werten und bei Gegenstandswirkungen. Für Rassenmerkmale leitest du einen Wert aus der Rassenwahl des Bogens ab und hängst den Modifikator an eine Stufe, die erreicht ist, wenn dieser Wert 1 ist. Beispielmodifikatoren:

```json
[
  {
    "$comment": "Dwarven Resilience",
    "to": "saves",
    "mode": "advantage",
    "against": { "conditions": ["poisoned"], "damage": ["poison"] }
  },
  { "$comment": "Fey Ancestry", "to": "saves", "mode": "advantage", "against": { "conditions": ["charmed"] } },
  {
    "$comment": "Gnome Cunning",
    "to": "saves",
    "saves": ["int_save", "wis_save", "cha_save"],
    "mode": "advantage",
    "against": { "magic": true }
  }
]
```

Brave verwendet `conditions: ["frightened"]`. Magic Resistance verwendet `magic: true` ohne `saves`, an einer aus dem Bogen abgeleiteten Stufe oder einer Leistenstufe einer Kreatur. Das `applies` einer Aktion zählt, auch wenn der Rettungswurf den Zustand verhindert; ihr Schaden umfasst jeden `plus`-Bestandteil. Schadensnamen werden ohne Beachtung der Groß- und Kleinschreibung abgeglichen. Magie bedeutet die Qualität `"magical"` aus 1.101: `mechanics.qualities` eines Katalogeintrags (auch ohne Schaden), `damage.qualities` einer Kreaturenaktion oder die Tags einer Gegenstandswaffe. Ein Zauber muss diese Qualität tragen; sein Name oder sein Katalog allein macht ihn nicht magisch. Ein Rettungswurf zum Beenden eines Zustands, einschließlich `saveWhenDamaged` und `saveEnds.at: "damaged"`, richtet sich nur gegen diesen Zustand. Konzentrations- und Todesrettungswürfe richten sich gegen nichts. Außerhalb eines Kampfes tragen Rettungswurfanforderungen des Game Master weder eine strukturierte Quelle noch einen Zustand; `against` passt nie auf solche Anforderungen. Bogen, Gegenstandsdetails, Kampfdetails und die Bogenzusammenfassung des Game Master zeigen diese Einschränkungen. Erfordert schemaVersion 2 und capabilityApi 1.134 oder neuer.

<a id="conditions-with-a-value"></a>
### Zustände mit einem Wert

Manche Zustände haben einen Zahlenwert: frightened 2 legt -2 auf Würfe, und slowed 1 nimmt einem Zug eine Aktion. Gib dem Zustand einen `value`, und der Kampf merkt sich die Zahl, zählt sie herunter und zeigt sie an. Die folgenden Schlüssel sind optional. Sie brauchen Capability API 1.860, und ein Paket, das einen davon ausliefert, deklariert das.

Dieses Beispiel gilt für ein erfundenes System. Dread hat einen Wert bis 4 und sinkt um 1, wenn der Zug seines Betroffenen endet. Mire nimmt für jeden Punkt eine Aktion. Beides sind Zustände, die der Bogen auflistet, und `action` ist das erste Budget in `combat.economy`.

```json
{
  "conditions": [
    {
      "condition": "dread",
      "value": { "max": 4, "decreases": { "at": "turn-end", "by": 1 } },
      "modifiers": [
        { "to": "attacks", "perValue": -1, "kind": "status" },
        { "to": "saves", "perValue": -1, "kind": "status" },
        { "to": "checks", "perValue": -1, "kind": "status" },
        { "to": "defense", "perValue": -1, "kind": "status" }
      ]
    },
    {
      "condition": "mire",
      "value": { "max": 3 },
      "budgets": [{ "budget": "action", "perValue": -1 }]
    }
  ]
}
```

#### Die Zahl

- **`value`** hält eine ganze Zahl von 1 bis `max`, und `max` liegt zwischen 1 und 100. `decreases` senkt sie um `by` (1 bis `max`), wenn der Zug seines Betroffenen beginnt oder endet, und bei 0 ist der Zustand vorbei. Alle `rounds` und jeder Rettungswurf, mit denen der Zustand auferlegt wurde, laufen wie immer. Ein Zustand mit einem `value` nimmt weder `stacks` noch `oneAtATime`, denn er ist bereits eine einzige Zahl.
- **`perValue`** ist eine feste Änderung, mit der Zahl multipliziert, bei dread 2 ergibt `-1` also -2. Sie steht an einem Modifikator anstelle von `flat`, von -100 bis 100, und an einem `budgets`-Eintrag anstelle von `flat`, von -10 bis 10. Sie wird abgelehnt an einem Modifikator, der auch `flat`, `dice`, `times`, `mode` oder `atLeast` hat, und an einem Zustand ohne `value`. Eine Stufe oder ein Gegenstand hat keine eigene Zahl, also schreiben sie `flat`.
- **Ein Budget wird gekürzt, wenn ein Zug beginnt.** Mire 1 nimmt seine Aktion, wenn der nächste Zug seines Betroffenen beginnt, nie mitten in einem Zug, sodass eine Aktion, die ein Zustand oder ein Verbündeter mitten im Zug übergeben hat, nicht davon aufgezehrt wird.
- **Auferlegen.** `applies` nimmt `"value": 2`, eine einfache ganze Zahl von 1 bis 100, die nicht über dem `max` des Zustands liegt. Derselbe Schlüssel akzeptiert auch eine Zahl, die vom Bogen des Wirkenden gelesen wird, und beide Formen funktionieren. Ohne Zahl wird der Zustand mit 1 auferlegt.
- **Erneut auferlegen.** Die höhere Zahl zählt, und Zahlen addieren sich nie. Dread 1 auf dread 3 lässt dread 3. Bei gleicher Zahl bleibt die, die länger hält. Zwei gleiche Zahlen, die auf verschiedene Weise enden, etwa die eine durch einen Rettungswurf und die andere durch ihre Runden, bleiben beide, bis beide vorbei sind.
- **Zwei Dauern.** Ein niedrigerer Wert mit längerer Dauer bleibt im Hintergrund erhalten. Mire 2 für 1 Runde zusätzlich zu mire 1 für 6 Runden zählt als mire 2. Nach dieser Runde gilt für die übrigen 5 Runden mire 1. Die Runden und das Herunterzählen des niedrigeren Werts laufen gleichzeitig mit denen des höheren Werts. Sobald der höhere endet, wird der niedrigere wirksam.
- **Was endet.** Endet eine Wirkung von selbst (durch ihre Runden, ihren Rettungswurf, das Zu-Boden-Gehen ihrer Quelle oder das Ende der Konzentration), wird nur ihr eigener Wert entfernt, und der Wert im Hintergrund wird wirksam. Eine Heilung entfernt den gesamten Zustand einschließlich der Werte im Hintergrund.

<a id="numbers-of-one-kind"></a>
#### Zahlen derselben Art

Bei einem einzelnen Wurf addieren sich zwei Abzüge derselben Art nicht. Gib jedem Modifikator ein `kind`, einen Namen, den dein Regelsatz wählt, und jede Art zählt ihren besten Bonus und ihren schlechtesten Abzug. Ein Bonus und ein Abzug derselben Art zählen beide. Arten werden nur am Namen unterschieden, also addieren sich `"status"` und `"item"`, und ebenso ein Modifikator ohne `kind`.

```json
{
  "conditions": [
    { "condition": "cowed", "modifiers": [{ "to": "attacks", "flat": -2, "kind": "status" }] },
    { "condition": "bolstered", "modifiers": [{ "to": "attacks", "flat": 1, "kind": "status" }] },
    { "condition": "cursed", "modifiers": [{ "to": "attacks", "flat": -1 }] }
  ]
}
```

Ein Kämpfer, der cowed, bolstered und cursed ist, bekommt -2 und +1 für status, also -1, und das -1 des Fluchs, das keine Art hat: insgesamt -2. Cowed und dread zusammen nehmen das Schlechtere der beiden.

- Einschränkungen gelten zuerst. Ein Abzug, der nur für Fernangriffe gilt, wird nur bei einem Fernangriff mit anderen Abzügen verglichen.
- Bei Schaden werden Modifikatoren derselben Art innerhalb einer Schadensart verglichen. Ein Modifikator, der keinen `damageType` nennt, addiert sich zur eigenen Art des Schlags, konkurriert also bei einem Feuerschlag mit einem, der Feuer nennt.
- `kind` steht an einem Modifikator mit einem festen Wert oder `perValue` eines Zustands, einer Stufe oder eines Gegenstands und an den Modifikatoren des eigenen `contextual` eines Eintrags. Es wird neben `dice`, `times`, `diceTimes`, `criticalDice`, `mode`, `add`, `atLeast` und `rescue` abgelehnt, und es braucht ein `flat` oder ein `perValue`.
- Der Abzug von `multipleAttack` hat keine Art, er addiert sich also immer.
- Ein Wurf nennt nur den Abzug, der gezählt hat: „14 + 9 - 2 (Dread 2) = 21“.

#### Ergebnisse, die einen Zustand auferlegen

Ein `applies`-Eintrag darf `on` tragen, die IDs der Bereiche (`resolution.outcomes.tiers`) des Rettungswurfs der Aktion, bei denen er auferlegt wird, ein gelungener Rettungswurf eingeschlossen. Ohne `on` wird ein Eintrag auferlegt, wenn der Rettungswurf misslingt. Er braucht `attackRoll.outcomes` auf `"resolution"` (siehe [Vier Erfolgsgrade](#four-degrees-of-success)), und er gilt nur für eine Aktion, die einen Rettungswurf würfelt.

Eine erfundene Kreaturenaktion, Wail, die bei jedem Ergebnis eine andere Zahl dread auferlegt. Ein kritischer Fehlschlag lässt das Ziel außerdem eine Runde lang fliehen:

```json
{
  "id": "wail",
  "name": "Wail",
  "budget": "action",
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "none" },
  "applies": [
    { "condition": "dread", "value": 1, "on": ["success"], "duration": "instant" },
    { "condition": "dread", "value": 2, "on": ["failure"], "duration": "instant" },
    { "condition": "dread", "value": 3, "on": ["critical_failure"], "duration": "instant" },
    { "condition": "fleeing", "on": ["critical_failure"], "duration": { "rounds": 1 } }
  ]
}
```

Ein kritischer Erfolg legt nichts auf. Derselbe Zustand darf mehrfach aufgeführt werden, wenn jeder Eintrag sein `on` nennt, und für denselben Zustand darf kein Bereich zweimal genannt werden.

#### Außerhalb eines Kampfes

- **Auf dem Bogen.** Die Zahl wird mit dem Zustand gespeichert, und ein Kampf beginnt mit der Zahl, die der Bogen hält. Ein Zustand, der jeden Zug herunterzählt, wie dread es tut, endet mit dem Kampf, wie jeder Zustand mit einer Dauer in Runden. Einer, der weder `decreases` noch eine Dauer in Runden hat, behält danach seine Zahl.
- **Der Game Master** setzt die Zahl mit `[sheet: who="Name" op="condition" condition="Dread" state="on" value="2"]`. Anders als ein Zauber setzt das die Zahl genau, es kann sie also auch senken. Bei einem Zustand ohne `value` wird das `value` des Befehls ignoriert, und er funktioniert wie bisher.
- **Der Bogenbildschirm** gibt einem Zustand mit einem Wert eine Zahl zum Erhöhen oder Senken.
- **Proben außerhalb eines Kampfes** lesen dieselben Abzüge und dieselbe Regel für Arten.

#### Grenzen

- `kind` gilt nur für Modifikatoren. Ein Bonus, der schon in der eigenen Zahl eines Bogens steckt, etwa Rüstung in der Verteidigung, hat keine Art.
- Solange der Kampf läuft, würfelt ein Wert im Hintergrund keine Rettungswürfe, bis er wirksam wird. Wenn der Kampf endet, werden Rettungswürfe, die Erfolge oder Fehlschläge zählen, auch für wartende Zahlen gewürfelt.
- Ein Bannzauber nimmt jede Zahl weg, die seine Zauber auferlegt haben, auch eine wartende, und lässt die Zahlen, die etwas anderes auferlegt hat.
- Außerhalb eines Kampfes behält der Bogen für jeden Zustand einen Wert und eine Dauer. Eine höhere Zahl, die für einige Tage auferlegt wird, ersetzt eine niedrigere, und der Zustand endet, wenn diese Tage vorbei sind, auch wo die niedrigere keine Zeitbegrenzung hatte. Von zwei Dauern bei demselben Wert behält der Bogen die, die mehr ganze Tage hält, wenn jeder Tag mit Rasten verbracht wird, und bei Gleichstand die, die länger hält, wenn kein Tag so verbracht wird.
- Zwei Zauber eines Wirkenden bei derselben Stufe werden von einem Bannzauber auf einen von ihnen nicht unterschieden, sodass beide Zahlen verschwinden können.
- `raisesMax` wird bei einem Zustand mit einem Wert abgelehnt. Erhöhe das Gesundheitsmaximum mit einem eigenen Zustand.
- Bei `appliesOneOf` wird ein Zustand einmal aufgeführt, mit jedem Ergebnis in seinem `on`. Derselbe Zustand darf ein Ergebnis nicht zweimal nennen, egal wie ihre `paidSteps` sind. Bei `sustains` kann ein Zustand bei verschiedenen Ergebnissen nicht verschieden lange halten.
- Ein Befehl des Game Masters während eines Kampfes wird beim nächsten Schritt des Kampfes durch die eigenen Werte des Kampfes überschrieben, wie bei jedem Bogenwert.

<a id="dying-as-one-counter"></a>
### Sterben als ein Zähler

Manche Systeme führen das Sterben als eine einzige Zahl, die steigt und fällt, statt als zwei Zähler für Würfe. `combat.dying` mit `kind: "value"` (Capability API 1.875) wendet diese Regel im Kampf an, und der Bogen speichert das Ergebnis. Der Block nennt drei laufende Leisten deines Bogens und die Zahlen, die die Regel verwendet:

```json
"dying": {
  "kind": "value",
  "track": "dying",
  "wounded": "wounded",
  "doomed": "doomed",
  "diesAt": { "derived": "dies_at" },
  "down": { "normal": 1, "critical": 2 },
  "recovery": { "dice": { "count": 1, "sides": 20 }, "dc": 10 },
  "damageWhileDown": { "normal": 1, "critical": 2 },
  "condition": "unconscious",
  "movesInitiative": true,
  "rescue": { "pool": "hero_points" }
}
```

| Schlüssel | Wirkung |
| --- | --- |
| `track` | Der Zähler, den ein niedergestreckter Charakter trägt. Erforderlich. |
| `wounded` | Optional. Ein zweiter Zähler: Jedes Mal, wenn das Sterben endet, steigt er um 1, außer es endet durch eine `rescue` oder durch eine Heilung, die `sparesWounded` sagt. Ein Charakter, der erneut fällt, beginnt entsprechend höher zu sterben. |
| `doomed` | Optional. Ein dritter Zähler, der die Zahl senkt, bei der der Zähler tötet. Er wird gelöscht, wenn der Charakter stirbt. |
| `diesAt` | Wo der Zähler tötet: eine ganze Zahl von 1 bis 20 oder ein Wert, den dein Bogen berechnet, sodass ein Talent ihn anheben kann. |
| `down` | Der Wert, auf den der Zähler gesetzt wird, wenn ein Treffer den Charakter zu Boden bringt, und der Wert bei einem kritischen Treffer. Jeweils von 1 bis 10. |
| `recovery` | Die schlichte Probe zu Beginn jedes Zuges des Charakters: ein Würfel (`count` ist immer 1) mit `sides` von 2 bis 1000, gegen `dc` plus den aktuellen Zähler. `dc` ist eine ganze Zahl von 1 bis 100 oder ab Capability API 1.876 ein Wert, den dein Bogen berechnet, sodass ein Talent ihn senken kann. |
| `damageWhileDown` | Wie weit ein Treffer den Zähler anhebt, solange der Charakter am Boden liegt, und wie weit ein kritischer Treffer. |
| `condition` | Optional. Der Zustand, in dem der niedergestreckte Charakter ist. |
| `movesInitiative` | Optional, nur `true`. Ein Charakter, der fällt, ist direkt vor dem Zug an der Reihe, in dem er gefallen ist. |
| `rescue` | Optional (Capability API 1.876). `pool` nennt einen laufenden Pool, etwa Heldenpunkte, der ganz ausgegeben wird, um den Charakter am Leben zu halten, wenn der Zähler ihn töten würde. Es darf nicht der Pool sein, in dem die Gesundheit liegt. |

`track`, `wounded` und `doomed` müssen drei verschiedene einfache lebende Leisten sein. Eine Wundleiste wird abgelehnt, ebenso eine Leiste, die verborgen sein kann, und die Leiste, auf der die Gesundheit liegt. Jede zählt ab 0, daher werden ein `min` oder `default` ungleich 0 abgelehnt, ebenso ein `startFrom`. Ein festes `diesAt`, geschrieben als Zahl oder als `const`, muss eine ganze Zahl von 1 bis 20 sein und darf das Maximum von `track` nicht überschreiten. Ein `diesAt`, das dein Bogen berechnet, wird auf dieses Maximum gekappt; gib der Sterbeleiste daher ein Maximum, das mindestens so hoch ist wie die höchste Grenze, die `diesAt` ergeben kann. Sonst kann der Zähler die Grenze nicht ablesen, und ein Charakter an der Grenze sähe aus wie einer knapp davor.

Ein `recovery.dc`, das dein Bogen berechnet, wird bei jeder Probe vom Bogen des sterbenden Charakters selbst gelesen. Ein Bruchteil wird auf eine ganze Zahl abgeschnitten, und das Ergebnis wird zwischen 1 und 100 gehalten. Gibt der Bogen gar keine Zahl her, ist `dc` 1.

#### Was mit einem Sterbenden geschieht

Was ein Kampf damit macht, für ein Gruppenmitglied mit Bogen:

| Augenblick | Ergebnis |
| --- | --- |
| Auf 0 gefallen | Der Zähler geht auf `down.normal`, nach einem kritischen Treffer oder einem eigenen kritischen Fehlschlag des Charakters bei einem Rettungswurf gegen Schaden, der durchgekommen ist, auf `down.critical`; dazu kommt Verwundet. Der `condition` wird ihm angelegt, außer der Sturz tötet ihn. |
| Gefallen, mit `movesInitiative` | Sein Zug rückt direkt vor den Zug, in dem er gefallen ist, die erste Probe liegt also eine Runde entfernt. Niemand verliert oder wiederholt einen Zug. Wo die Initiative eine `resource` ist oder in jeder Runde neu geworfen wird (`each`), richtet sich die nächste Runde stattdessen nach diesen Zahlen, die Probe kann also früher kommen. |
| Beginn seines Zuges | Die Erholungsprobe. Den Schwierigkeitsgrad zu erreichen ist ein Erfolg, ihn zu verfehlen ein Fehlschlag. Liegt das Ergebnis um 10 oder mehr darüber oder darunter, ist es kritisch. Die höchste Augenzahl des Würfels hebt das Ergebnis um eine Stufe, die niedrigste senkt es um eine Stufe. Der Zähler ändert sich um -2, -1, +1 oder +2. |
| Am Boden verletzt | Der Zähler steigt um `damageWhileDown.normal`, nach einem kritischen Treffer oder einem solchen kritischen Fehlschlag um `.critical`. Verwundet wird nicht noch einmal addiert. |
| Der Zähler erreicht 0 durch eine Probe, oder jemand stabilisiert ihn | Verwundet steigt um 1. Er hat weiterhin 0 Gesundheit und behält den `condition`, und er macht keine Proben mehr. |
| Verletzt, solange er bei 0 stabil ist | Das Sterben beginnt von Neuem, als wäre er gerade gefallen, Verwundet eingeschlossen. |
| Über 0 geheilt | Der `condition` fällt ab, und er handelt in seinem nächsten Zug. Wer noch im Sterben lag, dessen Zähler geht auf 0, und Verwundet steigt um 1, außer die Heilung sagt `sparesWounded`. Wer schon stabil war, bekam sein Verwundet, als der Zähler 0 erreichte, und die Heilung lässt es, wie es ist. |
| Der Zähler erreicht `diesAt` abzüglich Verdammt | Der Charakter ist tot. Verdammt wird zuerst gelöscht, dann wird Sterbend als `diesAt` geschrieben, damit der Bogen weiterhin tot ausweist. |
| Der Zähler würde diese Grenze erreichen, mit `rescue` | Enthält der Pool mindestens 1, wird er ganz ausgegeben, und der Charakter lebt: Der Zähler geht auf 0, Verwundet bleibt, wie es ist, und er liegt stabil bei 0 Gesundheit, mit dem `condition`. Ist der Pool leer, stirbt er. |
| Verdammt senkt die Grenze auf 0 | Sofort tot. |

Einige Einzelheiten:

- **Der Zustand bleibt.** Solange jemand nach dieser Regel bei 0 ist, nimmt nichts den `condition` von ihm: weder Schaden noch eine ablaufende Dauer noch das Ende des Kampfes. Er fällt ab, wenn er über 0 geheilt wird. Ein anderer Zustand, der bei Schaden endet, endet weiterhin.
- **Das Sterben beginnt zuerst.** Jeder Schaden, den das Zu-Boden-Gehen danach verursacht, zählt als Schaden am Boden, etwa der Fall eines Fliegenden oder der Schaden durch einen Effekt, den seine Konzentration zurückgehalten hat.
- **Was eine Rettung durch den Pool abdeckt.** Sie wird immer ausgelöst, wenn der Zähler die Grenze erreichen würde: durch Zu-Boden-Gehen, einen Treffer am Boden, eine misslungene Erholungsprobe oder einen kritischen Fehlschlag bei der Ersten Hilfe. Sie geschieht von selbst, und das Protokoll nennt, was ausgegeben wurde. Wenn Verdammt die Grenze dorthin senkt, wo der Charakter steht, wird nichts ausgegeben, und er stirbt. Das gilt auch für einen Effekt, der sofort tötet; und bei einem Treffer, der ohnehin sicher tötet, wird nichts ausgegeben. Nach einer solchen Rettung lässt ein weiterer Treffer das Sterben von Neuem beginnen, wie bei jedem, der stabil ist.
- **Die Probe ist schlicht.** Effekte, die Rettungswürfe verändern, berühren sie nicht.
- **Mit 0 in den Kampf.** Ein Charakter, der den Kampf mit 0 Gesundheit beginnt, wird vom Bogen abgelesen: Ein Sterbend-Zähler über 0 bleibt erhalten, und ein Zähler von 0 gilt nur dann als stabil, wenn der Bogen die Stabil-Markierung trägt. Andernfalls beginnt er bei `down.normal` plus Verwundet zu sterben, als wäre er gerade gefallen. Ein Sterbend-Zähler an einem Charakter mit Gesundheit über 0 wird zu Kampfbeginn gelöscht, ohne dass Verwundet hinzukommt. Ein Gruppenmitglied, das eine Kreatur aus dem Bestiarium mit Bogen ist, folgt derselben Regel.
- **Gegner und Verbündete ohne Bogen.** Ein Gegner bei 0 scheidet aus wie in jedem Kampf, ebenso ein Verbündeter, der mit einem Werteblock ohne Bogen kämpft.
- **Niemand mehr auf den Beinen.** Der Kampf ist verloren, sobald niemand in der Party mehr steht, auch wenn ein Mitglied noch im Sterben liegt. Er geht nur weiter, solange ein sterbendes Mitglied ein `regenerates` hat, das bei 0 wirkt und es zu Beginn seines Zuges wieder auf die Beine bringen kann.
- **Sofortiger Tod.** Wie hart ein Treffer ist, tötet nach dieser Regel nie für sich allein. Ein Treffer tötet nur, wenn er den Zähler an seine Grenze bringt. `instantDeath` gehört zu `kind: "saves"` und wird hier nicht gelesen.
- **Held Ground.** Solange Held Ground aktiv ist, bleiben Charaktere, die dadurch zu Boden gehen, stabil. Endet es während eines Kampfes und bringt seine Freigabe sie auf 0, beginnen sie sofort zu sterben, und für das, was sie schulden, wird nichts gewürfelt (eine Freigabe, die sie nicht auf 0 bringt, tötet sie). Außerhalb eines Kampfes wird eine Schuld von Held Ground mit Todesrettungswürfen beglichen, die diese Regel nicht würfelt; der Game Master wird darauf hingewiesen und regelt es selbst, wie bei einem Regelsatz ohne Sterberegel.

Außerhalb eines Kampfes läuft dieselbe Regel für die Bogenbefehle des Game Masters, die Schaltfläche **Rest** (Rast), benutzte Gegenstände und Gegenstände, die bei Berührung verletzen. Wer bei 0 verletzt wird, dessen Sterbend steigt, und ebenso bei jedem Schaden, den ein Zustand im Lauf der Tage zufügt: Drei Tage, die ihn je verletzen, heben es dreimal, ob sie zusammen oder einzeln vergehen, und der Schaden, der ihn auf 0 bringt, lässt das Sterben beginnen. Heilung beendet es und hebt Verwundet, wenn er noch im Sterben lag, und ein toter Charakter wird durch einen schlichten Befehl weder geheilt noch durch Rast zurückgeholt. Innerhalb einer Antwort des Game Masters zählt ein Sturz nur einmal, wie auch immer er geschrieben ist: Sterbend steigt um die größere der beiden Zahlen, der vom Game Master von Hand geschriebenen und der der Regel selbst, nie um die Summe. Eigene Änderungen eines Spielers am Bogen lösen die Regel nicht aus, doch ein Bogen an seiner Grenze weist weiterhin tot aus. Gesundheit, die auf einer Leiste statt in einem Pool liegt, wird außerhalb eines Kampfes nicht abgerechnet, wie bei der Art mit Rettungswürfen.

`rescue` und `sparesWounded` wirken auch dort. Schäden werden in der Reihenfolge abgerechnet, in der sie geschrieben sind, sodass nach einer Rettung, die den Pool verbraucht, späterer Schaden auf einen leeren Pool trifft. Solange ein Charakter im Sterben liegt, nennt die Bogenzusammenfassung des Game Masters den Zähler mit seiner Grenze und die Zahl, die seine nächste Erholungsprobe erreichen muss: „Sterbend 2 von 4 (Erholungs-DC 12)“. Ein Charakter, der aus einem anderen Grund nicht mehr zu retten ist, etwa durch eine Stufe mit `defeats`, bekommt keine solche Zahl.

Was beim Game Master bleibt:

- Einen Pool auszugeben, um das Sterben zu beenden, bevor es tötet. `rescue` wirkt nur an der Grenze.
- Sofortiger Tod durch einen einzigen riesigen Treffer. Die Regel liest `instantDeath` nicht.
- Verwundet, das nach einer Behandlung oder einer Rast endet. Das geschieht außerhalb eines Kampfes.
- Nichttödliche Angriffe und Regeneration, die Sterbend unter dem Tod hält.
- Erholungsproben für Gegner.
- Erholungsproben in der Geschichte, die der Game Master würfeln kann, indem er Sterbend von Hand hoch- oder herunterschreibt.

Ein Regelsatz, der den Schlüssel verwendet, deklariert Capability API 1.875, und eine ältere Engine lehnt ihn ab. Ein vom Bogen gelesenes `recovery.dc`, `rescue`, `sparesWounded` sowie `recoveryDc` und `raisesDying` einer vergleichenden Probe brauchen 1.876.

<a id="first-aid-and-healing-that-spares-wounded"></a>
#### Erste Hilfe und Heilung, die Verwundet nicht erhöht

Erste Hilfe ist eine vergleichende Probe gegen die eigene Erholungszahl des sterbenden Charakters (Capability API 1.876). `recoveryDc` wird zu dem addiert, was er bei einer Erholungsprobe jetzt erreichen müsste:

```json
{
  "id": "first_aid",
  "label": "Administer First Aid",
  "budget": "actions",
  "actions": 2,
  "attacker": { "checks": ["medicine"] },
  "targets": "ally",
  "targetDying": true,
  "recoveryDc": 5,
  "onWin": { "stabilizes": true },
  "onCriticalLoss": { "raisesDying": 1 }
}
```

Bei jemandem mit Sterbend 2 und einem `dc` von 10 ist das eine Probe gegen 17. Ein Erfolg lässt ihn stabil zurück, und Verwundet steigt wie üblich um 1. Ein kritischer Fehlschlag hebt sein Sterbend um 1, was ihn töten oder eine `rescue` auslösen kann.

- **`recoveryDc`** ist eine Zahl von 0 bis 100. Es braucht `"targetDying": true` und eine Sterberegel mit `kind: "value"`, und es tritt an die Stelle von `defender`, `difficulty` und `defenderDc`. Der Kampf bietet die vergleichende Probe nur gegen jemanden an, der im Sterben liegt und noch nicht stabil ist.
- **`onCriticalLoss.raisesDying`** ist eine ganze Zahl von 1 bis 10. Es braucht dieselben zwei Dinge und einen Kampf mit vier Ergebnissen (`attackRoll.outcomes` auf `"resolution"`), wie alles in `onCriticalLoss`. Es darf allein stehen oder neben `appliesToActor`.
- **Benötigte Werkzeuge.** Ein getragener Gegenstand kann einen Zustand bei seinem Träger halten (`worn.keepsOn`), und das `actorHolds` der vergleichenden Probe kann diesen Zustand verlangen, sodass Erste Hilfe nur jemandem angeboten wird, der das Werkzeug zur Hand hat.

Eine Heilung, die das Sterben beendet, ohne Verwundet zu erhöhen, sagt `"sparesWounded": true`, an einem Katalogeintrag oder an der Nutzung eines Gegenstands. Dieser Schlüssel wird bei allem außer einem `heal` abgelehnt, ebenso in einem Regelsatz, dessen Sterberegel kein `wounded` hat.

<a id="turns-actions-and-contests"></a>
## Züge, Aktionen und vergleichende Proben

Diese Abschnitte erklären, was ein Zug verbrauchen darf und welche Manöver vergleichende Proben statt Angriffe sind.

<a id="later-attacks-and-actions-that-cost-more"></a>
### Spätere Angriffe und Aktionen, die mehr kosten

Manche Systeme geben einem Zug drei Aktionen, lassen manches zwei davon kosten und ziehen von jedem Angriff nach dem ersten einen Abzug ab. Zwei Gruppen von Schlüsseln drücken das aus, und beide brauchen Capability API 1.856. Diese Kostenregeln gelten für jeden Regelsatz, unabhängig davon, ob er einen dieser Schlüssel angibt:

- Eine Teleportation, gepaart mit einem freien Schlag, kostet, was die Teleportation kostet, wenn der Schlag zuerst kommt.
- Ein freier Zauber, über einen gewirkt, der andere vervielfacht, kostet, was dieser kostet.
- Eine Variante eines Zaubers ohne eigene Listenzeile – gewirkt von einer Kreatur, erlaubt von einem Zustand oder gespeichert in einem Gegenstand oder einer Kreatur – verbraucht das Budget der Liste ihres Zaubers.
- Der erwartete Schaden einer `sequence` lässt eine Folgeaktion aus, deren erster Angriff dieses Ziel nicht erreichen kann, und bei einer Kreatur am Boden einen Angriff, der nur in der Luft ausgeführt wird (`whileFlying`). Ein Gegner, der eine Aktion wählt, liest diese Zahl.
- Eine `sequence`, die nur aus `whileFlying`-Angriffen besteht, wird einer Kreatur am Boden nicht angeboten.

#### Ein Abzug auf spätere Angriffe

Schreib `multipleAttack` in `attackRoll`. Der erste Angriff eines Zuges nimmt keinen Abzug, der zweite den ersten Schritt, der dritte den zweiten Schritt, und der letzte Schritt wiederholt sich für jeden Angriff danach.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  }
}
```

- **Was als Angriff zählt.** Alles, was auf einen Treffer würfelt: eine Waffe, ein Zauberangriff, die Aktion einer Kreatur, jeder Angriff innerhalb einer `sequence` und eine vergleichende Probe mit `strike`. Der Abzug einer vergleichenden Probe liegt nur auf dem Wurf des Angreifers, nie auf dem des Verteidigers.
- **Ein Angriff, egal wie viele Ziele.** Eine einzelne Nutzung auf mehrere Ziele oder über eine Fläche ist ein Angriff. Jeder Wurf darin nimmt denselben Abzug.
- **Nur im eigenen Zug des Angreifers.** Ein Angriff als Reaktion während des eigenen Zuges zählt wie jeder andere. Ein Angriff außerhalb des eigenen Zuges nimmt keinen Abzug und wird nicht gezählt, sofern er nicht bereitgehalten wurde (siehe den nächsten Punkt). Auch Hortaktionen und legendäre Aktionen nehmen keinen Abzug und werden nicht gezählt.
- **Ein bereitgehaltener Angriff** nimmt den Platz ein, den er hatte, als sein Nutzer ihn bereithielt, und nimmt den Abzug dieses Platzes, auch wenn er in einem fremden Zug ausgelöst wird. Nach einem Angriff bereitgehalten, ist er der zweite Angriff. Ein Angriff nach dem Bereithalten ändert daran nichts.
- **Ein in einen späteren Zug mitgenommener Angriff** zählt einmal, wenn er ausgeführt wird, und nicht in dem Zug, in dem er begonnen wurde.
- **Leichtere Angriffe.** Der ausgeführte Angriff entscheidet, welche Schritte er nimmt. Markiere eine Waffe mit einer booleschen Spalte und nenne diese Spalte in `lighter.column`, oder schreib `lighter: true` an die `mechanics` eines Katalogeintrags, an die Aktion einer Kreatur oder an das `attack` eines Gegenstands. Wird `lighter` irgendwo ohne `lighter.steps` geschrieben, wird es abgelehnt.
- **Nur summierte Würfel.** Ein `dice-pool`- oder `symbol-pool`-Kampf lehnt `multipleAttack` ab.
- **Was ein Spieler sieht.** Die Chancen im Menü, die Chancen in einem Fenster und die Chancen, die ein Gegner abwägt, enthalten den Abzug. Das Protokoll nennt ihn nach seinem Platz im Zug: „12 + 9 - 5 (zweiter Angriff) = 16“, dann „dritter Angriff“, dann „Angriff 4“ und so weiter.

#### Eine Aktion, die mehr als eins kostet

Gib einer Aktion mit `actions` einen Preis, eine ganze Zahl von 1 bis 10. Woher ein Preis kommt, entscheidet der erste Treffer:

1. Die eigenen `actions` des Eintrags: die `mechanics` eines Katalogeintrags, das `use` eines Gegenstands, die Aktion einer Kreatur oder eine vergleichende Probe.
2. Die `actions`-Spalte der Fähigkeitenliste: `{ "list": "knacks", "budget": "beats", "actions": { "column": "beats" } }` in `combat.abilities` liest den Preis jeder Zeile aus ihrer `beats`-Spalte. Eine Spalte zählt nur als ganze Zahl von 1 bis 10. Eine leere Zelle, eine 0 oder alles andere wird als 1 gelesen.
3. Eins.

Wie ein Preis bezahlt wird:

- **Alles aus einem Budget.** Eine Aktion wird nur angeboten, solange ein Budget den ganzen Preis hält. Zusätzliche Aktionen, die ein Zustand zum eigenen Budget der Aktion hinzufügt, zählen, weil sie in diesem Budget liegen. Ein Budget, das ein Zustand gewährt, ist getrennt: Es wird nie zum eigenen des Handelnden addiert und bezahlt die Aktion daher nur, wenn es den ganzen Preis allein hält.
- **Mehrere Schläge aus einem Verbrauch.** Kauft eine Angriffsliste mehrere Schläge mit einem Verbrauch (`strikes`), gilt der Preis für den Verbrauch, und die verbliebenen Schläge bleiben kostenlos.
- **Standardaktionen.** `standardCosts` bepreist sie nach Namen: `"standardCosts": { "ready": 2 }`. Eine, die ein Eintrag auf einem anderen Budget gewährt, kostet weiterhin eins von diesem Budget, egal was die `actions`-Spalte der Zeile dieses Eintrags sagt.
- **Ready.** Nur eine Aktion, die eins kostet, lässt sich bereithalten, und das Bereithalten kostet `standardCosts.ready`. Die Reaktion, die die bereitgehaltene Aktion auslöst, kostet eins.
- **Bereitgehaltene und langwierige Zauber.** Ein in den nächsten Zug mitgenommener Zauber oder einer, der mehrere Züge dauert, bezahlt seinen eigenen Preis jedes Mal, wenn er bezahlt.
- **Aktionen, die immer eins kosten.** Aufrechterhaltung (`sustains`), das Bewegen einer Zone, das Abschütteln von etwas und das Aufnehmen von etwas kosten eins.
- **Was ein Spieler sieht.** Eine Option, die mehr als eins kostet, sagt es, „Spends 2 × Beat“, und ihre Budgetmarkierung zeigt die Zahl. Das Menü des Game Master sagt dasselbe. Ein Gegner vergleicht den Wert einer Option, die zwei Aktionen kostet, pro Aktion, gibt also nicht zwei gute Angriffe für einen Zauber auf, der nur etwas mehr als ein Angriff wert ist. Eine Ablehnung sagt, dass das Budget unter dem Preis lag, nicht nur, dass es leer war.

#### Ein Zug mit drei Aktionen

Dieses Beispiel macht aus dem `act`-Budget von Ember Roads drei Beats pro Zug (seine ID bleibt `act`, weil die vergleichenden Proben und Second Breath es unter dieser ID ausgeben und gewähren). Es hat einen Zauber, der zwei davon kostet, ein leichtes Messer und eine Ready-Aktion, die zwei kostet. Es zeigt nur die Schlüssel, die diese beiden Regeln berühren; der Rest des Blocks ist wie im Ember-Roads-Block oben. Es ist für einen Bogen geschrieben, dessen `gear`-Liste die in `attacks` genannten Spalten und eine boolesche `nimble`-Spalte hat und dessen `knacks`-Liste eine Zahlenspalte `beats` hat.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  },
  "economy": {
    "budgets": [
      { "id": "act", "label": "Beat", "per": "turn", "count": 3 },
      { "id": "answer", "label": "Answer", "per": "round", "count": 1 }
    ]
  },
  "standard": ["dodge", "ready"],
  "standardCosts": { "ready": 2 },
  "readying": { "budget": "answer" },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act", "actions": { "column": "beats" } }]
}
```

Ein Eintrag in der `knacks`-Liste, der auf einen Treffer würfelt und seinen eigenen Preis schreibt, der vor der `beats`-Spalte kommt:

```json
{
  "id": "ember-lance",
  "label": "Ember Lance",
  "rows": [{ "list": "knacks", "values": { "name": "Ember Lance" } }],
  "mechanics": {
    "kind": "attack",
    "attackRoll": true,
    "amount": { "dice": "3d6" },
    "damageType": "fire",
    "actions": 2
  }
}
```

Zwei Züge nach diesen Regeln:

| Übrige Beats | Angriff                                | Abzug auf den Wurf |
| ------------ | -------------------------------------- | ------------------ |
| 3            | Ember Lance, 2 Beats, der erste Angriff | keiner            |
| 1            | Ein Schwertschlag, der zweite Angriff  | -5                 |

| Übrige Beats | Angriff                           | Abzug auf den Wurf |
| ------------ | --------------------------------- | ------------------ |
| 3            | Ein Messerschlag, der erste Angriff | keiner           |
| 2            | Ein Messerschlag, der zweite Angriff | -4              |
| 1            | Ein Schwertschlag, der dritte Angriff | -10            |

Das Schwert ist nicht als `nimble` markiert, nimmt für den dritten Angriff also den gewöhnlichen Schritt, egal was das Messer davor genommen hat. Nimmt ein Zustand einen Beat weg, hält der Zug zwei: Ember Lance wird weiterhin angeboten, und danach nichts. Ready kostet zwei Beats, wird also bei zwei oder drei übrigen angeboten, und damit lässt sich ein Angriff für einen Beat bereithalten, aber nicht Ember Lance. Ein Schwertschlag, der im Zug des Charakters nach einem Angriff bereitgehalten wird, löst im Zug von jemand anderem bei -5 aus. Als Erstes bereitgehalten, mit dem Schlag danach ausgeführt, löst er ohne Abzug aus. Eine Hortaktion oder ein als legendäre Aktion gewirkter Zauber geschieht in einem geliehenen Zug: Es werden genug Beats geliehen, um den Preis zu bezahlen, egal was der eigene Zug der Kreatur übrig ließ, und es wird kein Abzug genommen, selbst nach drei eigenen Angriffen.

<a id="contests-grabbing-shoving-breaking-free"></a>
### Vergleichende Proben: Packen, Stoßen, Losreißen

Manche Züge sind kein Angriff gegen eine Verteidigung, sondern eine vergleichende Probe: Beide Seiten würfeln, und wer besser abschneidet, setzt sich durch. Jemanden packen, ihn umstoßen oder wegstoßen und sich losreißen haben alle dieselbe Form; ein Regelsatz beschreibt daher jede davon als Daten:

```json
"checks": [
  { "id": "brawn", "label": "Brawn", "value": { "abilityMod": "brawn" } },
  { "id": "wits", "label": "Wits", "value": { "abilityMod": "wits" } }
],
"contests": [
  {
    "id": "grab",
    "label": "Grab",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn", "wits"] },
    "onWin": { "applies": [{ "condition": "held" }] }
  },
  {
    "id": "break_free",
    "label": "Break free",
    "budget": "act",
    "attacker": { "checks": ["brawn", "wits"] },
    "defender": { "checks": ["brawn"] },
    "from": { "holding": "held" },
    "onWin": { "ends": [{ "condition": "held", "on": "actor" }] }
  },
  {
    "id": "shove",
    "label": "Shove back",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn"] },
    "ties": "attacker",
    "onWin": { "push": 4 }
  }
]
```

- **`checks`** sind die Zahlen, die eine vergleichende Probe liest, jeweils ein Wert vom Bogen, der einmal zu Kampfbeginn gelesen wird, wie eine Verteidigung oder ein Rettungswurf. Eine mit direkten Zahlen geschriebene Kreatur gibt ihre eigenen an (`"checks": { "brawn": 2 }`); eine mit Bogen liest sie daraus. Bis zu 16 (mehr als zwölf brauchen Capability API 1.686).
- **Der Wurf.** Beide Seiten werfen deine `attackRoll.dice` und addieren den besten der Werte, die sie hier verwenden dürfen (`attacker.checks`, `defender.checks`). Die höhere Summe gewinnt; bei Gleichstand gewinnt der Verteidiger, sofern `ties` nicht `"attacker"` angibt. Das Protokoll nennt beide Seiten: „Juno versucht Grab bei Ash-hound: 12 (6 + 6) + 3 = 15 mit Brawn gegen 2 (1 + 1) + 2 = 4 mit Brawn und gewinnt.“
- **Gewinnen** bewirkt, was `onWin` angibt, mindestens eine Sache:
  - `applies` erlegt dem Verlierer Zustände auf, mit dem Gewinner als Quelle; ein Zustand, den du mit `endsWhenSourceDown` markierst, endet also, wenn der Festhaltende zu Boden geht. `rounds` legt fest, wie viele Runden ein Zustand anhält. Ohne diese Angabe hält er, bis etwas ihn beendet. `endsAway: { "beyond": 5 }` (Capability API 1.879) beendet ihn, sobald der Verlierer weiter als diese Entfernung in deiner Entfernungseinheit vom Gewinner entfernt ist, etwa wenn ein Stoß eine gepackte Kreatur aus der Reichweite schiebt.
  - `ends` entfernt Zustände vom Handelnden oder vom Ziel.
  - `stabilizes`, `both` und `damage`: siehe [Vergleichende Proben](ruleset-mechanics.md#contests) und `damage` weiter unten.
  - `push` bewegt den Verlierer so weit in deiner Entfernungseinheit geradewegs vom Gewinner weg und hält vor allem Festen, vor jedem Stehenden, am Rand des Bretts und an einer Ecke, die zu eng zum Hindurchzwängen ist. Die Bewegung ist erzwungen: Sie verbraucht nichts von seiner Bewegung, und niemand greift ihn dabei an. Ein Kampf ohne Brett bewegt niemanden. Verlieren bewirkt nichts; genau das ist ein misslungenes Packen. In einem Kampf mit vier Ergebnissen kann ein kritischer Fehlschlag etwas bewirken: siehe Gegen die eigene DC des Ziels gewürfelt, unten.
- **`from: { "holding": "held" }`** richtet eine vergleichende Probe nur auf den, der dem Handelnden diesen Zustand auferlegt hat, und bringt sie nur ins Menü, solange der Handelnde diesen Zustand hat. So drückst du Losreißen aus.
- **`freeSlot: { "slot": "hands" }`** (Capability API 1.879) bietet die vergleichende Probe nur an, solange der Handelnde einen freien Gegenstandsplatz dieser Art hat, so wie Packen in 5e eine freie Hand braucht. Der Platz gehört zu deinen `items.slots`. Bei einer Kreatur ohne Bogen gilt immer ein Platz als frei.
- **`reach`**, in deiner Entfernungseinheit, gibt an, wie weit sie reicht; ohne Angabe bis in die Nachbarzelle. `reach` und `push` brauchen `combat.distance`.
- **`strike: true`** lässt sie die Stelle eines Angriffs einnehmen, wenn eine Aktion mehrere kauft, so wie ein Angriff: Als Erstes gewählt verbraucht sie das Budget und lässt die übrigen Angriffe vorgemerkt; mit vorgemerkten Angriffen gewählt kostet sie einen davon. Die 5e-Referenz packt und stößt auf diese Weise. Eine vergleichende Probe mit `strike` zählt für `combat.attackRoll.multipleAttack` außerdem als Angriff, und der Wurf ihres Angreifers nimmt den Abzug. Der Wurf des Verteidigers nie.
- **`actions`** (Capability API 1.856) gibt an, wie viel ihres Budgets eine Nutzung der vergleichenden Probe verbraucht: eine ganze Zahl von 1 bis 10, ohne Angabe eins.
- **Im Menü** hat eine vergleichende Probe eine eigene Gruppe und nennt ihre Gewinnchance. Ein von der Engine gespielter Gegner berücksichtigt sie wie andere Optionen, bewertet sie aber niedrig: Packen oder Stoßen bereitet spätere Aktionen vor, und Losreißen ist am meisten wert, jedoch nur, solange man festgehalten wird. Ein Game Master, der einen Gegner spielt, wählt sie aus demselben Menü.
- Bei einem vom Game Master erfundenen Gegner werden die Probenwerte auf seine Stufe begrenzt, wie seine Trefferchance.

Vergleichende Proben brauchen bei einem als Paket ausgelieferten Regelsatz Capability API 1.43.

<a id="rolled-against-the-targets-own-dc"></a>
#### Gegen die eigene DC des Ziels gewürfelt

In manchen Systemen würfelt das Ziel eines Beinstellens oder einer Drohung nichts. Der Handelnde würfelt eine Probe gegen eine Zahl, die aus dem eigenen Rettungswurf oder der eigenen Probe des Ziels gebildet wird, und die Probe hat vier mögliche Ergebnisse. Schreib `defenderDc` anstelle von `defender` oder `difficulty`. Sag in einem Kampf, der vier Ergebnisse liest, mit `onCriticalWin`, was ein kritischer Erfolg bewirkt, und mit `onCriticalLoss`, was ein kritischer Fehlschlag bewirkt. Jeder Schlüssel in diesem Teil braucht Capability API 1.862, `value` und `damage` eingeschlossen.

Dieses Beispiel zeigt ein Beinstellen und eine Drohung im Stil von 2e. Der Bogen hat die Rettungswürfe `reflex` und `will`, `combat.checks` hat `athletics` und `intimidation`, `frightened` ist ein Zustand mit einem `value`, der Kampf liest vier Ergebnisse wie in [Vier Erfolgsgrade](#four-degrees-of-success), und `combat.distance` ist gesetzt, da das `reach` von Demoralize es braucht:

```json
"contests": [
  {
    "id": "trip",
    "label": "Trip",
    "budget": "action",
    "strike": true,
    "attacker": { "checks": ["athletics"] },
    "defenderDc": { "save": "reflex" },
    "onWin": { "applies": [{ "condition": "prone" }] },
    "onCriticalWin": {
      "applies": [{ "condition": "prone" }],
      "damage": { "dice": "1d6", "type": "bludgeoning" }
    },
    "onCriticalLoss": { "appliesToActor": [{ "condition": "prone" }] }
  },
  {
    "id": "demoralize",
    "label": "Demoralize",
    "budget": "action",
    "reach": 30,
    "attacker": { "checks": ["intimidation"] },
    "defenderDc": { "save": "will" },
    "onWin": { "applies": [{ "condition": "frightened", "value": 1 }] },
    "onCriticalWin": { "applies": [{ "condition": "frightened", "value": 2 }] }
  }
]
```

Die DC ist 10 plus der Bonus des Ziels auf diesen Rettungswurf. Ein Kämpfer mit Athletics +7 stellt einem Ziel mit Reflex +5 ein Bein, die DC ist also 15:

| Würfel | Summe | Ergebnis | Was geschieht |
| --- | --- | --- | --- |
| 18 | 25 | Kritischer Erfolg | Das Ziel fällt hin und erleidet 1d6 Schlagschaden |
| 8 | 15 | Erfolg | Das Ziel fällt hin |
| 7 | 14 | Fehlschlag | Nichts |
| 1 | 8 | Kritischer Fehlschlag | Der Kämpfer fällt hin |

Die Summe 8 verfehlt um 7, das ist ein Fehlschlag, und die natürliche 1 verschiebt ihn um einen Bereich nach unten. Trip ist eine vergleichende Probe mit `strike`, also nimmt ein zweiter Angriff im selben Zug die -5 von `multipleAttack`: Ein Würfel von 8 ergibt beim zweiten Angriff 10, einen Fehlschlag. Das Protokoll nennt den Wurf und den Bereich: „Juno versucht Trip bei Ash-hound: 18 + 7 = 25 mit Athletics gegen Reflex DC 15, Critical success: gelingt.“

- **`defenderDc`** ist `{ "save": <save id> }` oder `{ "check": <id in combat.checks> }`, mit einer optionalen `base` von 0 bis 100 (10, wenn weggelassen). Die DC ist `base` plus die Zahl des Ziels für diesen Rettungswurf oder diese Probe im Moment der vergleichenden Probe. Ein Ziel ohne Zahl dafür zählt 0.
- **Was die DC zählt.** Die Zustandsmodifikatoren des Ziels auf diesen Rettungswurf oder diese Probe zählen, feste Zahlen und mit `add` vom Bogen gelesene Werte, und Modifikatoren einer Art zählen wie in [Zahlen derselben Art](#numbers-of-one-kind). Nichts, was zu einem Wurf gehört, zählt, denn das Ziel würfelt nicht: zu einem Wurf addierte Würfel, Vorteil oder Nachteil, ein Bonus, der für nach einem Wurf zurückgehalten wird, Deckung und ein Rettungswurf, der ohne Wurf als misslungen gilt.
- **Eines von vieren.** Eine vergleichende Probe nennt eines von `defender`, `difficulty`, `defenderDc` und `recoveryDc` (siehe [Erste Hilfe und Heilung, die Verwundet nicht erhöht](#first-aid-and-healing-that-spares-wounded)). `defenderDc` und `recoveryDc` werden in einem Kampf mit `dice-pool` oder `symbol-pool` abgelehnt, der keine Summe hat, mit der man sie erreichen könnte, und bei einer vergleichenden Probe mit `pulls` oder `from`, die gegen die DC zum Entkommen aus ihrem Griff gewürfelt wird.
- **In einem Kampf mit zwei Ergebnissen** gewinnt der Handelnde mit einer Summe, die die DC erreicht, wie bei `difficulty`. `ties` gilt nicht.
- **In einem Kampf mit vier Ergebnissen** (`attackRoll.outcomes` auf `"resolution"`) liest eine vergleichende Probe mit `defenderDc`, `onCriticalWin` oder `onCriticalLoss` die Bereiche von `resolution.outcomes` nach ihrem Abstand zur DC, eine natürliche 20 oder 1 eingeschlossen. Beide Erfolgsbereiche gewinnen, und beide Fehlschlagsbereiche verlieren. Eine `difficulty`-Probe ohne einen dieser Schlüssel wird wie bisher gewonnen oder verloren, ohne Bereich.
- **`onCriticalWin`** nimmt dieselben Schlüssel wie `onWin` und tut sie bei einem kritischen Erfolg anstelle von `onWin`. Ohne ihn tut ein kritischer Erfolg, was `onWin` sagt.
- **`onCriticalLoss`** ist `{ "appliesToActor": [...] }`: ein bis acht Zustände, jeweils `{ "condition", "rounds", "value" }`, wobei nur `condition` erforderlich ist, die dem Handelnden bei einem kritischen Fehlschlag auferlegt werden, mit dem Handelnden als Quelle. Ein gewöhnlicher Fehlschlag bewirkt nichts. Gegen jemanden im Sterben darf auch `raisesDying` darin stehen.
- **Wo die kritischen Schlüssel funktionieren.** `onCriticalWin` und `onCriticalLoss` brauchen einen Kampf mit vier Ergebnissen und eine vergleichende Probe, die gegen `defenderDc`, `difficulty` oder `recoveryDc` gewürfelt wird. Sie werden in einem Kampf mit zwei Ergebnissen abgelehnt, bei einer vergleichenden Probe mit `defender`, bei der das Ziel würfelt, und bei einer mit `pulls` oder `from`.
- **Nach dem Wurf.** Der Bereich wird gelesen, sobald jede Änderung nach dem Wurf eingerechnet ist, etwa ein addierter zurückgehaltener Bonus oder ein weggenommener Würfel. Eine Rettung, die ein misslungenes Ergebnis zu einem Erfolg macht, ergibt einen gewöhnlichen Erfolg, nie einen kritischen. Ein zurückgehaltener Bonus und ein Würfel, der als 20 zählt, verschieben die Summe wie jede andere Änderung, sodass beide einen kritischen Erfolg erreichen können.
- **`value`** an einem `applies`-Eintrag von `onWin`, `onCriticalWin` oder `appliesToActor` legt den Zustand mit dieser Zahl auf, wie das `applies` einer Aktion (siehe [Zustände mit einem Wert](#conditions-with-a-value)). Der Zustand muss einen `value` deklarieren, und die Zahl darf nicht über seinem `max` liegen. Ein `both.applies`-Eintrag darf ebenfalls als `{ "condition": "frightened", "value": 2 }` geschrieben werden, ohne `rounds`. Eine bloße ID funktioniert dort weiterhin.
- **`damage`** an `onWin` oder `onCriticalWin` ist `{ "dice", "flat", "type" }`, mit Würfeln, einem festen Betrag oder beidem. Wenn der Block `combat.damageTypes` auflistet, muss `type` einer davon sein. Das Ziel erleidet ihn als einen einfachen Betrag, nach den Zuständen des Ergebnisses und dem Stoß. Was das Ziel widersteht, wofür es anfällig oder wogegen es immun ist, zählt. Er ist kein Treffer: Er öffnet kein `hit`-Moment, löst keinen Rider aus und wird bei einem kritischen Erfolg nie verdoppelt.
- **Im Menü** zeigt die vergleichende Probe eine einzige Gewinnchance: ein Erfolg und ein kritischer Erfolg zusammen. Ein Gegner, den die Engine spielt, wägt alle vier Ergebnisse ab: den Schaden, was jeder Erfolg auferlegt und was ein kritischer Fehlschlag dem Gegner selbst auferlegen würde.
- **Das Protokoll** nennt den Rettungswurf oder die Probe, gegen die die vergleichende Probe gewürfelt wurde, und ihre DC. In einem Kampf mit vier Ergebnissen nennt es auch den Bereich, mit der Beschriftung, die dein Regelsatz ihm gibt.

<a id="creatures-and-opponents"></a>
## Kreaturen und Gegner

Diese Abschnitte behandeln die Gegner in einem Kampf, ob vorab geschrieben oder erfunden.

<a id="creatures-a-bestiary-a-fight-reads"></a>
### Kreaturen: Ein Bestiarium für Kämpfe

Ein Katalog mit `"holds": "creatures"` enthält Gegner statt Bogenzeilen. Er befüllt keine Liste, wird nie in der Auswahl des Bogeneditors angeboten und verwendet für jede Zahl die bereits von deinem `combat`-Block deklarierten Schlüssel. Er braucht einen `combat`-Block und eine `threat`-Skala, weil jede Kreatur einer deiner eigenen Stufen zugeordnet wird.

```json
{
  "id": "road_trouble",
  "label": "Road trouble",
  "holds": "creatures",
  "filters": [{ "id": "tier", "label": "How bad", "type": "text" }],
  "entries": [
    {
      "id": "rust-jackal",
      "label": "Rust Jackal",
      "summary": "A lean thing that lives on the metal roads.",
      "filters": { "tier": "Pack trouble" },
      "creature": {
        "health": { "dice": "3d6" },
        "defense": 6,
        "initiativeModifier": 1,
        "speed": 16,
        "abilities": { "brawn": 1, "wits": 0, "heart": -1 },
        "tier": "pack",
        "actions": [
          {
            "id": "bite",
            "name": "Bite",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d6", "flat": 1, "type": "cut" },
            "reach": 2
          },
          {
            "id": "worry",
            "name": "Worry",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d4", "type": "cut" },
            "applies": [{ "condition": "shaken", "duration": { "rounds": 2 } }]
          },
          {
            "id": "snap_and_worry",
            "name": "Snap and worry",
            "budget": "act",
            "sequence": [
              { "action": "bite", "times": 1 },
              { "action": "worry", "times": 1 }
            ]
          }
        ]
      }
    }
  ]
}
```

Die folgenden Zahlen sind die direkte Schreibweise für eine Kreatur. Eine in den eigenen Begriffen deines Regelsatzes als `sheet` geschriebene Kreatur liest `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` und `hardness` stattdessen aus diesem Bogen; siehe unten "Eine Kreatur in den eigenen Begriffen deines Regelsatzes".

- `health`: Eine Zahl oder `{ "dice": "3d6", "flat": 2 }`, einmal beim Erstellen des Kampfes gewürfelt. Eine Vorschau verwendet den Durchschnitt, damit das Menü keinen ungewürfelten Wert verspricht.
- `defense`, `initiativeModifier`, `speed`: Der Zielwert eines Angriffs, der Initiativmodifikator (oder, wo Initiative als Pool geworfen wird, die Zahl der Würfel, die sie wirft) und die Bewegungsweite pro Zug in deiner eigenen Entfernungseinheit.
- `abilities` und `saves`: Zuordnungen anhand der Attributs- und Rettungswurf-IDs deines Bogens. Ein nicht genannter Rettungswurf wird als null gelesen.
- `checks`: Was sie in einer vergleichenden Probe addiert, mit den IDs von `combat.checks` als Schlüssel. Ein nicht genannter Wert wird als null gelesen. Capability API 1.43.
- `soak`: Nur in einem `dice-pool`-Kampf; was sie absorbiert: `all` für jeden Schaden, `byKind` für eine Art deiner Gesundheitsleiste. Capability API 1.47.
- `hardness`: Wo Initiative eine Zahl ist, die Angriffe verschieben, bewirkt ein Schlag im ausgebenden Stil, dessen Würfel darunter liegen, nichts. Capability API 1.56.
- `speeds` und `hover`: Wie sie sich außer durch Gehen bewegt (siehe „Andere Arten der Bewegung“ unter Positionen). Capability API 1.113.
- `shield: true`: Ihre Hände sind voll; die Alternative `twoHanded` einer Aktion gilt also nicht. Capability API 1.102.
- `size`: Eine der `combat.sizes` per ID, die das `maxSizeAbove` einer vergleichenden Probe liest (siehe „Größen und Befreiungsschwierigkeiten“). Capability API 1.103.
- `type` und `tags`: Einer der `combat.creatureTypes.types` und bis zu acht seiner `tags` per ID, die Zielprüfungen lesen (siehe „Kreaturentypen und Zielprüfungen“). Capability API 1.168.
- `resist`, `vulnerable`, `immune`: Schadenstypen, ohne Beachtung der Groß- und Kleinschreibung abgeglichen und bei vorhandener Deklaration gegen `combat.damageTypes` geprüft. Ein `resist`- oder `immune`-Eintrag kann außerdem angeben, was hindurchkommt, `{ "type": "tearing", "except": ["silver"] }`: Der Schlag einer Gegenstandswaffe, die eines dieser Gegenstands-Tags trägt, wird voll erlitten (Capability API 1.55, siehe [Waffen im Kampf](ruleset-items.md#weapons-in-a-fight)), ebenso der Schlag einer Aktion, deren `damage.qualities` eines davon nennt, oder eines Katalogeintrags, dessen `mechanics.qualities` eines davon nennt (Capability API 1.101). `conditionImmunities` nennt deine eigenen Zustände oder eine Leiste, die deine `combat.levels` lesen (Capability API 1.115).
- `tier`: Die zugehörige Stufe von `combat.threat`.
- `loot` (Capability API 1.63): Die ID der Beutetabelle, die ein gewonnener Kampf für sie würfelt (siehe [Beute](ruleset-items.md#loot)).
- `inventory` (Capability API 1.795): Was sie bei Kampfbeginn bei sich haben kann, bis zu 16 Zeilen. Jede Zeile nennt einen deiner Gegenstände (`item`, als `<catalog>/<entry>`) oder eine deiner Beutetabellen (`table`), mit `chance` (von hundert, Standardwert 100) und `count` (eine Zahl oder Würfel, Standardwert 1; eine Tabelle wird so oft gewürfelt). Ein `item`, das keiner deiner Gegenstände ist, etwa ein Zauber, wird abgelehnt. Sie nutzt im Kampf, was sie nutzen kann: Eine Kreatur mit einem `sheet` nutzt ihre Gegenstände wie ein Gruppenmitglied, und ein einfacher Werteblock nutzt einen Gegenstand, dessen `use` den Gegenstand bei der Nutzung verbraucht und nichts von dessen Nutzer liest (einen Trank, ein Öl). Was sie übrig hat, lässt sie fallen, wenn sie besiegt wird, zusätzlich zu ihrer `loot`; eine Kreatur, die davonläuft, nimmt es mit. Der Game Master kann einem Gegner stattdessen eigene Gegenstände geben (`carrying` in der Begegnung), die an die Stelle dieser Zeilen treten.
- `traits`: Kurze Paare aus Name und Text für den Game Master. Sie werden nie regeltechnisch aufgelöst. Alles mit Zahlen gehört deshalb in eine Aktion.
- `signaturePoints`: Punkte, die zu Beginn des eigenen Zuges zurückkehren und für `signature`-Aktionen ausgegeben werden.
- `riders`: Bis zu vier Zusatzeffekte wie `rider` an einem Katalogeintrag, hier direkt im Block. Jeder hat die Form `{ "id": "pack", "name": "Pack", "on": "hit", "oncePer": "turn" | "round" | "own-turn", "amount": { "dice": "1d6" } }`, mit optionalem `type`, optionalem `when` und optionalen `actions` für die eigenen Aktionen dieses Blocks, bei denen er auslöst. Ein Block-Zusatzeffekt liest keine Bogenliste; deshalb hat er die Schlüssel `sources` und `requires` nicht. Eine als Bogen geschriebene Kreatur erhält wie ein Charakter die Zusatzeffekte ihrer Listen.
- `actions`: Bis zu sechzehn (zwölf vor Capability API 1.754), jeweils mit eigener `id`. Eine Aktion enthält die Angaben eines handgeschriebenen Werteblocks (`toHit`, `autoHit`, `damage`, `save`, `applies`, `targetCount`, `reach`, `range`, `area`) sowie die folgenden Schlüssel. `reach` ist die Nahkampfreichweite, `range` die Wurf- oder Schussreichweite und `area` die betroffene Form, alles in deiner eigenen Entfernungseinheit. `range` darf eine einfache Zahl sein oder `{ "normal": 30, "long": 120 }`, wenn größere Entfernung mit einem Abzug erreichbar bleibt. `area` lautet `{ "shape": "burst" | "cone" | "line" | "box" | "wall", "size": n, "friendlyFire": false }`; siehe Positionen (eine `wall` braucht eine `zone`):
  - `uses`: `{ "per": "encounter" | "day", "count": n }`. Sind die Nutzungen aufgebraucht, verschwindet die Aktion aus dem Menü.
  - `recharge`: `{ "dice": { "count": 1, "sides": 6 }, "from": 5 }`. Die Aktion beginnt verfügbar, wird bei Nutzung verbraucht und würfelt zu Beginn des eigenen Zuges der Kreatur. `from` oder höher stellt sie wieder her. Das Protokoll zeigt die Würfel in beiden Fällen.
  - `damage.alternatives` (Capability API 1.102): Bis zu vier Mengen, die sie anstelle ihrer ersten verursacht, jede `{ "when": ..., "dice": "1d10", "flat": 3 }`; die erste, die zutrifft, gewinnt. Art, Bestandteile und Qualitäten bleiben die der Aktion. `"when": "twoHanded"` trifft zu, sofern die Kreatur nicht `"shield": true` hat; das ist „oder 8 (1d10 + 3) Hiebschaden, wenn mit zwei Händen geführt“ in 5e. `"when": { "selfHealthAtMost": 0.5 }` trifft zu, solange ihre Gesundheit höchstens diesen Anteil ihres Höchstwerts beträgt; das ist das „oder 5 (2d4) Stichschaden, wenn der Schwarm die Hälfte seiner Trefferpunkte oder weniger hat“ eines Schwarms. Die Vorhersage des Menüs und der Schlag lesen sie beide so, wie sie gerade steht.
  - `sequence`: Andere Aktionen desselben Blocks in Reihenfolge, jede mit eigenem Ziel. **So wird eine Kreatur geschrieben, die mit einer Aktion zweimal angreift.** Ein Budget bezahlt die gesamte Folge. Eine Folge hat keinen eigenen Angriff oder Schaden und darf nie eine andere Folge nennen.
  - `actions` und `lighter` (Capability API 1.856): `actions` gibt an, wie viel seines Budgets eine Nutzung verbraucht, eine ganze Zahl von 1 bis 10 (ohne Angabe eins), und `lighter: true` lässt seine Angriffe die `lighter`-Schritte von `combat.attackRoll.multipleAttack` nehmen. Eine Folge wird einmal bezahlt, mit ihren eigenen `actions`, und die Aktionen, die sie nennt, werden nicht erneut bepreist. Eine `free`-, `signature`- oder `lair`-Aktion verbraucht kein Budget und nimmt daher kein `actions` an. Siehe [Spätere Angriffe und Aktionen, die mehr kosten](#later-attacks-and-actions-that-cost-more).
  - `signature`: `{ "cost": n }`, bezahlt mit den eigenen Punkten der Kreatur statt mit einem Budget und nur, während jemand anderes handelt. Der Kampf bietet sie im Fenster zwischen zwei Zügen an; siehe Fenster.
  - `reaction`: Dasselbe Objekt wie `mechanics.reaction` eines Katalogeintrags (siehe Fenster): Die Aktion steht in keinem Zugmenü und wird stattdessen in dem Moment angeboten, den sie nennt. Eine Reaktion ist nicht zugleich eine Signaturaktion, und keine Folge darf eine enthalten.
  - `self: true`: Sie wirkt auf die Kreatur selbst statt auf jemand anderen und nimmt daher weder `targetCount` noch `area`. Beides braucht Capability API 1.46. Eine Parade (Parry) ist beides, mit einem Zustand `parrying`, der 2 zur Verteidigung addiert:

    ```json
    {
      "id": "parry",
      "name": "Parry",
      "budget": "reaction",
      "self": true,
      "reaction": { "on": "hit" },
      "applies": [{ "condition": "parrying", "duration": { "rounds": 1 }, "endsAfter": "attacked" }]
    }
    ```
- A save needs a difficulty on the action itself: `save.difficulty` for a save the action forces, or `saveDifficulty` for a condition that ends on a save when the action has no save of its own. A block action is written in plain numbers even on a creature with a sheet, so that number lives on the action. A clause's own save may leave its `difficulty` out and fall back to that same number.
- `damage.plus` ist dieselbe Liste von Schadensbestandteilen wie `plus` eines Katalogeintrags und wird genauso gelesen: `"damage": { "dice": "1d6", "flat": 2, "type": "piercing", "plus": [{ "dice": "1d4", "type": "fire" }] }` ist ein Biss, dessen Feuerschaden eine eigene Menge ist, auf die Resistenz und Verdopplung getrennt angewendet werden.

Eine Kreaturenaktion kann mit `heal` Trefferpunkte zurückgeben (Würfel, ein fester Betrag oder beides), begrenzt auf das Maximum ihres Ziels. `targets: "ally"` erreicht ihre eigene Seite, einschließlich ihrer selbst; `targets: "any"` erreicht beide Seiten. Ohne `targets` erreicht sie die andere Seite. Diese Schlüssel brauchen Capability API 1.121. Eine Heilung kann kein `damage`, `toHit`, `save` oder `area` haben. Eine Aktion mit `targets` kann nicht gleichzeitig `self` oder `sequence` haben, und eine Folge kann weder `heal` noch `targets` haben. Healing Touch eines Deva ist:

```json
{
  "id": "healing_touch",
  "name": "Healing Touch",
  "budget": "action",
  "heal": { "dice": "4d8", "flat": 2 },
  "targets": "ally",
  "uses": { "per": "day", "count": 3 }
}
```

Das `spellcasting` einer Kreatur (Capability API 1.123) wirkt Katalogzauber, ohne Zauberplätze oder Punkte auszugeben, sofern es keine `slots` nennt (Capability API 1.642, siehe [Kreaturenaktionen](ruleset-mechanics.md#creature-actions)). Seine `saveDifficulty` und sein `toHit` liefern die Zahlen des Zaubers; eine Kreatur mit `sheet` kann sie weglassen, um die Zauberwirkungswerte ihres Bogens zu verwenden. Eine einfache Kreatur muss jede Zahl liefern, die ihre Zauber brauchen. Jedes `entry` nennt einen vorhandenen Katalogeintrag mit `mechanics`. Ohne `uses` ist ein Zauber beliebig oft nutzbar (mit `slots` nur Zauber der Stufe 0); `level` ist die Wirkstufe für die Skalierung über `perCostStep`, ohne Angabe die Basis des Eintrags. Der Eintrag liefert weiterhin Budget, Ziele, Konzentration, Reaktionen, Flächen und Beschwörungen. Die Liste einer Dryade könnte so geschrieben werden; diese Zauber-IDs sind Beispiele und müssen in einem Katalog `spells` vorhanden sein:

```json
"spellcasting": {
  "saveDifficulty": 14,
  "spells": [
    { "entry": "spells/druidcraft" },
    { "entry": "spells/entangle", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/goodberry", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/barkskin", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/pass-without-trace", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/shillelagh", "uses": { "per": "day", "count": 1 } }
  ]
}
```

Für einen Vettelzirkel ergänzt du neben `spells` `"coven": { "id": "marsh_hags", "size": 3, "within": 30 }` und an jedem gemeinsamen Zauber `"coven": true`. Diese Zauber werden nur angeboten, solange mindestens drei stehende Kampfbeteiligte auf der Seite des Wirkenden diese Zirkel-ID tragen, jeder innerhalb von 30 Entfernungseinheiten des Regelsatzes um den Wirkenden, gemessen als einfache Zellenentfernung. Ohne Brett zählen alle stehenden Mitglieder. Die Nutzungen jedes Zaubers bilden einen gemeinsamen Pool für den Zirkel, geschlüsselt nach Zirkel-ID und Eintrag. Ein Zirkelblock braucht einen Zirkelzauber und ein Zirkelzauber den Block; doppelte Einträge werden abgelehnt. Eine vom Game Master vorgeschlagene Kreatur verliert beim Begrenzen ihr `spellcasting`, weil eine Bedrohungsskala eine Zauberliste nicht begrenzen kann.

Die 5e-Testkopie der Engine, `docs/development/ruleset-5e-2014.example.json`, enthält ein Bestiarium mit fünf handgeschriebenen Kreaturen. Sie decken eine Aktionsfolge, Wiederaufladung, einen Rettungswurf mit Zustand, Resistenzen und Immunitäten, begrenzte Nutzungen, Signaturpunkte und eine als Bogen geschriebene Kreatur ab. Das vollständige SRD-Bestiarium findest du in `catalogs/creatures.json` des offiziellen [Pakets 5e (SRD 5.1)](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014).

#### Eine Kreatur in den eigenen Begriffen deines Regelsatzes

Eine Kreatur muss nicht mit direkten Zahlen geschrieben werden. Gib ihr stattdessen ein `sheet` mit genau derselben Form wie ein Charakterbogen. Der Kampf baut sie dann wie ein Gruppenmitglied: Gesundheit, Verteidigung, Rettungswürfe, Initiative, Geschwindigkeit sowie sämtliche Angriffe und Fähigkeiten ihrer Listen ergeben sich aus deinen Bogenformeln. So sagt ein Regelsatz, dass seine Gegner dieselben Attribute, Fertigkeiten und Listen wie seine Charaktere haben, unabhängig von deren Ausgestaltung. Der Toll Warden aus Ember Roads:

```json
{
  "id": "toll-warden",
  "label": "Toll Warden",
  "creature": {
    "tier": "pack",
    "traits": [{ "name": "Knows the road", "text": "It will not follow anyone past the last milestone." }],
    "sheet": {
      "abilities": { "brawn": 2, "wits": 1, "heart": 1 },
      "skills": { "sway": "trained" },
      "fields": { "calling": "Hauler", "toughness": 3 },
      "lists": {
        "gear": [{ "name": "Toll hook", "swing": "brawn", "damage": "1d6", "harm": "cut" }],
        "knacks": [{ "name": "Hold the Line", "_catalog": "knacks/hold-the-line" }]
      }
    }
  }
}
```

- **Jeder Teil ist optional**: `abilities`, `skills`, `saves`, `bonuses`, `fields` und `lists`, mit den vom Bogen deklarierten IDs als Schlüssel. Ausgelassene Angaben verwenden die eigenen Bogenstandards, genau wie ein leerer Charakter. Grit des Wächters ist 9, weil dein `grit_max` 4, seine Toughness und sein Brawn addiert. Guard ist aus einem ähnlichen Grund 7.
- **Jede Zahl hat genau eine Quelle.** Eine Kreatur mit Bogen gibt nicht zusätzlich `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` oder `hardness` an. Tut sie es doch, lehnt die Engine die Datei ab. Sie darf ohne eigene `actions` auskommen, weil ihre Listen ihr Handeln beschreiben. Eine Kreatur ohne Bogen gibt weiterhin die ersten drei Werte und mindestens eine Aktion an.
- **Die Angaben werden als verfasste Daten geprüft.** Jede ID muss im Bogen deklariert sein. Eine Fertigkeit oder ein Rettungswurf verwendet eine dafür angebotene Ausbildungsstufe. Ein Feld, Wert, Bonus oder eine Spalte enthält genau den deklarierten Typ – eine ganze Zahl im erlaubten Bereich, einen angebotenen Auswahlwert und so weiter. Eine Liste enthält höchstens die erlaubte Zeilenzahl. Es gibt keinen `live`-Teil, denn den Verbrauch einer Kreatur verwaltet der Kampf.
- **Eine Zeile kann aus einem Katalog stammen.** `_catalog: "<catalog>/<entry>"` nennt wie auf einem Charakterbogen den gewählten Eintrag. Von dort liest der Kampf Kosten und Wirkung der Zeile. Der Katalog muss diese Liste befüllen. Bei einem direkt eingebetteten Katalog muss der Eintrag vorhanden sein. Bei einer separaten Katalogdatei gewährt eine Zeile mit nicht vorhandenem Eintrag der Kreatur nichts. Die von Bestiariumbögen genannten Kataloge werden zusammen mit dem Bestiarium für den Kampf geladen.
- **Die Angaben neben dem Bogen gelten weiter**: `tier`, `traits`, `actions`, `signaturePoints`, `riders`, `resist`, `vulnerable`, `immune`, `conditionImmunities` und jeden anderen Schlüssel, den der Bogen nicht ersetzt.
- **Sie bezahlt aus ihren eigenen Pools.** Diese starten voll und bezahlen, was ihre Listen anbieten. Größere Zahlungsmöglichkeiten, etwa ein Zauber aus einem höheren Platz, werden genauso wie bei Gruppenmitgliedern angeboten – unabhängig davon, ob die Engine oder der Game Master entscheidet. Hold the Line kostet den Wächter Luck.
- **Bei einer Wundleiste ist die Leiste ihre Gesundheit.** Ein Treffer markiert die eigene Leiste der Kreatur nach deinen `damageKinds`, nachdem `resist`, `vulnerable` und `immune` angewendet wurden. Eine gegen eine Schadensart immune Kreatur erhält dadurch keine Markierung.
- **Sie bleibt ein Gegner.** Bei null scheidet sie aus, statt im Sterben zu liegen, und macht nie Todesrettungswürfe. Der Bildschirm zeigt die üblichen Gegnerangaben und nichts von ihrem Bogen. Verbrauch wird nirgendwo zurückgeschrieben, auch nicht bei einem namensgleichen Charakter.
- **Ein Bogen, der insgesamt keine Gesundheit ergibt**, wird aus dem Kampf ausgelassen und im Eröffnungsprotokoll begründet, statt als unverwundbares Wesen aufzutreten.
- Eine Ebene, die einen Wert aus einem deiner Enum-Felder entfernt, entfernt niemals eine Kreatur, die ihn verwendet. Solange die Ebene aktiv ist, liest dieses Feld für die Kreatur wie für einen Charakter seinen Standardwert. Die Kreatur wird deswegen nicht abgelehnt.
- Auch der Game Master kann eine solche Kreatur erfinden. Sie wird auf ihre Stufe begrenzt; siehe "Nicht vorab geschriebene Gegner".
- Ein Paket mit einer solchen Kreatur deklariert Capability API 1.34.

Der Toll Sergeant der 5e-Testkopie setzt dasselbe auf einem d20-Bogen um: Rüstungsklasse, Trefferpunkte, Rettungswürfe und zwei Angriffe pro Aktion stammen alle aus seinen eigenen Feldern und seiner Angriffsliste.

#### Nicht vorab geschriebene Gegner

Erfindet der Game Master einen Gegner, begrenzt die Engine den Vorschlag vor jedem Wurf auf deine `threat`-Skala: Gesundheit auf den Stufenbereich, Verteidigung, Trefferbonus und Rettungswurfschwierigkeiten auf höchstens zwei über den jeweiligen Stufenwert. Der Schaden wird so weit verringert, bis die beste Runde der Kreatur – ihre stärkste Folge oder Einzelaktion gegen ein Ziel – innerhalb von `damagePerRound` der Stufe liegt. Zuerst sinkt die Würfelzahl, dann der feste Anteil, dann wird ein Angriff aus einer Folge entfernt und erst danach die Würfelgröße reduziert. Der Schaden wird nie auf null reduziert. Im Regelsatz unbekannte Namen werden entfernt: unbekannte Schadenstypen, Zustände und Rettungswürfe sowie alles nach den ersten sechs Aktionen. Eine nicht deklarierte Stufe fällt auf die unterste deiner Skala zurück. Jede Änderung wird als einfacher Satz zurückgegeben, damit das Protokoll sie erklären kann.

Auch eine erfundene Kreatur darf wie eine Bestiariumkreatur als `sheet` geschrieben sein. So erhält ein erfundener Magier Plätze und Zauber. Der Game Master sieht die IDs deines Bogens samt erlaubten Inhalten, die vom Kampf gelesenen Listen und die dafür in deinen Katalogen angebotenen Namen. Ein Zauber wird dadurch benannt statt beschrieben: Eine Zeile, die einen Katalogeintrag ohne Beachtung der Groß- und Kleinschreibung nennt, wird zu diesem Eintrag. Die eigenen Werte des Game Master, etwa ob der Zauber vorbereitet ist, werden darübergelegt. Der Bogen wird nachsichtig gelesen, weil er von einem Modell stammt. Unbekannte Namen entfallen, Werte werden an ihr Feld oder ihre Spalte angepasst, und neben dem Bogen geschriebene Zahlen werden nicht verwendet.

Eine erfundene Kreatur, die kein Boss ist, bleibt auf das vom Regelsatz Erlaubte beschränkt. Ein Katalogfilter mit `startFrom` nennt das Bogenfeld, nach dem seine Einträge geordnet sind – etwa `class` für die Zauberliste des 5e-Pakets. Eine erfundene Kreatur behält nur Einträge, deren Filter zu ihrem eigenen Feldwert passt, mit demselben Abgleich wie beim Öffnen der Auswahl. Ein Sorcerer erhält also niemals die gesamte Zauberliste. Ohne Klassenangabe erhält eine Kreatur nichts aus einem nach Klassen geordneten Katalog. Offengelassene Entscheidungen werden anschließend ohne erneute Anfrage an den Game Master ergänzt. Für jede Liste, deren Zeilen erst nach Auswahl zählen (`onlyWhen` an einer Kampffähigkeitsquelle), werden aus den erlaubten und aus eigenen Pools bezahlbaren Einträgen einige je vorhandenen Pool ausgewählt, ebenso für beliebig oft nutzbare Fähigkeiten. Kompetentere Kreaturen erhalten mehr Einträge. Die Auswahl berücksichtigt dasselbe Temperament und dieselbe Kompetenz wie ihr Kampfverhalten: schützende oder unterstützende Kreaturen bevorzugen Hilfen für ihre Seite, rücksichtslose Schaden, methodische oder geduldige die Behinderung von Gegnern. Mit steigender Kompetenz werden Reaktionen, Gegenzauber und andere Eingriffe in den Zug wahrscheinlicher. Die Auswahl verwendet den Seed des Kampfes; derselbe Kampf wird deshalb immer gleich ergänzt. Eine vom Game Master genannte Zeile aus einer solchen Liste gilt als ausgewählt.

Eine Liste, deren Kampffähigkeitsquelle `invented: false` angibt, fehlt in dem, was der Game Master für einen erfundenen Bogen sieht. Zeilen, die er trotzdem hineinschreibt, werden verworfen, ob Boss oder nicht, mit einem Satz, der sie nennt.

Der Game Master darf einen Boss vollständig selbst schreiben, einschließlich Ausnahmen von deinen Regeln. In diesem Schritt entfernt die Engine bei einem Boss nur Listen mit `invented: false` und ergänzt nichts.

Danach werden beide auf ihre Stufe begrenzt:

- Gesundheit wird über das einzelne Feld, aus dem sie gelesen wird, in den Stufenbereich gebracht. Das Pool-Maximum ist dieses Feld oder eine `sum` mit genau einem Feld darin, etwa das Trefferpunktemaximum in 5e oder Toughness in Ember Roads. Eine Gesundheitsformel ohne ein solches einzelnes Feld bleibt unverändert; das Protokoll erklärt das. Die Länge einer Wundleiste stammt von dir und wird nie verändert.
- Nach dem Aufbau der Kreatur werden Verteidigung, Trefferbonus und Rettungswurfschwierigkeiten auf zwei über dem Stufenwert begrenzt. Der Schaden sinkt, bis ihre beste Runde innerhalb von `damagePerRound` liegt, unter Berücksichtigung der höchsten bezahlbaren Kosten. Zuerst wird die Zusatzwirkung höherer Zahlungen reduziert, dann die Würfel, der feste Anteil, ein Angriff und erst zuletzt die Würfelgröße.

Dein eigenes Bestiarium wird niemals begrenzt. Seine Daten stammen von dir; die Engine übernimmt sie so, wie du sie geschrieben hast.

#### Kreaturen in der Wildnis

Capability API 1.863 ergänzt drei Schlüssel für Begegnungen in der Wildnis auf der Weltkarte eines Spiels, bei denen die Gruppe unterwegs auf Straßen und in der Wildnis zufällig auf die Kreaturen des Landes trifft. Die Engine prüft diese Schlüssel beim Import deines Regelsatzes. Die Begegnungen in der Wildnis, die sie lesen, sind in dieser Version noch nicht enthalten; vorerst bereiten die Schlüssel dein Bestiarium nur darauf vor. Ein Regelsatz, der einen davon nutzt, deklariert 1.863.

Die Weltkarte gibt jedem Landstrich eine Gefahrenstufe von 1 bis 30: niedrig dort, wo ein Spiel beginnt, höher in seinen rauen, entlegenen Gegenden. `combat.threat.wildLevels` gibt als `[lowest, highest]` an, welche Stufen deiner Gruppe dieser Bereich abdeckt. Ein 5e-Regelsatz würde `[1, 20]` schreiben. Ohne diese Angabe verwendet die Engine das niedrigste und höchste `byLevel` deines Begegnungsbudgets oder 1 bis 20, wenn du kein Budget hast.

Jede Kreatur kann angeben, wo sie lebt:

```json
"creature": { "tier": "pack", "habitats": ["forest", "swamp"], "…": "…" }
```

Die Landschaften sind `grassland`, `forest`, `desert`, `snow`, `swamp`, `mountain`, `coast`, `ruins`, `underground` und `urban`. Eine Kreatur mit `habitats` wird nur in der angegebenen Landschaft angetroffen. Eine Kreatur ohne diese Angabe wird überall dort angetroffen, wo keine Kreatur lebt, die diese Landschaft nennt.

Schreib `"wild": false` bei einer Kreatur, die nie zufällig angetroffen werden soll, etwa einem für eine bestimmte Szene vorgesehenen Schurken oder einer Gestalt, in die ein Zauber jemanden verwandelt. Eine Kreatur mit `legendaryResistance`, `lairInitiative` oder `signaturePoints` zählt als Boss und wird ebenfalls nie zufällig angetroffen.

<a id="positions-a-fight-on-a-board"></a>
## Positionen: Ein Kampf auf einem Brett

Ein Kampf bleibt in der Vorstellung, bis dein Block die Größe einer Brettzelle angibt. Mit `distance` kann er auf einem Raster stattfinden. Dann bekommen Bewegung, Nah- und Fernkampfreichweiten, Flächen, Sichtlinien, Deckung und Angriffe auf Weggehende eine Bedeutung. Jede Zahl stammt von dir; die Engine stellt nur das Brett bereit.

```json
"distance": { "label": "ft", "perCell": 5 },
"ranged": { "long": "disadvantage", "adjacentFoe": "disadvantage" },
"cover": { "bonus": 2, "threeQuarters": 5, "saves": ["dex_save"], "creatures": true },
"opportunity": { "budget": "reaction" }
```

Ember Roads deklariert davon eine einzige Zeile und sonst nichts. Genau darum geht es: Der Rest ist nicht erforderlich.

```json
"distance": { "label": "paces", "perCell": 2 }
```

**Die Zelle.** `distance.perCell` gibt an, wie viel DEINER Einheit eine Zelle entspricht. `label` benennt diese Einheit. Alle Entfernungen im `combat`-Block verwenden sie: `economy.movement`, `speed` einer Kreatur, `reach` und `range` einer Waffe sowie `reach` und `range` einer Kreaturenaktion. Ein Katalog mit eigenen `units.distance` rechnet seine `mechanics.range` und `area.size` mit seinem eigenen `perCell` um; ohne eigene Angabe verwendet er diese. Eine positive Entfernung wird auf die nächste Zelle gerundet, niemals auf null. Alles mit einer positiven Zahl reicht daher mindestens eine Zelle weit. Null ist keine kurze Entfernung, sondern behält ihre eigene Bedeutung: `mechanics.range` gleich 0 bedeutet selbst oder Berührung; eine Berührung eines anderen reicht bis in die Nachbarzelle. Eine Waffenzeile mit 0 in ihrer `reach`- oder `range`-Spalte hat dagegen keine entsprechende Entfernung.

**Ob ein Kampf auf einem Brett stattfindet.** Zwei Voraussetzungen müssen erfüllt sein: Dein Block deklariert `distance`, und das Spiel ist auf den Kampfstil **Tactical** eingestellt. Mit **Turn-based** oder einem Regelsatz ohne `distance` bleibt der Kampf in der Vorstellung: Jeder kann jeden anvisieren, und nichts von den folgenden Angaben wird gelesen. Mit **Narrated** startet die Engine keinen Regelsatz-Kampf: Der Game Master beschreibt den Kampf als Teil der Geschichte, und dein `combat`-Block löst nichts auf.

**Welche Stile ein Spiel verwenden darf.** Welche zu deinen Regeln passen, erfährst du unter [Die Kampfarten für deinen Regelsatz wählen](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). `combat.styles` nennt die Kampfstile, die ein Spiel mit deinem Regelsatz verwenden darf, per ID: `classic`, `tactical`, `cya` (**Choose Your Action**), `narrated` oder einen von einem Client registrierten Stil (bis zu 8, jeden einmal und mindestens einen der vier eingebauten Stile). Ohne Angabe werden alle Stile angeboten, die deine Regeln unterstützen. `cya` zählt nur bei einem Regelsatz mit einem `cya`-Block (siehe [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights)). Ein Regelsatz mit diesem Block bietet den Stil immer an, unabhängig davon, ob `styles` ihn aufführt. Ein Regelsatz mit diesem Block und ohne `combat`-Block bietet `cya` und `narrated` an. Der Stil `classic` heißt in der App **Rundenbasiert**. Ein Regelsatz, dessen Regeln ein Brett brauchen (Flächen, Reichweite, Deckung, Flankieren), gibt `"styles": ["tactical"]` an: Der Assistent für ein neues Spiel und die Spieleinstellungen bieten dann nur **Tactical** an, sodass seine Kämpfe immer Positionen haben. Ein Spiel, das bereits mit einem nicht aufgeführten Stil gespeichert wurde, verwendet den ersten aufgeführten Stil, den der Client darstellen kann (auf einem Client ohne einen der aufgeführten registrierten Stile den ersten aufgeführten eingebauten Stil). Ein Spiel kann weder mit einem ausgelassenen Stil erstellt noch in seinen Einstellungen auf einen solchen umgestellt werden. Ein bereits laufender Kampf behält den Stil, mit dem er begonnen hat. Die Liste gilt unabhängig davon, ob der Combat Director eingeschaltet ist; sie schränkt damit auch Marinaras eigene Turn-based- und Tactical-Kämpfe mit deinem Regelsatz ein. Ein Regelsatz, der `styles` verwendet, braucht Capability API 1.379 oder 1.878, wenn er von den eingebauten Stilen nur `narrated` aufführt, oder 1.882, wenn er `cya` aufführt. Führe `narrated` auf, wenn dein Regelsatz Spielern diese Wahl lassen soll.

```json
"combat": {
  "kind": "attack-vs-defense",
  "styles": ["tactical"],
  "distance": { "label": "feet", "perCell": 5 }
}
```

**Was Spieler sehen.** Das Brett wird mit dem Gelände des taktischen Stils gezeichnet. Jedes Feld ist eine Schaltfläche, per Zeiger oder Pfeiltasten erreichbar, und nennt seine Art, seine Belegung und seine Bedeutung für die angefangene Auswahl. Bei Bewegung leuchten die vom Menü angebotenen Felder auf, jeweils mit Kosten IN DEINER EINHEIT. Der Weg wird eingezeichnet. Felder, deren Weg einen Angriff provoziert, erscheinen bernsteinfarben; unter dem Brett werden die Angreifer genannt. Eine Option mit Zielauswahl hebt erlaubte Ziele gleichzeitig auf dem Brett und in der Liste hervor. Eine Option mit `area` zielt auf ein Feld. Das Feld unter dem Zeiger zeigt die Betroffenen, einschließlich Verbündeter. Die verbleibende Bewegungsweite steht neben deinen Budgets, wieder in deiner Einheit. Der Bildschirm misst nichts davon selbst: Jedes Feld, jede Kostenangabe, jeder Weg, jedes Ziel und jeder Zielpunkt kommen vom Server.

<a id="movement-and-walking-that-costs-an-action"></a>
### Bewegung und Gehen, das eine Aktion kostet

**Bewegung.** Die Zugreichweite ist `economy.movement` eines Gruppenmitglieds oder `speed` der Kreatur, geteilt durch `perCell` und ABGERUNDET, mindestens aber eine Zelle, solange Bewegung überhaupt möglich ist. Sie füllt sich zu Beginn des eigenen Zuges auf und darf vor, zwischen und nach Aktionen verbraucht werden: gehen, angreifen, weitergehen. Unter `economy.movementCosts` beginnt ein Zug ohne Bewegung, und Gehen wird stattdessen gekauft (siehe **Gehen, das eine Aktion kostet** unten). Ein Feld kostet beim Betreten einen Punkt, schwieriges Gelände mehr. Es gibt acht Richtungen mit gleichen Kosten, wie auf den dafür vorgesehenen Tischrollenspielrastern. Verbündete dürfen passiert werden, doch auf niemandem darf die Bewegung enden. Gegner gelten als Wände. Feste Hindernisse dürfen weder betreten noch diagonal zwischen zwei solchen Zellen umgangen werden.

**Gehen, das eine Aktion kostet** (Capability API 1.864). Ohne Angabe beginnt jeder Zug mit seiner ganzen Bewegungsweite, und `dash` fügt eine weitere hinzu. Ein System, in dem Bewegung eine der Aktionen des Zuges verbraucht, schreibt `movementCosts` in `combat.economy`:

```json
"economy": {
  "budgets": [{ "id": "action", "label": "Action", "per": "turn", "count": 3 }],
  "movement": { "field": "speed" },
  "movementCosts": { "budget": "action" }
}
```

`budget` ist das Budget, aus dem ein Gang bezahlt wird. Es muss eines der `budgets` sein und `per: "turn"` haben, damit nichts, was ein Gang gekauft hat, in den nächsten Zug mitgenommen werden kann. Der Schlüssel braucht außerdem `economy.movement` und `combat.distance.perCell`, denn ohne sie gibt es keine Bewegungsweite zu kaufen und kein Brett.

- Ein Zug und ein Kampf beginnen ohne Bewegung zum Gehen.
- Wählt man einen Gang, der weiter reicht als das, was übrig ist, kauft das in einer einzigen Wahl so oft eine volle Bewegungsweite für 1 dieses Budgets, wie der Gang es braucht. Es gibt keine eigene Schaltfläche. Der Preis wird bezahlt, wenn der Gang beginnt, und ein Gang, den eine Reaktion unterbricht, wird beim Weitergehen nicht noch einmal berechnet.
- Wählt, wer am Zug ist, etwas anderes, das dieses Budget ausgibt (einen Schlag, einen Zauber, Aufstehen), geht verloren, was vom Gang übrig ist. Freie Optionen, Reaktionen und alles, was aus einem anderen Budget bezahlt wird, beenden ihn nicht. Was die Option selbst gewährt, etwa ein `dash`, bleibt erhalten.
- Aufstehen, Aufsteigen und Absteigen kosten 1 dieses Budgets und keine Bewegung.
- Springen, ein vorsichtiger Gang, Herausklettern und Fliegen nach oben oder unten sind ebenfalls Bewegungen. Jede wird angeboten, wenn das, was übrig ist, ihre Kosten deckt oder wenn der Kauf von Bewegungsweite es täte, und kauft, was sie braucht, auf dieselbe Weise.
- Eine gekaufte Bewegungsweite fügt jede Art der Bewegung auf einmal hinzu, Fliegen und Schwimmen eingeschlossen. Ein Gang, der sie mischt, wird nach der schnellsten Bewegungsweite berechnet.

Nimm eine Bewegungsweite von 25 auf einem Raster mit fünf Fuß, in einem Zug mit drei Aktionen auf freiem Gelände:

| Der Zug | Ausgegebene Aktionen |
| --- | --- |
| 20 ft gehen | 1 |
| 40 ft gehen | 2 |
| 75 ft gehen | 3 |
| 80 ft gehen | Wird nicht angeboten |
| 10 ft gehen, angreifen, 10 ft gehen | 3. Die 15 ft, die nach dem ersten Gang übrig sind, gehen beim Angriff verloren, also kauft der zweite Gang wieder eine Bewegungsweite. |
| Dreimal angreifen | Es wird kein Gang angeboten |
| 25 ft gehen, dann eine Option, die 2 kostet | 3 |

`dash` gewährt für seine Kosten eine volle Bewegungsweite. Ein Regelsatz mit Gehkosten lässt `dash` meist aus `standard` weg. Ein Zustand, der `dash` mit einem eigenen Budget gewährt, ist die Art, eine zusätzliche Aktion zu schreiben, die nur für Bewegung ausgegeben werden darf.

Auf dem Brett leuchtet jede Zelle, die das verbleibende Budget erreichen kann, mit ihrer Entfernung. Eine Zelle, die Aktionen kostet, nennt zusätzlich „1 Aktion“ oder „2 Aktionen“ und wird in einem blasseren Ton gezeichnet. Das Kampfprotokoll fügt einem Gang, der Bewegung gekauft hat, „(verbraucht 2 Aktionen)“ hinzu.

<a id="other-ways-of-moving-and-flying"></a>
### Andere Arten der Bewegung und Fliegen

**Andere Arten der Bewegung** (Capability API 1.113). Die `speeds` einer Kreatur geben an, wie sie sich außer durch Gehen bewegt, `{ "fly": 60, "swim": 30, "climb": 30, "burrow": 20 }` in deiner Einheit, und `"hover": true` sagt, dass ein Flieger keine Bewegung braucht, um in der Luft zu bleiben (das braucht eine `fly`-Geschwindigkeit). Die eines Gruppenmitglieds kommen über `economy.movementModes` vom Bogen, Wertverweise mit denselben Schlüsseln, so wie die Schwimmgeschwindigkeit einer Rasse oder die Fluggeschwindigkeit eines Zaubers; eine Null bedeutet keine Bewegung auf diese Art. `speed` und `economy.movement` bleiben das Gehen. Auf einem Brett gilt:

- Die Bewegungsweite ist die der schnellsten Art, auf die sich jemand bewegt, und jede bewegte Zelle wird von allen Arten zugleich abgezogen. Eine Kreatur, die 30 geht und 60 fliegt, kann also 10 gehen und dann 40 fliegen und nie mehr als 30 gehen.
- Ein Flieger betritt jede nicht feste Zelle für die Bewegungskosten einer Zelle, einschließlich Wasser und Absätzen beliebiger Höhe.
- Ein Schwimmer durchquert Wasser für eine Zelle und geht an Land.
- Ein Kletterer überwindet einen Absatz beliebiger Höhe zu den Bewegungskosten des Bodens, den er betritt.
- Die Grabgeschwindigkeit wird dem Game Master angezeigt und funktioniert wie Gehen, da ein Brett keinen Boden hat, durch den man graben könnte.

Jeder Schritt nutzt die günstigste Bewegungsart, für die noch genug Bewegungsweite übrig ist. Ein Kampf ohne Brett liest nichts davon, und wer nur geht, ist davon nicht betroffen.

**Flughöhe** (Capability API 1.114). Auf einem Brett, dessen Regelsatz `combat.elevation.levelHeight` und `combat.distance.perCell` angibt, werden einem Flieger dort, wo er steht, Fly up und Fly down angeboten, die jeweils eine Höhenstufe seines Flugs kosten (eine Höhenstufe von 5 Fuß auf Zellen von 5 Fuß ist eine Zelle). Er kann bis zu 20 Höhenstufen über dem Boden steigen, über dem er sich befindet. Solange er oben ist:

- Er fliegt nur, eine Zelle pro Schritt über allem, was nicht fest ist.
- Die Entfernung zwischen ihm und jemand anderem ist der größere Wert aus ebener Entfernung und Höhenunterschied. Ein Schwert mit 5 Fuß Reichweite kann einen Drachen 30 Fuß über dem Boden also nicht berühren, und auch dessen eigener Biss erreicht den Ritter nicht.
- Er hat gegenüber jedem, der tiefer ist, die Anhöhe, wie ein Hügel sie ihm geben würde.
- Das Verlassen der Reichweite von jemandem, für den er zu hoch ist, zieht keinen Angriff auf sich.
- Wird er niedergeschlagen oder umgestoßen oder sinkt seine Geschwindigkeit auf 0, fällt er auf den Boden darunter, wie `falling` es angibt, sofern er nicht `hover` hat.

Fliegt er auf Boden, der so hoch ist wie er oder höher, landet er dort, so wie ein Flieger am Boden auf eine Klippe fliegt. Es gibt keinen neuen Schlüssel: Eine Engine vor 1.114 hält Flieger am Boden; ein Paket, das sich auf Höhe verlässt, deklariert also 1.114.

**In der Luft** (Capability API 1.354). Auf jedem Brett wird gesondert festgehalten, ob ein Flieger in der Luft ist: Ein Flieger ohne Gehbewegung oder mit `hover` beginnt in der Luft. Einer am Boden hebt mit der kostenlosen Option „Take off“ ab, indem er nach oben fliegt oder einen Schritt macht, den er nur fliegend zurücklegen kann (über Wasser oder dort, wo Fliegen billiger ist als Gehen). Er landet mit der kostenlosen Option „Land“ (nur mit Gehbewegung) oder wenn er zu Boden geht, umgestoßen oder auf Geschwindigkeit null festgehalten wird, sofern er nicht schwebt. Zum Boden hinunterzufliegen hält ihn auf Bodenhöhe in der Luft, bis er landet. Solange er in der Luft ist, verwendet er seine Fluggrafik als Kreaturengrafik. Eine Kreaturenaktion mit `whileFlying` wird nur in diesem Zustand verwendet (Capability API 1.787).

<a id="reach-range-and-areas"></a>
### Nahkampfreichweite, Fernkampfreichweite und Flächen

**Nah- und Fernkampfreichweite.** Eine Waffenzeile liest sie aus `combat.attacks[].reach` und `.range`, jeweils eine Spalte derselben Liste oder dieselbe Zahl für jede Zeile:

```json
"attacks": [
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "toHit": { "ability": { "column": "ability" } },
    "damage": { "dice": { "column": "damage" } },
    "reach": { "column": "reach" },
    "range": { "normal": { "column": "range" }, "long": { "column": "long_range" } }
  }
]
```

Liest eine Spalte für eine Zeile 0, hat die Zeile keine entsprechende Reichweite. So können ein gewöhnliches Schwert und eine Wurfaxt in derselben Liste stehen. Eine Zeile ganz ohne Nahkampfreichweite reicht eine Zelle weit. Eine Kreaturenaktion verwendet ihre eigene `reach` oder `range`, eine Katalogfähigkeit ihre `mechanics.range`. Dabei bedeutet 0 selbst oder Berührung, bei einem anderen Ziel also eine Zelle.

Eine Zeile mit BEIDEN Angaben ist eine Wurfwaffe: innerhalb ihrer Nahkampfreichweite ein Schlag, außerhalb ein Wurf. Die folgenden Fernkampfregeln betreffen sie also nicht im Nahkampf. Sie kann auch einen Weggehenden treffen, anders als ein Bogen.

Eine Kreaturenaktion darf ihre `area` in deiner Einheit angeben: `{ "shape": "cone", "size": 15 }`, mit `"friendlyFire": false`, um die eigene Seite zu verschonen. So wird eine Atemwaffe auf dem Brett zu einem echten Kegel statt zu einer Zielanzahl. Eine Aktionsfolge hat keine eigene Form; ihre einzelnen Aktionen tragen ihre Formen. Ein Kampf ohne Brett ignoriert die Form und verwendet `targetCount`. Setz deshalb beide Schlüssel an einer Kreaturenaktion, um beide Fälle abzudecken.

**Wie weit eine Form geschickt werden darf.** Das legt `range` fest: Eine hundert Fuß weit geworfene Kugel hat eine Reichweite von 100 Fuß. Ohne Reichweite explodiert eine Kreisfläche dort, wo sie abgelegt wird, auf der eigenen Zelle des Handelnden. Ein Kegel oder eine Linie darf innerhalb der eigenen Länge anvisiert werden, weil das Zielfeld hier nur die Richtung angibt. Das gilt für `mechanics.area` eines Katalogeintrags genauso wie für Kreaturen.

`ranged` legt den Nachteil eines Fernangriffs jenseits seiner gewöhnlichen Entfernung `normal` oder bei einem Gegner in der Nachbarzelle fest. Beide Angaben sind `"disadvantage"` oder `"normal"`. Ohne den Block kostet beides nichts. Ein Nahkampfschlag ist kein Fernangriff und wird von keiner Regel betroffen; dasselbe gilt für eine Wurfwaffe innerhalb ihrer Nahkampfreichweite.

**Flächen.** `mechanics.area` eines Eintrags wird zu einer echten Form auf dem Brett, die auf eine Zelle statt auf eine Person zielt. `targetCount` wird dabei nicht angewendet: Die Form bestimmt die Zahl der Betroffenen. Alle in den erfassten Zellen werden getroffen, Freund wie Feind, außer der Eintrag setzt `"friendlyFire": false`.

```
burst, size 1, aimed at X        cone, size 3, aimed right      line, size 3, aimed right
. . . . .                        . . . .                        . . . .
. # # # .                        . . # .                        A # # #
. # X # .                        A # # #                        . . . .
. # # # .                        . . # .
. . . . .                        . . . .
```

Eine Kreisfläche umfasst jede Zelle innerhalb ihrer Größe um den Zielpunkt. Ein Kegel verläuft vom Handelnden zum Zielfeld und ist bei jedem Schritt so breit wie weit entfernt. Eine Linie verläuft ebenso, aber eine Zelle breit. Alle drei enden an festen Hindernissen, außer eine Explosion um ihren Nutzer enthält `throughWalls`. Zu `box` und `wall` siehe [Reichweite und Flächenformen](ruleset-mechanics.md#range-and-area-shapes).

Eine Linie in der `mechanics.area` eines Eintrags oder in der `area` einer Kreaturenaktion kann `width` in derselben Einheit wie `size` tragen, auf Zellen gerundet, mindestens eine (Capability API 1.128), zum Beispiel `{ "shape": "line", "size": 60, "width": 10 }` für eine 60 Fuß lange und 10 Fuß breite Linie; lass es für eine Zelle weg. Bei einer geraden Zellenbreite liegt die zusätzliche Spalte links vom Wirkenden.

<a id="line-of-sight-cover-and-height"></a>
### Sichtlinie, Deckung und Höhe

**Sichtlinie und Deckung.** Die Engine prüft eine gerade Linie von Zellen zwischen Angreifer und Ziel: Eine Wand oder ein Berg darauf blockiert einen Fernangriff und die weitere Ausbreitung einer Fläche, und das Ziel erscheint dann nicht im Menü. Über Wasser hinweg wird gesehen: Ein Schuss überquert einen Fluss, und eine Linienfläche setzt sich darüber fort. Die eigenen Kämpfe der Engine verwenden dieselbe Sichtprüfung.

Deckung wird vom Standort des Angreifers aus gelesen, nach den Eckenlinien der optionalen Rasterregel des DMG: von der besten Ecke des Angreifers je eine Linie zu jeder Ecke der Zelle des Ziels. Drei oder vier Linien durch eine Wand oder einen Berg sind Dreivierteldeckung; jede Linie durch eines davon oder durch Gelände, das als Deckung zählt (Wald, Ruinen), ist halbe Deckung; niedriges Gelände allein ist nie mehr als halbe Deckung. Ein Ziel, das der Angreifer überhaupt nicht sehen kann, hat vollständige Deckung und erscheint nicht im Menü. Gegen einen Angriff hat ein Ziel, das auf als Deckung zählendem Gelände steht, mindestens halbe Deckung, außer `cover.groundUnderTarget` ist `false` (Capability API 1.770); einem Rettungswurf hilft nur, was zwischen dem Ziel und der Wirkung liegt.

- `cover.bonus` ist, was halbe Deckung zur Verteidigung addiert, gegen die ein Angriff gewürfelt wird, und das Protokoll nennt es.
- `cover.threeQuarters` (Capability API 1.74) ist, was Dreivierteldeckung addiert; ohne diese Angabe gilt `bonus` für beide.
- `cover.saves` (1.74) nennt die Rettungswürfe, bei denen Deckung ebenfalls hilft. Das gilt für den Rettungswurf einer Aktion, nie für einen Rettungswurf zum Beenden eines Zustands oder zum Aufrechterhalten der Konzentration. Bei einer Kreisfläche wird die Deckung von deren Landepunkt aus gemessen, bei allem anderen von der Kreatur aus, die die Aktion eingesetzt hat. Auch diesen Bonus nennt das Protokoll.
- `cover.creatures` (1.74) macht jeden, der im Weg steht, zu halber Deckung, Freund wie Feind.
- Ein Rettungswurf, dessen Text sagt, dass das Ziel keinen Vorteil aus Deckung zieht (Sacred Flame in 5e), gibt `"ignoresCover": true` an (1.74), am `mechanics.save` eines Eintrags, am `save` einer Kreaturenaktion oder am `save` einer Gegenstandsnutzung.

**Höhe.** Ein Brett kann Höhe haben, bis zu drei Höhenstufen, und jeder Kampf mit Positionen geht und sieht danach, egal was der Regelsatz sagt: Eine Höhenstufe hinaufzusteigen kostet eine Zelle mehr, hinunter kostet nichts, ein Absatz von zwei Höhenstufen oder mehr ist eine Klippe, die niemand hinauf- oder hinabgehen kann und auf die niemand hinaufgestoßen werden kann. Gelände, das höher als Angreifer und Ziel liegt, blockiert die Sicht. Beim Schießen von höherem Gelände nach unten verbirgt niedrige Deckung dazwischen nichts. Ein Regelsatz gibt mit `elevation` an, was sein System hinzufügt (Capability API 1.75; das braucht `distance`):

```json
"elevation": {
  "levelHeight": 5,
  "highGround": "advantage",
  "rangeBonus": 1,
  "falling": { "per": 10, "dice": { "count": 1, "sides": 6 }, "max": 20, "type": "bludgeoning", "prone": "prone" }
}
```

- `levelHeight` gibt an, wie hoch eine Höhenstufe in der eigenen Entfernungseinheit des Regelsatzes ist.
- `highGround` ist, was ein Schlag von höherem Gelände nach unten einem Angriffswurf gibt: `"advantage"` oder `{ "bonus": n }`, abgezogen von der Verteidigung, gegen die der Angriff gewürfelt wird. Ohne Angabe gibt es nichts.
- `rangeBonus` gibt an, wie viele Zellen weiter ein Schuss von höherem Gelände reicht.
- `falling` ist, was ein Sturz bewirkt: Wer von einem Absatz von zwei Höhenstufen oder mehr gestoßen wird, landet unten und erleidet `dice` für jede Strecke `per` des Falls (Höhenstufen mal `levelHeight`), höchstens `max` Würfel der Art `type`, und erhält danach den Zustand aus `prone`, wenn einer angegeben ist. Die Würfel werden so geworfen, wie das System Schaden wirft: addiert oder bei `dice-pool` als Erfolge gezählt, abzüglich der Schadensminderung. Ein Sturz ist ein Schlag wie jeder andere; er kann also jemanden zu Boden bringen oder seine Konzentration brechen. Das Protokoll nennt, wie tief jemand gefallen ist. Ohne `falling` wird der Sturz vermerkt und bewirkt nichts.

<a id="strikes-at-somebody-walking-away"></a>
### Angriffe auf jemanden, der weggeht

**Angriffe auf Weggehende.** Mit `opportunity.budget` gilt: Verlässt ein Kämpfer die Reichweite eines aufrecht stehenden, handlungsfähigen Gegners, der dieses Budget und einen Nahkampfangriff hat, STOPPT die Bewegung an dieser Stelle. Der Gegner wird gefragt, ob er angreifen möchte. Der Angriff verbraucht das Budget und wird genau wie derselbe Angriff im eigenen Zug aufgelöst. Verstreichenlassen kostet nichts. Anschließend wird die Bewegung dort fortgesetzt, wo sie angehalten wurde, und bezahlt jede betretene Zelle. Streckt der Angriff den Gehenden nieder, endet die Bewegung an seinem Sturzort. Jeder Gegner bekommt für eine gesamte Bewegung eine Gelegenheit, unabhängig davon, wie oft der Weg seine Reichweite verlässt. `disengage` verhindert das für den Rest des Zuges. Ohne `opportunity` kennt der Regelsatz diesen Ablauf überhaupt nicht.

Die Nachfrage ist ein FENSTER, das den gesamten Kampf anhält. Nichts anderes bewegt sich, bis alle Befragten geantwortet haben. Das Fenster eines Gruppenmitglieds beantwortet der Spieler mit dem Angriff oder der danebenstehenden Option **Pass** (passen). Für alle anderen antwortet ihre steuernde Instanz, bei einem Boss des Game Master dessen eigene Entscheidung. Siehe Fenster unten.

<a id="what-an-opponent-does-with-a-board"></a>
### Was ein Gegner auf dem Brett macht

**Was ein Gegner auf dem Brett tut.** Ein von der Engine gespielter Gegner bewertet jede erreichbare Zelle zusammen mit jeder von dort möglichen Option. Für jeden provozierten Angriff zieht er Wert ab. Kann er seine beste Aktion bereits vom aktuellen Standort ausführen, bleibt er vorzugsweise stehen. Ist nichts in Reichweite, nähert er sich und sprintet zuerst, sofern deine `standard`-Liste `dash` enthält. Unter `movementCosts` wägt er einen Gang, der eine Aktion kostet, gegen einen Angriff ab, nähert sich, obwohl er gar keine Bewegung hat, gibt keine letzte Aktion für ein Disengage aus, mit dem er nicht weggehen kann, teleportiert nicht, wo ein bezahlbarer Gang genügt, und sprintet nicht mit einem `dash`, das aus dem Bewegungsbudget bezahlt wird.

**Mögliche Ablehnungen.** `out-of-reach` (außerhalb der Reichweite), `no-line-of-sight` (ein festes Hindernis steht im Weg), `unreachable` (ein Feld ist nicht bezahlbar oder kein erlaubtes Bewegungsende) und `bad-cell` (ein unerlaubter Zielpunkt für eine Fläche).

<a id="windows-holding-the-fight-open"></a>
## Fenster: Den Kampf für eine Entscheidung anhalten

In manchen Momenten kann ein anderer Kämpfer als der gerade Handelnde reagieren. Die Engine hält den Kampf an und fragt ihn, statt für ihn zu entscheiden. Diese Pause heißt Fenster.

Diese Situationen öffnen eines. Die ersten beiden ergeben sich aus deinen vorhandenen Deklarationen:

- **Jemand löst sich aus dem Nahkampf.** Verlässt eine Bewegung die Reichweite eines Gegners, der angreifen könnte, stoppt sie bei diesem Schritt und fragt ihn. Siehe oben "Angriffe auf Weggehende".
- **Zwischen zwei Zügen.** Endet ein Zug, wird vor dem nächsten jeder Gegner mit `signaturePoints` gefragt, der eine eigene `signature`-Aktion bezahlen kann. Nur in diesem Moment werden solche Aktionen gekauft, sofern `combat.signatureAtTurnStart` nichts anderes festlegt. Sie erscheinen auf keinem Zugmenü, auch nicht dem eigenen.
- **Der Zug eines Gegners beginnt** (Capability API 1.805). Mit `"combat": {"signatureAtTurnStart": true}` wird jeder mit `signaturePoints` auch zu Beginn des Zugs eines Gegners gefragt, nachdem alles geschehen ist, was dieser Beginn auslöst (Zustände, Rettungswürfe, Reaktionen), und bevor der Gegner handelt: Ein Boss kann damit vor dem Zug eines Helden handeln, wie bei der Vorwegnahme in einem generischen Kampf. Hortaktionen folgen ihrem eigenen Zeitplan und werden dort nicht angeboten. Ohne diese Angabe werden Signaturaktionen nur zwischen Zügen gekauft, wie die legendären Aktionen in 5e. Ein Regelsatz, der dies nutzt, braucht Capability API 1.805.
- **Jemand nutzt etwas.** Vor der Auflösung wird jeder Beteiligte der ANDEREN Seite gefragt, der einen auf diesen Moment wartenden Eintrag besitzt, egal auf wen die Nutzung zielt, sofern dieser Eintrag den Nutzenden erreicht. Eine Standardaktion und eine vergleichende Probe öffnen keinen solchen Moment.
- **Etwas wird auf jemanden gerichtet.** Vor der Auflösung wird jeder anvisierte Beteiligte der ANDEREN Seite gefragt, der einen auf diesen Moment wartenden Eintrag besitzt. Heilung durch einen Freund ist keine zu beantwortende Bedrohung; eine befreundete Aktion öffnet daher kein Fenster.
- **Ein Angriffswurf trifft jemanden.** Vor dem Schaden wird der Getroffene gefragt, wenn er einen auf diesen Moment wartenden Eintrag besitzt. Was er einsetzt, zählt für diesen Angriff; siehe unten „Der Moment nach einem Treffer“.
- **Etwas hat jemanden verletzt.** Nach der Auflösung wird jeder Geschädigte gefragt, der einen auf DIESEN Moment wartenden Eintrag besitzt, unabhängig vom Verursacher. Verletzt zu sein betrifft dich selbst. Ein auf den Verursacher zurückgerichteter Eintrag darf trotzdem nicht auf einen Freund zielen.
- **Jemand fällt.** Vor dem Schaden und dem Liegen, für jeden, der eine Reaktion besitzt, die den Fallenden erreicht und dessen Seite zulässt (Capability API 1.124).

- **Jemand beginnt seinen Zug.** Bevor er handelt, für einen Eintrag, der ihn auf seiner Zielseite erreicht (Capability API 1.131).
- **Ein Geschoss wird gefangen.** Nach dem Angriff, für die Person, die seinen Schaden auf nichts verringert hat (Capability API 1.416).
- **Ein Angriff ist vorbei.** Ob Treffer oder Fehlschlag, für die Person, gegen die er gerichtet war (Capability API 1.422). [Reaktionen](ruleset-mechanics.md#reactions) erklärt diese beiden Momente.

Die letzten acht Momente fordert ein Katalogeintrag oder eine eigene Aktion einer Kreatur an, indem er oder sie den gewünschten Moment nennt. Öffnet eine Aktion sowohl ein `used`- als auch ein `aimed`-Fenster, kommt das `used`-Fenster zuerst. Bricht niemand die Aktion ab, werden als Nächstes die Ziele gefragt. Die Aktion wird nach beiden Fenstern aufgelöst. Das `hit`-Fenster öffnet sich nach jedem erfolgreichen Angriffswurf, das `harmed`-Fenster erst nach dem Ende der gesamten Aktion. Auch etwas Bereitgehaltenes (Capability API 1.288) und, bei `symbol-pool`, die Wahl einer Person, wofür sie Symbole ausgibt, halten den Kampf an.

Was ein Fenster unabhängig vom Auslöser tut:

- **Solange es offen ist, geschieht nichts anderes.** Weder handelt die Person am Zug weiter, noch endet ihr Zug, noch öffnet sich ein weiteres Fenster, abgesehen von den Ausnahmen unter [Noch nicht umgesetzt](#not-yet). Der Kampf wartet. Bei einem Sturz wird die Landung aufgeschoben, bis der Aktionsschritt, der ihn verursacht hat, abgeschlossen ist; nach weiteren Stürzen wird danach gefragt.
- **Es fragt nacheinander** in Zugreihenfolge, jeden genau einmal. Passen ist immer möglich und kostenlos. Wer befragt würde, aber keine ausführbare Option hat, wird übersprungen.
- **Der Kampf geht genau dort weiter, wo er angehalten wurde.** Eine Bewegung durchläuft die noch ausstehenden Zellen und bezahlt jede betretene.
- **Die steuernde Instanz antwortet.** Das Fenster deines Gruppenmitglieds gehört dir, mit der Option und **Pass** daneben im Menü. Für einen Gegner antwortet seine steuernde Instanz. Ein Boss des Game Master wird über den Game Master gefragt, mit Verstreichenlassen als möglicher Antwort.
- **Es wird mit dem Kampf gespeichert.** Nach dem Schließen mitten in einer Bewegung bleiben beim Fortsetzen dieselben Personen zu befragen und dieselben Zellen zu durchlaufen.

Für die ersten beiden Fenster deklarierst du nichts zusätzlich: Ein Regelsatz mit `opportunity.budget` erhält das eine, ein Bestiarium mit `signaturePoints` das andere. Ohne beide Angaben erscheinen sie nie.

<a id="saying-which-moment-an-entry-waits-for"></a>
### Angeben, auf welchen Moment ein Eintrag wartet

**Den Moment benennen, auf den ein Eintrag wartet.** Schreibe `mechanics.reaction` als Objekt statt als `true`:

```json
"reaction": { "on": "aimed", "at": "source", "cancels": true }
```

- `on` ist `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` oder `attacked` und bringt den Eintrag auf das Menü dieses Fensters. Nur diese acht Momente beobachtet die Engine. Ein Eintrag mit bloßem `"reaction": true` sagt nur, dass er nicht während eines Zuges gewählt wird. Das legt nicht fest, wann er angeboten werden soll. Deshalb erscheint er nie in einem Menü.
- `at` ist `source` (Standard), `target` oder `chosen`. `source` richtet die Aktion auf den Verursacher des Moments und setzt das Ziel selbst, ohne Auswahlfrage. `chosen` behält die eigenen Ziele des Eintrags bei und fragt nach. `target` richtet sich auf die Kreatur, um die es in dem Moment geht. Eine Antwort auf `falls` wirkt auf die gewählten Fallenden.
- `cancels` verhindert die Ausführung der angehaltenen Aktion. Nur ein `used`- oder `aimed`-Eintrag darf es angeben: Ein bereits eingetretener Moment lässt sich nicht absagen, und ein Treffer ist bereits gewürfelt.
- `against` beschränkt, worauf der Eintrag antwortet, auf Dinge, die aus bestimmten Katalogen genutzt werden: `"against": { "catalogs": ["spells"] }` antwortet auf einen Zauber und auf nichts anderes. Eine Aktion ohne Eintrag dahinter (eine Waffe auf einer Liste, die eigene Aktion einer Kreatur) stammt aus keinem Katalog und öffnet den Moment daher nie für einen Eintrag, der Kataloge nennt. `against` kann auch `entries` oder `actions` (beide weiter unten) oder `qualities` nennen (siehe [Reaktionen](ruleset-mechanics.md#reactions)). Lässt du `against` weg, antwortet der Eintrag auf alles.

Gib auch ein `budget` an, sonst wird das Standardbudget der Liste verbraucht. Eine Reaktion verwendet fast immer ein eigenes Budget. Das verhindert mehrere davon in einem Zug.

**Die Kosten der Aktion werden vor der ersten Nachfrage bezahlt.** Ein Abbruch verhindert die Ausführung der Aktion, erstattet aber ihre Kosten nicht: Budget und Pool-Punkte sind bereits verbraucht. Eine Erstattung kann ein Regelsatz noch nicht deklarieren.

Ein Konter wird so geschrieben und antwortet auf einem Brett nur jemandem innerhalb seiner eigenen `range`:

```json
"mechanics": {
  "kind": "utility",
  "range": 8,
  "free": true,
  "cost": [{ "pool": "luck", "amount": 1 }],
  "reaction": { "on": "used", "cancels": true, "against": { "catalogs": ["knacks"] } }
}
```

**Ein Konter mit einer Stufengrenze** (Capability API 1.116). Mit `"upTo": "paid"` stoppt eine abbrechende `used`-Reaktion nur Aktionen, die auf derselben oder einer niedrigeren Stufe bezahlt wurden als die Reaktion. `"above": { "check": <value>, "dc": 10 }` ergänzt eine Probe gegen `dc` plus die Stufe der Aktion, mit der sich auch eine Aktion höherer Stufe stoppen lässt. Counterspell in 5e stoppt zum Beispiel einen Zauber auf der Stufe seines Zauberplatzes oder darunter. Für höhere Zauber braucht es eine Probe mit dem Zauberwirkungsattribut gegen 10 + die Stufe des Zaubers. Wie jeder Zauber kann es auf höherer Stufe gewirkt werden:

```json
"reaction": {
  "on": "used",
  "cancels": true,
  "against": { "catalogs": ["spells"] },
  "upTo": "paid",
  "above": { "check": { "abilityModFromField": "spellcasting_ability" }, "dc": 10 }
}
```

Die Stufe von allem Bezahlten ist die Stufe des Pools, aus dem es stammt: das eigene `level` eines Pools, ein vom Bogen seines Besitzers gelesener Wert, wenn er einen nennt (die Paktplätze in 5e, gewirkt auf der Platzstufe des Hexenmeisters), und sonst sein Platz in seiner Gruppe, wobei der erste Pool 1 ist. Ein Zauber aus dem `spellcasting` einer Kreatur oder aus einem Gegenstand, dessen `use` eine `level` festlegt, zählt mit dieser Stufe. Was sonst nichts gekostet hat oder aus einem Pool ohne Gruppe stammt, hat Stufe 0; jeder solche Konter stoppt es also. Die Probe verwendet die eigenen Würfel des Kampfes mit den Zuständen des Antwortenden, die auf Proben wirken; ein `dice-pool`-Kampf hat keine Schwierigkeit zu erreichen und lehnt `above` ab. Eine Kreatur ohne Bogen schreibt ihre Probe als `{ "const": n }`. Versucht eine Reaktion, eine Aktion höherer Stufe zu stoppen, zeigt das Protokoll die Stufe und den Wurf. Bei Erfolg folgt die übliche Zeile. Ohne `above` wird eine Aktion höherer Stufe nicht gestoppt, und die Kosten der Reaktion bleiben verbraucht.

**Der Moment nach einem Treffer.** Mit einem Eintrag für `hit` drückt man Shield, eine Parade und Uncanny Dodge aus. Der Angriff wird nach seinem Wurf angehalten, und der Getroffene wird gefragt, bevor Schaden verursacht wird. Was er einsetzt, zählt für diesen Angriff: Sein Wurf wird nicht wiederholt, aber erneut geprüft, und zwar gegen die Verteidigung des Getroffenen, wie sie jetzt steht. Ein Zustand, der zur Verteidigung addiert, kann den Treffer also in einen Fehlschlag verwandeln, und eine besondere Augenzahl, die immer trifft, trifft weiterhin. Ein Zustand, der einen Angriff lang hält (`endsAfter: "attacked"`) und als Antwort auferlegt wird, deckt diesen Angriff samt seinem Schaden ab und wird durch ihn verbraucht. So drückt man „halbiere den Schaden dieses Angriffs“ aus: `resist-all` für einen Angriff.

```json
"mechanics": {
  "kind": "buff",
  "targets": "self",
  "budget": "reaction",
  "reaction": { "on": "hit" },
  "applies": [{ "condition": "shielded", "duration": { "rounds": 1, "at": "turn-start" } }]
}
```

Der Angriff setzt genau dort fort, wo er angehalten wurde: mit seinen übrigen Zielen und, bei einer aus anderen Aktionen zusammengesetzten Aktion einer Kreatur, mit ihren übrigen Teilen. Jeder Wurf, der jemanden mit einer solchen Antwort trifft, wird an seiner Stelle angehalten, und ein Kampf, der bei offenem Fenster gespeichert wird, kommt genauso zurück. Ein innerhalb eines Fensters ausgeführter Angriff (eine Signaturaktion oder eine Reaktion) wird nicht angehalten, ein Angriff auf jemanden, der sich entfernt, dagegen schon (Capability API 1.243). Das Protokoll zeigt beim Öffnen des Fensters den Wurf und wogegen er gewürfelt wurde und, wenn die Antwort die Verteidigung verändert hat, ob er jetzt verfehlt. Von der Engine gespielte Gegner setzen eine Reaktion, die die Verteidigung erhöht, nur ein, wenn sie den Treffer in einen Fehlschlag verwandelt.

Ein Paket, das einen solchen Moment nennt, braucht Capability API 1.33, eines mit `used` oder `against` braucht 1.44 und eines, das auf `hit` wartet, 1.46.

<a id="answering-one-spell-or-only-some-blows"></a>
### Auf einen bestimmten Zauber oder nur bestimmte Schläge antworten

**Einen Zauber beim Namen beantworten** (Capability API 1.117). `against` kann neben `catalogs` auch `entries` als `<catalog>/<entry>` nennen, und eine Übereinstimmung mit einem von beiden löst die Reaktion aus. `also` nimmt dieselbe Antwort bei bis zu drei weiteren Momenten an, jeder mit eigenem `against`. Das `noDamageFrom` eines Zustands hält den Schaden dieser Einträge vollständig von seinem Betroffenen fern, solange er besteht, egal welcher Art der Schaden ist. Shield in 5e wird genommen, wenn ein Angriff trifft und wenn Magic Missile auf seinen Wirkenden gerichtet wird, und darunter bewirkt Magic Missile nichts:

```json
"reaction": {
  "on": "hit",
  "also": [{ "on": "aimed", "against": { "entries": ["spells/magic-missile"] } }]
}
```

```json
{
  "condition": "shielded",
  "modifiers": [{ "to": "defense", "flat": 5 }],
  "noDamageFrom": ["spells/magic-missile"]
}
```

Nur der erste Moment darf abbrechen; eine Reaktion, die abbricht, hat also kein `also`. Der Katalog, den ein Eintrag nennt, muss einer sein, den der Regelsatz hat. Ein Eintrag, der nicht darin steht, öffnet den Moment nie. Ein so ferngehaltener Schlag erscheint im Protokoll als einer, gegen den das Ziel immun ist.

**Nur auf manche Schläge antworten** (Capability API 1.118). Ein `hit`-Moment kann `"blow": "melee"` oder `"blow": "ranged"` angeben. Ein Schlag ist Nahkampf, solange sein Ziel in der Reichweite der Waffe steht; ein aus der Ferne geworfener Dolch ist also Fernkampf und derselbe Dolch neben seinem Ziel Nahkampf. Eine Waffe mit Nahkampfreichweite und ohne Fernkampfreichweite ist immer Nahkampf, eine mit Fernkampfreichweite und ohne Nahkampfreichweite immer Fernkampf. In einem Kampf ohne Brett gilt eine Waffe mit Nahkampfreichweite als Nahkampfwaffe. `"seesSource": true` öffnet jeden Moment außer `falls` nur, solange sein Besitzer den Verursacher sieht. Das bedeutet eine Sichtlinie zwischen ihnen auf dem Brett (ohne Brett sieht jeder jeden) und nie jemanden, der die Standardaktion Hide genommen hat, bis diese zu Beginn seines nächsten Zuges endet oder, mit `combat.hiding`, so lange, wie es [Verstecken und Suchen](ruleset-mechanics.md#hiding-and-searching) sagt. Parry in 5e ist beides:

```json
"reaction": { "on": "hit", "blow": "melee", "seesSource": true }
```

Beide Schlüssel dürfen auch an einem Moment in `also` stehen, `blow` jedoch nur an einem `hit`-, `aimed`- oder `attacked`-Moment.

<a id="falls-allies-targets-and-turn-starts"></a>
### Stürze, Verbündete, Ziele und Zuganfänge

**Einen Sturz auffangen** (Capability API 1.124). Eine Reaktion auf `falls`, auch in `also`, antwortet auf eine Kreatur, die von einem Absatz fällt, oder auf einen Flieger, der zu Boden gezwungen wird, bevor der Sturz Schaden verursacht oder sie liegen lässt. Ihre Reichweite und Zielseite werden gegen den Fallenden geprüft, und ihre Antwort wirkt auf diese Kreatur. Für Feather Fall gibst du dem Eintrag diese Mechanik und deklarierst `feather_falling` in den laufenden Zuständen des Bogens:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 60,
  "budget": "reaction",
  "cost": [{ "pool": "slots_1", "amount": 1 }],
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

Sein Eintrag in `combat.conditions` ist `{ "condition": "feather_falling", "fallsSafely": true }`. Solange dieser Zustand besteht, verhindert er Sturzschaden und das Liegen, das ein Sturz auferlegen würde; er entfernt keinen Zustand, der den Sturz verursacht hat. Verwende `targets: "self"` für eine Antwort nur auf den eigenen Sturz des Wirkenden. Ein Sturz hat keinen Quelleintrag; seine Reaktion kann also kein `cancels`, `blow`, `seesSource` oder `against` tragen. Ein Eintrag mit einem einzigen Ziel fragt bei jedem Sturz einzeln. Der Zustand wirkt sich nur auf die Landung aus. Einen verlangsamten Fall verfolgt die Engine nicht.

**Für eine andere Kreatur antworten** (Capability API 1.131). `for` ist standardmäßig `self`; `ally` schließt den Besitzer aus, `any` schließt ihn ein. Beide fragen Besitzer auf der Seite des Ziels innerhalb des verlangten `within`, in der Entfernungseinheit des Katalogs, und nur bei `aimed` oder `hit`. Diese Schlüssel funktionieren auch an jedem `also`-Moment. `seesSource` verlangt weiterhin Sicht auf den Angreifer. In diesem Beispiel legt Protection der Quelle `own-attacks-disadvantage` auf, bevor die Angriffswürfel geworfen werden. Seine Dauer `this-action` endet, wenn die Aktion aufgelöst oder abgebrochen wird. Ohne ausdrückliche Reichweite zur Quelle erreicht die Antwort eines Umstehenden diese Quelle; `within` misst die Entfernung zur geschützten Kreatur. Deklariere `protected_attack` auf dem Bogen und gib seinem Kampfzustand diese Wirkung:

```json
{
  "kind": "debuff",
  "targets": "enemy",
  "budget": "reaction",
  "reaction": { "on": "aimed", "for": "ally", "within": 5, "at": "source", "seesSource": true },
  "applies": [{ "condition": "protected_attack", "duration": "this-action" }]
}
```

**Die Antwort auf das Ziel legen.** `at: "target"` wirkt auf die angegriffene Kreatur, während `source` der Angreifer bleibt. In diesem Shield-Guardian-Beispiel ist der Träger des Amuletts ein Verbündeter innerhalb von 5; `parrying` gewährt `+2` Verteidigung. Nach der Reaktion wird der angehaltene Treffer gegen die neue Verteidigung dieses Verbündeten geprüft:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 5,
  "budget": "reaction",
  "reaction": { "on": "hit", "for": "ally", "within": 5, "at": "target" },
  "applies": [{ "condition": "parrying", "duration": "this-action" }]
}
```

**Zu Beginn eines Zuges.** `on: "turn-start"` fragt, wenn eine Kreatur auf der Zielseite des Eintrags innerhalb seiner Reichweite ihren Zug beginnt, bevor sie handelt. Diese Kreatur ist die `source`. Ein schädlicher Eintrag antwortet der anderen Seite, ein hilfreicher Eintrag seiner eigenen. Er kann kein `cancels`, `blow`, `against` oder `upTo` tragen. Die Kreaturenaktion Unnerving Mask verlangt einen Wisdom-Rettungswurf; eine Dauer von einer Runde, gezählt anhand der Züge der betroffenen Kreatur, gilt für diesen Zug und endet mit ihm (lass `of: "source"` weg):

```json
{
  "id": "unnerving_mask",
  "name": "Unnerving Mask",
  "range": 30,
  "budget": "reaction",
  "reaction": { "on": "turn-start", "at": "source", "seesSource": true },
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "negates" },
  "applies": [{ "condition": "frightened", "duration": { "rounds": 1 } }]
}
```

**Bei einem Rettungswurf abbrechen.** `cancelSave: { save, dc }` braucht `cancels`; der Besitzer würfelt mit seinen üblichen Rettungswurfmodifikatoren. Ein Erfolg bricht ab, ein Fehlschlag lässt die ursprüngliche Aktion aufgelöst werden, und in beiden Fällen ist die Reaktion verbraucht. `against.actions` nennt eine bis zwölf Werteblockaktionen und gleicht den ganzen Namen ohne Beachtung der Groß- und Kleinschreibung ab (höchstens 80 Zeichen je Name). Rock Catching bildet das Fangen des Felsens ab, indem es den ganzen Angriff einschließlich seines gesamten Schadens abbricht, statt nur seinen Wuchtschaden. Rettungswurf-IDs sind die deines Regelsatzes (`dex` hier; `dex_save` im mitgelieferten 5e-Beispiel):

```json
{
  "on": "aimed",
  "cancels": true,
  "cancelSave": { "save": "dex", "dc": 10 },
  "against": { "actions": ["Rock"] }
}
```

**Mehrere Fallende auffangen.** Ein `falls`-Eintrag mit einem `targetCount` größer als eins bietet die berechtigten Kreaturen an, die durch einen Schlag oder eine Wirkung fallen, innerhalb der Reichweite und auf seiner Zielseite. Menü und Kampfsteuerung wählen standardmäßig alle Berechtigten bis zur Anzahl, die nächsten zuerst; der Spieler kann die Auswahl ändern. Ein späterer Sturz ist ein eigenes Ereignis. Feather Fall verwendet denselben `fallsSafely`-Zustand wie oben:

```json
{
  "kind": "buff",
  "targets": "ally",
  "targetCount": 5,
  "range": 60,
  "budget": "reaction",
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

<a id="not-yet"></a>
## Noch nicht umgesetzt

Die Engine unterstützt Folgendes nicht, daher sollte dein Regelsatz das auch nicht behaupten. Wenn deine Regeln eine dieser Funktionen oder etwas anderes brauchen, das die Engine noch nicht kann, [öffne ein Issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) im Repository von Marinara Engine und beschreibe, was deine Regeln brauchen.

- **Das Brett hat Grenzen.** Eine fliegende Kreatur kann auf keiner Höhe eine feste Zelle passieren, sofern nicht das `passesObjects` eines Zustands es ihr erlaubt. Eine Kreatur bewegt sich nur durch ihr eigenes Gehen, das Gehen eines Reittiers, eine Teleportation, einen Stoß (durch eine vergleichende Probe, einen Eintrag, eine Kreaturenaktion, eine Zone oder ein Brettereignis) oder indem sie mitgezogen oder getragen wird.
- **Der Wurf einer vergleichenden Probe öffnet kein Fenster.** Auf den Wurf kann nicht reagiert werden, auf einen dadurch verursachten Sturz oder Schaden schon.
- **Ein Eintrag kann nur auf acht Momente warten**, `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` und `attacked`; siehe Fenster oben. Diese Momente beobachtet die Engine für einen Eintrag. Die anderen Fenster, etwa beim Weggehen und in der Pause zwischen Zügen, öffnet der Kampf selbst; Einträge können sie nicht anfordern. Es gibt keinen Moment für einen Rettungswurf oder einen Tod.
- **Fenster werden selten verkettet.** Im Kampf ist immer nur ein Fenster offen. Innerhalb eines Fensters öffnet deshalb das meiste kein weiteres: Der Schaden einer Reaktion öffnet kein weiteres Fenster, und ein Angriff als Reaktion oder Signaturaktion wird bei einem Treffer nicht angehalten. Ausnahmen sind ein als Reaktion eingesetzter Katalogeintrag, auf den die Gegenseite antworten kann (ein Konter kann also gekontert werden), ein Angriff auf jemanden, der sich entfernt und der bei einem Treffer angehalten wird, sowie ein als legendäre Aktion gewirkter Zauber, eine Hortaktion oder etwas Bereitgehaltenes, die Fenster wie in einem Zug öffnen. Ein beantwortbarer Sturz, der während eines Fensters verursacht wird, wird zurückgehalten, bis es sich schließt, und dann der Reihe nach erfragt.
- **Nur ein Angriffswurf ist ein Treffer.** Was ohne Angriffswurf Schaden verursacht (Geschosse, die automatisch treffen, eine Fläche, gegen die alle einen Rettungswurf ablegen), öffnet keinen `hit`-Moment.
- **Schadensmodifikatoren gehören zu Angriffstreffern.** Eine Antwort kann ihrem Besitzer einen Schadensmodifikator geben oder eingehenden Schaden mit `resist-all` halbieren; Schadensmodifikatoren verändern eine Wirkung, die nur auf einem Rettungswurf beruht, nur dann, wenn sie `alsoUnrolled` setzen.
- **Es gibt keine Erstattung.** Die Kosten einer abgebrochenen Aktion bleiben verbraucht.
- **Die `modifiers` eines Zustands können nur diese Werte verändern:** Verteidigung, Angriffswürfe, Angriffe gegen den Betroffenen, Rettungswürfe, die Schwierigkeit der Rettungswürfe, die der Betroffene verlangt, Proben, Proben, um den Betroffenen zu finden, Geschwindigkeit, Gesundheitsmaximum sowie verursachter und erlittener Schaden. Diese Liste gilt auch für Stufen und Gegenstandswirkungen. Schadensmodifikatoren verändern nur Angriffstreffer; sie addieren nur dann etwas zu Schaden aus Rettungswürfen oder zu automatischen Treffern, wenn sie `alsoUnrolled` setzen. Die anderen Schlüssel eines Zustands (siehe [Mechanik von Regelsatzeinträgen](ruleset-mechanics.md)) verändern mehr, etwa Attributswerte und die Größe.
- **Eine mit direkten Zahlen geschriebene Kreatur hat keine Wundleiste.** Verwendet der Regelsatz Gesundheit als Leiste, verliert eine solche Kreatur weiterhin Punkte. Mit einem `sheet` markieren Treffer dagegen Kästchen, nachdem ihre eigenen `resist`, `vulnerable` und `immune` angewendet wurden.
- **Ein Zusatzeffekt löst selbstständig aus.** `on` hat nur den Wert `hit`. Daher verbraucht der erste passende Treffer des Zeitraums den Effekt. Es gibt keinen Moment, in dem du nach seiner Nutzung gefragt wirst.
- **Initiative, die Angriffe verschieben, hat Grenzen.** Ein Schlag im ausgebenden Stil würfelt nur die Initiativezahl. Keine Waffe verändert sie, auch nicht ihr `floor`. Nur die Schadensminderung des Ziels verringert einen Schlag im nehmenden Stil, und nur seine Härte stoppt einen im ausgebenden Stil. Ein Zusammenbruch endet nach einer festen Anzahl von Zügen, egal wie weit die Zahl unter die Grenze gefallen ist. Ein Angriff in einem Fenster (ein Angriff auf jemanden, der sich entfernt, eine Reaktion oder eine Signaturaktion) verwendet den ersten Stil.
- **Ein erfundener Gegner absorbiert nichts und hat keine Härte.** Eine Kreatur, die der Game Master für einen Kampf in reinen Zahlen erfindet, wird auf deine Bedrohungsskala begrenzt, und diese sagt nichts über Schadensminderung oder Härte aus; die Kreatur hat daher keines von beidem. Eine als `sheet` geschriebene liest beides von ihrem Bogen ab.
