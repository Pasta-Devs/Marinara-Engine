# Game Mode: Ein Spiel als DM leiten

Du kannst ein Spiel selbst leiten, statt die Geschichte der KI zu überlassen. Du schreibst die Szenen und entscheidest, was passiert. Der KI-Game-Master (GM) setzt deine Szenen auf dem Bildschirm um und kümmert sich um Regeln, Würfel, Charakterbögen und Kämpfe. In einem gemeinsamen Spiel ist der Gastgeber der DM.

<a id="choose-who-runs-the-game"></a>
## Wählen, wer das Spiel leitet

Im Einrichtungsassistenten findest du im Schritt **Gruppe** die Auswahl **Who runs the game** (wer das Spiel leitet):

| Auswahl | Was du machst | Was die KI macht |
| ------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **AI Game Master** (KI-Game-Master) | Deinen Charakter spielen. | Leitet die Geschichte, regelt das Spiel und führt die Kämpfe. Das ist der Standard. |
| **Co-DM** | Mitspielen und die Geschichte lenken: dem GM sagen, was als Nächstes passiert und wann Kämpfe beginnen. | Kümmert sich um Regeln, Würfel und Bögen und folgt deinen Anweisungen. |
| **You are the DM** (du bist der DM) | Die Szenen schreiben. Du hast keinen eigenen Charakter in der Geschichte. | Setzt deine Szenen auf dem Bildschirm um und kümmert sich um Regeln, Würfel, Bögen, Kämpfe und die Reaktionen der Party. |

Bei **Co-DM** oder **You are the DM** erscheinen zwei weitere Einstellungen:

- **The AI can start fights too** (auch die KI darf Kämpfe beginnen): Ist das aus, beginnt ein Kampf nur auf deine Anweisung.
- **The AI plays the party's reactions** (die KI spielt die Reaktionen der Party, nur bei **You are the DM**): Nach deiner Szene reagieren Partymitglieder, die kein Spieler steuert, innerhalb ihrer Rolle. Ist das aus, sagen sie nur, was du für sie schreibst.

Du kannst außerdem eine **Opening scene (optional)** schreiben, also eine optionale Eröffnungsszene. Das Spiel beginnt wortwörtlich damit. Lässt du das Feld leer, bereitet die KI nur den ersten Schritt deiner Geschichte vor und übergibt dann an dich.

<a id="write-your-story"></a>
## Deine Geschichte schreiben

Im Schritt **Ziele** hältst du unter **Your story (optional)** deinen geplanten Handlungsverlauf fest: die großen Momente, Schurken, Geheimnisse und ein mögliches Ende. Der GM folgt deinem Plan und schreibt ihn nie um. Andere Spieler sehen ihn nie. Schreibst du die Schritte als Liste, zeigt der DM-Schirm sie als deinen Handlungsplan an.

Wer das Spiel leitet und wie deine Geschichte verlaufen soll, kannst du jederzeit unter **Sitzung → DM → Einstellungen** ändern.

<a id="write-a-turn"></a>
## Einen Zug schreiben

Wenn du der DM bist, schreibst du deinen Zug im Nachrichtenfeld als Szene. Der GM setzt sie fast wortwörtlich auf dem Bildschirm um und ergänzt, was sich daraus ergibt: Würfe, Änderungen an Gegenständen und Bögen sowie Szenen- und Musikwechsel.

Setze alles, was nur der GM wissen soll, in doppelte Klammern, etwa `((the innkeeper is lying))`. Der GM liest es und zeigt es nie in der Geschichte. Andere Spieler sehen es nie, und auch die Zusammenfassungen der Geschichte, der Lorebook Keeper und die Porträterstellung lesen es nicht.

Die **DM tools** (DM-Tools) über dem Nachrichtenfeld helfen dir beim Schreiben:

- **Write draft** (Entwurf schreiben) schreibt die nächste Szene aus deinen Notizen, die du anschließend bearbeiten kannst.
- **Polish** (sprachlich überarbeiten) verbessert die Formulierungen deiner Szene und behält alles bei, was darin passiert.
- **Ideas** (Ideen), **Person**, **Fight** (Kampf) und **Recap** (Rückblick) schlagen vor, was als Nächstes passieren könnte, erstellen eine neue Person, entwerfen einen Kampf für die Party oder fassen die bisherige Geschichte zusammen.
- **Make something happen** (etwas geschehen lassen) ergänzt deinen Zug um eine Aktion: eine Probe verlangen, einen Kampf beginnen, einen Gegenstand geben oder wegnehmen, jemanden heilen oder verletzen, eine Belohnung vergeben, die Szene wechseln, jemanden auftreten lassen oder die Sitzung beenden. Eine Probe kann verborgen sein: Der GM wägt die Fertigkeit des Charakters gegen die Schwierigkeit ab, ohne zu würfeln. Die Spieler sehen davon nichts.

<a id="the-dm-screen"></a>
## Der DM-Schirm

Drück `Shift+D` oder klick in den DM-Tools auf **DM screen** (DM-Schirm), um den DM-Schirm über dem Spiel zu öffnen. Mit `Esc` kehrst du zur Geschichte zurück. Er zeigt:

- **Gruppe**: die Gesundheit jedes Mitglieds und Aktionen, die du mit einem Tippen ausführst.
- **Story plan** (Handlungsplan): die Schritte deiner Geschichte oder die Ziele einer Experience. Markiere den Schritt, an dem die Geschichte gerade steht, und der GM erfährt davon.
- **People met** (bekannte Personen) und **Places** (Orte), nach ihrem Standort gruppiert, mit dem Ort der Party zuerst. **Add person** (Person hinzufügen) fügt dem Spiel jemanden hinzu, mit einem Geheimnis, das nur der GM kennt.
- **Prepared fights** (vorbereitete Kämpfe): die Kämpfe einer Experience und deine gespeicherten Kämpfe, bereit zum Starten.
- **My notes** (meine Notizen): private Notizen, die nur du siehst. Sie werden nie an den GM gesendet.

Links auf dem DM-Schirm öffnen den Spieldaten-Editor. Dort kannst du Quests, Kämpfe, Personen und den Handlungsbogen der KI ändern.

<a id="fights"></a>
## Kämpfe

Beim Kampfstil **Narrated** (erzählt) spielt sich ein Kampf in deinen Szenen ab. Der GM spielt die Züge der Gegner, die du offenlässt, nach den Regeln aus, entscheidet aber nie, wie der Kampf endet. Das bestimmst du.

Während eines erzählten Kampfes zeigt der DM-Schirm einen **Fight tracker** (Kampf-Tracker): die Runde sowie die Gesundheit und den Zustand jedes Gegners und ob er noch am Kampf teilnimmt. Wenn du einen vorbereiteten Kampf startest, wird der Tracker ausgefüllt. Der GM sieht deine Werte in jedem Zug und richtet seine Erzählung danach. Zum Beenden wähle **End fight** (Kampf beenden): **Party wins** (Party gewinnt), **Foes give up** (Gegner geben auf), **Party escapes** (Party entkommt) oder **Party loses** (Party verliert).

Bei den anderen Kampfstilen wird der gewohnte Kampfbildschirm verwendet. Siehe [Game Mode: Kampf](combat.md).

<a id="related-guides"></a>
## Weitere Anleitungen

- [Game Mode: Erste Schritte](getting-started.md)
- [Game Mode: Erzähleinstellungen](story-settings.md)
- [Game Mode: Kampf](combat.md)
- [Game Mode: Sitzungen und Spielstände](sessions-and-saves.md)
