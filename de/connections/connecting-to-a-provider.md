# Verbindung zu einem KI-Anbieter herstellen

Zum Chatten braucht Marinara Engine ein KI-Modell. Du kannst ein Konto für einen KI-Dienst hinzufügen, seinen API-Key einfügen und ein Modell wählen. Ein API-Key ist ein geheimer Code des Dienstes, mit dem Marinara dein Konto dort nutzen kann. Behandle ihn wie ein Passwort. Du kannst auch das [eingebaute Modell](local-model.md) nutzen, ein kleines Modell, das ohne Key auf deinem Rechner läuft.

## Ein Konto hinzufügen

Bevor du anfängst, hol dir einen API-Key von dem Dienst, den du nutzen willst. Das Fenster **Add account** (Konto hinzufügen) hat für jeden Dienst einen Link **Where do I find my key?** (Wo finde ich meinen Key?). Für die gängigen Dienste öffnet er diese Seiten.

- OpenRouter (hat kostenlose Modelle): `openrouter.ai/keys`
- NanoGPT: `nano-gpt.com/api`
- OpenAI: `platform.openai.com/api-keys`
- Anthropic: `console.anthropic.com/settings/keys`
- Google Gemini: `aistudio.google.com/apikey`

Bei den meisten Diensten musst du dich erst registrieren, bei manchen auch Guthaben aufladen, bevor ein Key funktioniert. Andere Dienste findest du unter [Unterstützte KI-Anbieter](providers-reference.md). Wie du ohne Key ein Modell auf deinem eigenen Rechner nutzt, steht unter [Eingebautes Modell einrichten](local-model.md).

1. Klick in der oberen Leiste auf **Connections** (Verbindungen). Das Panel öffnet sich rechts. Hast du noch keine Konten, fragt es **Where do your models come from?** und zeigt einige Dienste. Klick auf einen Dienst, nicht auf **Built-in model** (eingebautes Modell). Das Fenster **Add account** öffnet sich direkt beim Schritt für den Key. Mach bei Schritt 4 weiter.
2. Klick auf **Add** (Hinzufügen). Das Fenster **Add account** öffnet sich mit einer gemeinsamen Liste aller Dienste.
3. Klick auf den gewünschten Dienst. Such im Feld **Search providers** (Anbieter suchen) oder filtere mit **Text**, **Image** (Bild), **Video**, **Voice** (Stimme), **Decision** (Entscheidung) oder **Music** (Musik). Jede Kachel zeigt, welche Typen der Dienst anbietet.
4. Klick auf **API key** und füge deinen Key ein. Klick auf die Schaltfläche mit dem Auge, um zu prüfen, ob du den Key vollständig eingefügt hast.
5. Klick auf **Connect** (Verbinden). Marinara testet den Key. Klappt es, siehst du **Connected** und die Zahl der gefundenen Modelle.
6. Unter **Found in … — use it for:** steht jede Zeile für eine Aufgabe wie **Main** oder **Images**. Hak die Aufgaben an, die das gefundene Modell übernehmen soll. Hat der Dienst keine Modellliste, tipp die Modell-ID in die Zeile. Klick auf **Done** (Fertig). Möchtest du das Konto ohne Aufgaben speichern, klick stattdessen auf **Skip** (Überspringen).
7. Das Fenster schließt sich. Eine Meldung nennt die Aufgaben, die das Konto jetzt übernimmt, oder nach **Skip** die Zahl seiner Modelle. Um weitere Modelle hinzuzufügen, klick am Konto auf **⋯** und wähl **Add model** (Modell hinzufügen).

Schritt 6 sieht anders aus, wenn du Add von einer dieser Stellen aus öffnest:

- **Ein neuer Chat:** Das Fenster zeigt die Modelle des Dienstes. Modelle mit **Recommended** (Empfohlen) stehen oben. Klick auf ein Modell, um es hinzuzufügen, oder tipp einen Namen in **Search or enter model ID…** (Suchen oder Modell-ID eingeben…). Weißt du nicht, welches du nehmen sollst, nimm eines mit **Recommended**. Du kannst es später ändern. Lass **Make … my Main model** (… zu meinem Main-Modell machen) angehakt: Main ist die Aufgabe, deine Chat-Antworten zu schreiben. Hast du schon ein Main-Modell, erscheint stattdessen die Schaltfläche **Set … as Main** (… als Main festlegen). Klick dann auf **Start chatting** (Chat starten).
- **Eine Aufgabenauswahl:** Das Fenster zeigt dieselbe Liste. Füg ein Modell hinzu und klick auf **Done**. Die Aufgabe nutzt es von da an. Bei **Decision** und **Voice** klickst du zuerst auf **Test decision** (Entscheidung testen) oder **Test voice** (Stimme testen). **Done** erscheint erst, wenn der Test bestanden ist.

Das Panel zeigt dein Konto. **Connected** in Schritt 5 bedeutet bereits, dass der Key funktioniert. Ist das neue Modell dein Main-Modell, starte einen Chat und schick eine Nachricht: Kommt eine Antwort, funktioniert alles. Hattest du schon ein Main-Modell und hast **Main** in Schritt 6 nicht angehakt, nutzen neue Chats weiterhin das alte. Um das neue Konto zu nutzen, füge ihm ein Modell hinzu (**⋯** → **Add model**) und wähl dieses Modell dann für einen Chat oder eine Aufgabe (siehe [Das Modell für jede Aufgabe wählen](#choosing-the-model-for-each-job)).

Wenn es nicht funktioniert hat:

- **The key was not accepted. Check that you copied all of it.** Füge den Key erneut ein und klick auf **Try again** (erneut versuchen). Der Key muss von dem Dienst stammen, den du gewählt hast.
- **The service is busy, or your credit is used up.** Lade auf der Website des Dienstes Guthaben auf, oder warte und versuch es erneut.
- **Marinara could not reach** den Dienst. Prüf deine Internetverbindung und klick dann auf **Try again**.

### Optionale Kontofelder

Der Schritt für den Key hat außerdem diese Felder, die meisten davon unter **More options** (Weitere Optionen). Lass sie leer, solange du sie nicht brauchst.

- **Name (optional)**: der Name, den das Panel anzeigt. Wenn du es leer lässt, verwendet Marinara den Namen des Dienstes. Ein zweites Konto für denselben Dienst bekommt die letzten 4 Zeichen seines Keys, etwa `OpenAI · …a1b2`.
- **Address** (Adresse): wohin Marinara die Anfragen schickt. Ist das Feld leer, nutzt Marinara die eigene Adresse des Dienstes. Füll es nur für einen Proxy, ein Gateway oder einen Server aus, den du selbst betreibst. Dienste mit Anmeldung auf deinem Rechner zeigen es nicht an. Bei einem Dienst, der das Chatformat von OpenAI nutzt, funktioniert auch eine vollständige Adresse, die auf `/chat/completions` endet. Marinara verwendet dann für jede Anfrage den Teil davor.
- **Anfragen pro Minute**: begrenzt, wie viele Anfragen Marinara pro Minute an dieses Konto sendet. Lass das Feld leer, wenn du kein Limit möchtest. Erlaubt sind Werte von 1 bis 600.
- **Parallele Aufträge**: wie viele Anfragen gleichzeitig laufen. Leer bedeutet kein Limit, außer bei einem Custom-Konto auf deinem eigenen Rechner oder im Heimnetzwerk (oder einem als selbst gehostet markierten Konto): Dort bedeutet leer zwei Anfragen gleichzeitig. Erlaubt sind Werte von 1 bis 16. In **Konto bearbeiten** heißt dieselbe Einstellung **Parallele Anfragen**. Warten Anfragen auf einen freien Platz, hat die Antwort Vorrang vor Arbeiten im Hintergrund. Siehe [Anfragen werden nach Aufgaben geordnet](local-self-hosted.md#requests-go-in-task-order).

Manche Dienste nutzen statt eines Keys eine Anmeldung auf deinem Rechner. Sie tragen die Markierung **Sign in** und haben kein Key-Feld. Siehe [Abo-Verbindungen für Claude, ChatGPT und Grok](subscription-clis.md). Für einen Server auf deinem eigenen Rechner siehe [Ein lokales oder selbst gehostetes Modell verbinden](local-self-hosted.md). Nach einem fehlgeschlagenen Test erscheint **Continue anyway** (trotzdem fortfahren). Damit speicherst du das Konto ohne bestandenen Test.

<a id="adding-a-music--sound-effects-account"></a>

### Ein Konto für Musik und Soundeffekte hinzufügen

Ein Konto vom Typ **Music & sound effects** (Musik und Soundeffekte) komponiert Musik und Soundeffekte für den Game mode, die **Sound cues** (Sound-Cues) in Roleplay und Agenten wie Gacha Forge. Es ist von den Sprachkonten getrennt, die Nachrichten vorlesen.

1. Klick in **Add account** auf **Music**. Die Liste zeigt **ElevenLabs**, **SunoAPI** und **Own music server** (eigener Musikserver).
2. Klick auf deinen Dienst.
3. Füge seinen API-Key ein. Bei **Own music server** tippst du zuerst die **Server address** (Serveradresse) ein. Der Key ist dort optional.
4. Klick auf **Connect**. Marinara speichert das Konto, ohne den Key zu testen. Soundeffekte sind eingeschaltet. Musik ist bei **ElevenLabs** und **Own music server** eingeschaltet. Bei SunoAPI bleibt Musik aus, bis du im nächsten Schritt die Callback-URL einträgst. Bei **ElevenLabs** schließt sich das Fenster, und das Konto ist einsatzbereit.
5. Bei **SunoAPI** oder **Own music server** öffnet sich der Modell-Editor des Kontos. Trag für SunoAPI die **SunoAPI music callback URL** (Callback-URL für SunoAPI-Musik) ein und schalte **Music generation** (Musikgenerierung) ein. Wähl für deinen eigenen Server das **Generation API format** (API-Format für die Generierung) und trag die Endpunktpfade ein. Speichere dann.

Dein erstes Konto für Music & sound effects wird zum Standardkonto, das die Game-Einrichtung mit **Use the default music & sound effects account** (Standardkonto für Musik und Soundeffekte verwenden) nutzt. Um den Key zu prüfen, öffne das Modell des Kontos mit **Edit model** (Modell bearbeiten) und klick auf **Generate test music** (Testmusik generieren). Jeder Testtitel kann bei deinem Dienst Geld kosten. Einzelheiten zu den einzelnen Diensten stehen unter [Musik und Soundeffekte](providers-reference.md#music--sound-effects).

### Einen Chat ohne Konto starten

Startest du einen Chat, bevor du ein Modell hast, öffnet Marinara zuerst das Fenster **Add account**. Klick nach **Connect** auf ein Modell und dann auf **Start chatting**.

## Das Connections-Panel

Konten verwaltest du im Panel **Connections**. Oben hat es drei Tabs:

| Tab | Inhalt |
| --- | --- |
| **Konten** | Deine Konten, jeweils mit den gespeicherten Modellen darunter. Siehe [Verbindungen organisieren](organizing-connections.md). |
| **Aufgaben** | Welches Modell welche Aufgabe übernimmt. Siehe [Das Modell für jede Aufgabe wählen](#choosing-the-model-for-each-job). Der Tab wird markiert, wenn eine Aufgabe Aufmerksamkeit braucht. |
| **Built-in** | Die Modelle, die Marinara auf diesem Gerät ausführt, unter **Auf diesem Gerät**, sowie Modellserver, die es auf deinem Computer gefunden hat. Siehe [Eingebautes Modell einrichten](local-model.md). Auf einem Handy erscheint der Tab nur, wenn es etwas anzuzeigen gibt. |

Der Tab **Konten** hat oben diese Bedienelemente:

- **Hinzufügen** öffnet **Konto hinzufügen**, und **Importieren / Exportieren** öffnet **Verbindungen importieren / exportieren**. Siehe [Exportieren und importieren](organizing-connections.md#export-and-import).
- Das Suchfeld **N Modelle durchsuchen** filtert die Liste beim Tippen.
- **Sort accounts** neben dem Suchfeld und **Weitere Aktionen** (drei Punkte) mit **Select models**, **Alle Konten exportieren** sowie Einstellungen zum Einklappen, Gruppieren und für Kennzeichnungen.
- **Neuer Ordner**. Siehe [Ordner](organizing-connections.md#folders).

Ein **Konto** ist ein gespeicherter Key, eine gespeicherte Anmeldung oder eine gespeicherte Adresse für einen Dienst. Nutzt du zwei Keys für denselben Dienst, hast du zwei Konten. Ein **Modell** ist ein einzelnes KI-Modell, das du aus einem Konto gespeichert hast. Jedes gespeicherte Modell behält seine eigenen Einstellungen.

<a id="choosing-the-model-for-each-job"></a>

## Das Modell für jede Aufgabe wählen

Eine Aufgabe ist etwas, das ein Modell für dich erledigt. **Main** schreibt die Antworten in deinen Chats, **Agents** (Agenten) betreibt die Hilfsagenten, und andere Aufgaben erzeugen Bilder, sprechen oder beantworten Ja/Nein-Fragen für Agenten.

Um alle Aufgaben zu sehen, klick im Panel **Verbindungen** auf den Tab **Aufgaben**. Eine Aufgabe, die Main folgt, nutzt das Main-Modell. Eine Aufgabe mit einem Problem, etwa weil das Konto ihres Modells ausgeschaltet ist, wird mit ihrem eigenen Modell und einer Schaltfläche zum Beheben aufgeführt. Der Tab **Aufgaben** listet die Aufgaben in dieser Reihenfolge:

| Teil | Inhalt |
| --- | --- |
| **Main** | Das Main-Modell und sein Modell unter **If it fails** (falls es fehlschlägt), sofern es eines hat. |
| **Own model** (eigenes Modell) | Aufgaben mit einem eigenen Modell und Aufgaben mit einem Problem, das behoben werden muss. |
| **Follow Main** (Main folgen), **Follow Agents** (Agenten folgen) | Aufgaben, die das Modell von Main oder von Agents nutzen, als kleine Schaltflächen. |
| **Off** | Aufgaben, die noch kein Modell haben, als kleine Schaltflächen. **Pick** (Auswählen) bedeutet, dass deine Konten Modelle dafür haben. **Add** bedeutet, dass sie keine haben, und **Set up** (Einrichten) bedeutet, dass für die Aufgabe zuerst etwas installiert werden muss. |

Neben Main, Agents und den Medienaufgaben enthält die Seite **Bilder lesen** und **Zeitpläne**. **Zeitpläne** ist das Modell, das Charakterzeitpläne schreibt (siehe [Zeitpläne](../conversation/schedules.md)); solange es kein Modell hat, folgt es dem Chat-Modell und dann Main. Jede Aufgabe steht genau einmal auf der Seite. Klick auf den Tab **Konten**, um zur Liste zurückzukehren.

Um das Modell für eine Aufgabe zu ändern, klick auf ihre Zeile oder ihre Schaltfläche. **Modell für** diese Aufgabe öffnet sich, außer bei drei Zeilen. **Decision** und **Embeddings** öffnen ihre eigenen Regler (siehe [Decision-Modelle](decision-models.md) und [Unterstützte KI-Anbieter](providers-reference.md#embeddings)). **Diktat (Speech to Text)** öffnet die Spracheinrichtung. **Main**, **Agenten**, **Decision**, **Stimme (Text to speech)**, **Diktat (Speech to Text)** und **Bilder lesen** haben außerdem ein Reglersymbol, das ihr Einstellungsfenster öffnet; das Einstellungsfenster für **Bilder lesen** enthält die Anweisungen, die Marinara an das Modell sendet (siehe [Bildbeschreibungen](../prompts/generation-parameters.md#what-the-reading-model-is-asked)). Wählst du ein Modell für **Stimme (Text to speech)**, wird Text to speech eingeschaltet.

In **Model for**:

1. Sieh dir die Liste an.
2. Klick auf ein Modell. Die Liste zeigt es unter **Now** (jetzt), danach deine Modelle unter **Starred** (mit Stern markiert) und dann deine gespeicherten Modelle nach Konto. Klick auf ein Konto, um seine Modelle zu sehen. Tipp in **Search all models or paste a model ID** (alle Modelle durchsuchen oder Modell-ID einfügen), um alle Konten auf einmal zu durchsuchen. Speichern musst du ein Modell vorher nicht.

**If it fails** oben im Fenster wählt ein zweites Modell, das antwortet, wenn das erste fehlschlägt. Unter **More actions** unten findest du **Add account**, das das Fenster zum Hinzufügen öffnet.

### Wenn eine Funktion ein Modell braucht

Eine Funktion, die ohne eine bestimmte Art von Modell nicht arbeiten kann, zeigt den Hinweis **Needs an image model** (oder entsprechend für Video, Audio, Decision oder Chat). Du siehst ihn auf der Karte des Agenten im Panel **Agents**, in den **Chat settings** (Chat-Einstellungen), im Agenten-Editor sowie in den Fenstern für Bilder und Videos. Klick daneben auf **Set up** und wähl dann ein Modell. Du kannst auch unten **More actions** öffnen und auf **Add account** klicken. Der Hinweis verschwindet, sobald die Aufgabe ein Modell hat.

## Ein Konto testen

**Connect** testet den Key bereits. Um später erneut zu testen, öffne im Panel das Menü **⋯** des Kontos und klick auf **Test**. Der Konto-Editor (**Edit account**) hat **Test account** (Konto testen). Das prüft Key und Adresse so, wie du sie eingetippt hast, noch vor dem Speichern.

<a id="choosing-a-model-for-one-chat"></a>

## Ein Modell für einen einzelnen Chat wählen

Ein neuer Chat nutzt dein **Main**-Modell. Um einem einzelnen Chat ein anderes Modell zu geben, klick im Eingabebereich des Chats auf die Modell-Schaltfläche (das Link-Symbol, beschriftet mit dem aktuellen Modell) oder nutze das Feld **Model** (Modell) unter **Chat settings → Connection** (Chat-Einstellungen → Verbindung). Beide öffnen **Model for this chat** (Modell für diesen Chat):

- **Jetzt** zeigt das Modell, das der Chat nutzt. Neben dem vollständigen Namen stehen seine Aufgaben wie **Main**, darunter steht sein Konto. **Jetzt** bleibt sichtbar, solange ein Konto oder **Mit Stern markiert** offen ist. Auf einem Handy blendet die Auswahl, die du über **Chat-Einstellungen** öffnest, **Jetzt** aus, wenn der Bildschirm niedrig, der Text groß oder die Tastatur geöffnet ist. So passen mehr Modelle hinein. In der Liste bleibt das aktuelle Modell markiert.
- **Starred** listet deine mit Stern markierten Modelle, danach listet **Recent** (zuletzt genutzt) die Modelle, die du zuletzt auf diesem Gerät gewählt hast. Mit **Edit order** (Reihenfolge bearbeiten) änderst du die Reihenfolge unter **Starred** (siehe [Mit Stern markierte Modelle](organizing-connections.md#starred-models)).
- **Search models or paste an ID…** (Modelle suchen oder ID einfügen) durchsucht alle Konten. Ist ein Konto offen, durchsucht das Feld nur dieses Konto. Klick auf **Search all accounts** (Alle Konten durchsuchen), um die übrigen zu durchsuchen.
- Klick auf ein Konto, um seine Modelle zu sehen: zuerst **Starred**, dann **Saved** (gespeichert), also deine gespeicherten Modelle mit ihren eigenen Einstellungen, dann alle übrigen. Eine lange Liste ist zunächst hinter **Browse all N models** (alle N Modelle durchsuchen) eingeklappt. Klick darauf, um alle Modelle anzuzeigen.
- Die Kontenliste richtet sich nach **Group by account** und **Group by folder**. Bei einer Gruppierung nach Ordner steht jedes Konto unter seinem Ordner.
- Die Modellauswahl öffnet sich auf diesem Gerät dort, wo du sie verlassen hast: unter **Starred**, in einem Konto oder in einem Ordner.
- In einer langen Liste zeigen Schaltflächen wie **Claude**, **GPT** und **DeepSeek** jeweils nur eine Modellfamilie. **All** (alle) zeigt wieder alle Modelle. Das Suchfeld berücksichtigt diese Schaltflächen nicht.
- In der unteren Zeile stehen **Follow Main**, **Shuffle** (Zufallsauswahl) und **More actions**. **Follow Main** hebt die eigene Auswahl des Chats auf und erscheint gedrückt, solange der Chat Main folgt. **Shuffle** wählt ein Modell aus dem Pool per Zufall. **More actions** enthält **Add account** und die Anzeigeeinstellungen aus dem Menü **⋯** des Panels Connections: **Show cost badges**, **Prices, plan badges and balances** sowie **Group by account** und **Group by folder**, solange die Kontenliste zu sehen ist. Änderungen hier gelten auch im Panel.

Eine Auswahl ändert nur diesen Chat. Die Meldung nach einer Auswahl bietet **Zu meinem Main-Modell machen** und **Rückgängig** an. Um diese Meldung auszuschalten, öffne **Verbindungen → Aufgaben**, klick bei **Main** auf die Schaltfläche für die Einstellungen und schalte **Show model switch notice** (Hinweis zum Modellwechsel anzeigen) aus. Im Game mode heißt das Feld **GM-/Gruppenmodell**.

## Häufige Fehler

Schlägt ein Test oder eine Nachricht fehl, prüf zuerst diese Punkte:

- Ein falscher oder abgelaufener Key. Klick am Konto auf **⋯**, wähl **Replace key** (Key ersetzen) und füge den Key erneut ein. Ein Konto ohne Key zeigt **Needs key**.
- Ein ausgeschaltetes Konto. Es zeigt **Off**. Klick in seinem Menü **⋯** auf **Turn on** (einschalten).
- Ein Key von einem anderen Dienst. Jeder Dienst braucht seinen eigenen Key.
- Eine blockierte **Adresse**. Lass das Feld leer, um die eigene Adresse des Dienstes zu verwenden.

Weitere Lösungen stehen unter [Fehlerbehebung in Marinara Engine](../TROUBLESHOOTING.md).

## Verwandte Anleitungen

- [Verbindungen organisieren](organizing-connections.md)
- [Unterstützte KI-Anbieter](providers-reference.md)
- [Abo-Verbindungen für Claude, ChatGPT und Grok](subscription-clis.md)
- [Ein lokales oder selbst gehostetes Modell verbinden](local-self-hosted.md)
