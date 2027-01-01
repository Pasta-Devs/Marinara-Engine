# Darstellungseinstellungen

Der Tab **Appearance** (Darstellung) bestimmt, wie Marinara aussieht: Farben, Textgröße, Chat-Layout und das Aussehen der Nachrichten in jedem Chat-Modus.

Suchst du etwas anderes?

- Eine andere Schrift: [Eigene Schriftarten und Google Fonts](fonts.md).
- Ein Hintergrundbild für den Chat: [Chat-Hintergründe](chat-backgrounds.md).
- Ein eigenes Theme (**Einstellungen → Erscheinungsbild → Design-Bibliothek**): [Eigene CSS-Themes](custom-css-themes.md).
- Das eigene Aussehen eines Charakters im Chat: [Anleitung zum Card-CSS-Theming](card-css-theming.md).

## Die Darstellungseinstellungen öffnen

1. Öffne **Settings** (Einstellungen).
2. Wähle den Tab **Appearance**.
3. Wähle ein Thema oder **All settings**.

Die Themen sind **App-Stil**, **Design-Bibliothek**, **Text & Skalierung**, **Tracker-Panel**, **Conversation-Darstellung**, **Roleplay-Darstellung**, **Spiel-Präsentation**, **Atmosphäre** und **Hintergründe**.

Um neu anzufangen, klick oben in **App style** auf **Reset appearance** (Darstellung zurücksetzen). Das setzt den ganzen Tab auf die Marinara-Standardwerte zurück, entfernt den Hintergrund des aktuellen Chats und deaktiviert ein aktives Theme aus der Theme library.

## Darstellung der App

### Color scheme und Visual style

In **App style** bietet das Dropdown-Menü **Color scheme** (Farbschema) **Dark** (der Standard) und **Light**. Die App ändert sich sofort. Farben mit getrennten Standardwerten für Dark und Light richten sich danach, bis du eigene festlegst.

**Visual style** (visueller Stil) hat zwei Karten. **Default (Marinara)** ist ein Retro-Y2K-Look mit Leuchteffekten. **SillyTavern** ist ein aufgeräumter, minimalistischer Look. Die Wahl ändert nur das Aussehen und hat nichts mit dem Import aus SillyTavern zu tun.

### App-Hintergrund und Akzentfarbe

**Akzentfarbe** akzeptiert eine einfarbige Angabe oder einen Farbverlauf, also einen weichen Übergang zwischen zwei oder mehr Farben. Mit **Reset to default** (auf Standard zurücksetzen) leerst du das Feld und kehrst zum Standard zurück.

| Einstellung | Was sie färbt | Standard |
| --- | --- | --- |
| **Akzentfarbe** | Schaltflächen, aktive Symbole, Fokusrahmen, Hervorhebungen, Panel-Umrandungen und die Bedienelemente rund um den Chat. | **Marinara gradient**, ein Verlauf aus Pink, Orange und Cyan |

Um den Hintergrund der Grundfläche der App zu ändern, nutze den **UI editor** (Oberflächen-Editor) in **App style**:

1. Öffne das Dropdown-Menü, das **Choose what to change…** (Was soll geändert werden) zeigt, und wähle **Whole app** (ganze App).
2. Klick auf **Background** (Hintergrund) und wähle eine Farbe oder einen Farbverlauf.
3. Klick auf **Save** (Speichern).

Ohne gespeicherten Hintergrund verwendet die App `#121114` in Dark und `#faf8ff` in Light. Um zum Standard zurückzukehren, öffne erneut **Whole app** und klick auf **Reset to default**.

Ein Wert wie `#121114` ist ein Hex-Farbcode, eine Kurzschreibweise für eine Farbe.

Zwei Schalter verändern das Verhalten des Akzents. Es kann immer nur einer davon an sein.

- **Pulse accent colors** animiert deinen Akzent. Einfarbige Töne werden heller und dunkler, Farbverläufe wandern durch ihre Farben. Standardmäßig ist die Option aus.
- **RGB mode** schickt den Akzent durch einen Regenbogen. Deine gespeicherte **Akzentfarbe** bleibt unverändert. Standardmäßig ist die Option aus.

Fordert dein Gerät reduzierte Bewegung an, entfallen beide Animationen.

**Tint menus with the accent color** (Menüs mit der Akzentfarbe tönen; standardmäßig aus) legt eine durchscheinende Tönung in deiner Akzentfarbe über jedes Menü, jede Liste und jedes Pop-up, auch auf dem Handy. Die Tönung ist links oben stärker und läuft nach rechts unten aus. Sie wechselt die Farbe zusammen mit **Akzent-Puls** und **RGB-Modus**. Ist keines von beiden an und dein Akzent ein Farbverlauf, nimmt die Tönung die Hauptfarbe des Verlaufs. Sehr helle Akzente werden in Dark abgemildert und sehr dunkle in Light, damit der Text lesbar bleibt. Die schwebenden Fenster behalten ihre eigene Farbe.

<a id="other-app-style-controls"></a>
### Weitere Bedienelemente in App style

- **Marinara-Mauszeiger** (standardmäßig an) nutzt den Marinara-Zeiger in der Akzentfarbe. Schalte die Option aus, um deinen Systemzeiger zu nutzen oder den Zeiger von einem eigenen Theme steuern zu lassen.
- **Reduce motion and effects** (Umgebungsanimationen und Effekte reduzieren) stoppt dekorative Animationen, Umgebungspartikel, rotierende Vorschauen und das schrittweise Einblenden von Text. Marinara tut das auch, wenn dein Gerät reduzierte Bewegung anfordert. Die Desktop-App schaltet die Einstellung ein, wenn du **Hardware acceleration** (Hardwarebeschleunigung) im [Menü ihres Tray-Symbols](../installation/desktop-app.md#use-the-tray-icon) ausschaltest. Du kannst sie wieder ausschalten.
- **Show dice rolls as text** (Würfe als Text anzeigen, standardmäßig aus) zeigt jeden Wurf als kurze Textzeile mit den Würfeln, ihren Ergebnissen und der Summe statt als animierte Würfel. Gewürfelt wird trotzdem, und das Modell und das Game bekommen weiterhin die Ergebnisse. Die Option gilt in jedem Chat-Modus, auch für die Würfel in Fertigkeitsproben.
- **Breite der Desktop-Seitenleiste** legt die Breite der Seitenleiste auf einem Computer fest, von 280 bis 480 px. **Chats** und die Panels, etwa **Charaktere** und **Einstellungen**, öffnen sich alle in dieser einen Seitenleiste. **Breite zurücksetzen** setzt sie auf 320 px zurück. Du kannst auch den inneren Rand der Seitenleiste ziehen. Auf Smartphones und Tablets bleiben die Panels im Vollbild.
- **Position der Seitenleiste** dockt die Seitenleiste **Rechts** (Standard) oder **Links** im Fenster an. Bei **Links** wird die obere Leiste gespiegelt: **Chats** und die Panel-Schaltflächen wandern nach links, **Startseite** nach rechts. Auf Smartphones und Tablets wird die obere Leiste ebenfalls gespiegelt: Auf einem Smartphone im Hochformat wandert die Schaltfläche **Mehr** nach links, und ihr Menü öffnet sich von dort. Die Panels öffnen sich dort weiterhin im Vollbild.
- **Compact app header** fasst die obere Leiste und die Tabs der **Startseite** in einer Zeile zusammen. Bei wenig Platz haben angeheftete Apps Vorrang.
- **Full-width top bar** platziert die Desktop-Seitenleiste und angedockte Fenster unter der oberen Leiste, damit deren Schaltflächen an ihrem Platz bleiben.
- **Seasonal themes** (Saisonale Themes, standardmäßig an) schmückt Marinara an Feiertagen und wechselt Mari automatisch. Feiertags-Maris werden an denselben Tagen freigeschaltet, auch wenn der Schalter aus ist.
- **Chat settings in the top bar** (Chat-Einstellungen in der oberen Leiste, standardmäßig aus) verschiebt die Schaltfläche **Chat settings** am Telefon oder in einem schmalen Fenster (unter 768 Pixeln) in die obere Leiste neben **More**, statt sie über dem Chat schweben zu lassen. Das gilt in jedem Chat-Modus. In breiteren Fenstern schwebt die Schaltfläche weiterhin.

### App icon

Die Desktop-App und die Handy-Apps können ein anderes Symbol zeigen. Im Browser gibt es diese Einstellung nicht, in der Termux-APK auch nicht.

1. Öffne **Settings → Appearance → App style** (Einstellungen → Erscheinungsbild → App-Stil).
2. Wähl unter **App icon** (App-Symbol) eines der sieben Symbole.

Um zum üblichen Symbol zurückzukehren, wähl **Default** (Standard).

| App | Wo dein Symbol erscheint |
| --- | --- |
| Android | Auf dem Startbildschirm und in der App-Liste, ein paar Sekunden nachdem du die App verlassen hast. |
| iPhone und iPad | Auf dem Home-Bildschirm, sofort. Das System zeigt dazu eine Meldung. |
| Windows | Im Fenster, in der Taskleiste und im Infobereich. Verknüpfungen behalten das Standardsymbol. |
| macOS | Im Dock, solange die App geöffnet ist. |
| Linux | Im Fenster und im Infobereich. Dock und Anwendungsmenü behalten eventuell das Standardsymbol. |

Die App merkt sich diese Auswahl auf dem Gerät, auf dem du sie getroffen hast. Sie steckt weder in deinen Backups noch in deinem Profil, und deine anderen Geräte behalten ihr eigenes Symbol. Ein Update der App ändert daran nichts.

### Chat widget style

**Chat-Widget-Stil** gestaltet verschiebbare Chat-Schaltflächen, Fenster und Abschnitte um. Dafür brauchst du kein CSS.

1. Öffne **Einstellungen → Erscheinungsbild → App-Stil**.
2. Suche unten in **App-Stil** nach **Chat-Widget-Stil**.
3. Wähle einen Stil.

| Stil | Aussehen |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Standard** | Das ursprüngliche Aussehen. |
| **Dottore** | Eisblaue Instrumentenrahmen, blasse Metallkanten und abgeschrägte Ecken. |
| **Prof. Mari** | Goldverzierte Märchenbuchrahmen, Edelsteinblau und Primogems an Fenstertiteln. Die Schaltflächen verwenden denselben Hintergrund wie die Fenster. |

Wenn die Handy-App Marinara auf dem Handy selbst ausführt, gibt es den Stil **Dottore** nicht.

Jeder Stil hat eine eigene Schrift, funktioniert im hellen und dunklen Modus und gestaltet Schaltflächen, Fenster und aufklappbare Abschnitte gemeinsam. Die Wahl eines Stils setzt **Schrift**, **Form** und alle drei Farben zurück. Deine Fensterpositionen bleiben erhalten.

Diese Einstellungen kannst du einzeln ändern:

- **Schrift** und **Form** folgen dem Stil (**Preset-Schrift**, **Preset-Form**), bis du etwas anderes wählst. Die Liste **Schrift** enthält auch Schriften, die du in Marinara installiert hast.
- **Rahmen- und Schaltflächenfarbe** ändert Umrandungen und Schaltflächensymbole. Symbole verwenden die erste Farbe eines Verlaufs.
- **Hintergrundfarbe** füllt Schaltflächen, Fenster, aufklappbare Abschnitte und bearbeitbare Felder.
- **Textfarbe** ändert den Widget-Text. Verläufe erscheinen auf Überschriften und Beschriftungen; bearbeitbare Felder verwenden die erste Farbe.

Jede Farbe hat eine Farbauswahl für einen einzelnen Farbton und eine Verlaufsoption. **Farbe zurücksetzen** neben einem Bedienelement stellt wieder die hellen oder dunklen Farben des Stils ein. Dekorative Wappen behalten ihre ursprünglichen Farben.

**Schaltflächengröße (px)** ändert die Größe verschiebbarer Chat-Schaltflächen und ihrer Symbole, ohne **Anzeigegröße** zu ändern. Gib 32 bis 96 ein oder lass das Feld für den Standard leer.

Diese Einstellungen werden mit jedem Browser synchronisiert, der denselben Marinara-Server verwendet. Auf dem Handy folgt auch das Menü **Chat-Tools** dem Widget-Stil.

<a id="use-the-widget-style-in-the-chat"></a>
<a id="carry-the-style-into-the-chat"></a>
#### Den Widget-Stil im Chat verwenden

Drei Schalter unter den Farbauswahlen wenden den Stil auf den Chat an. Alle sind anfangs aus und funktionieren unabhängig voneinander. Schaltest du einen aus, bekommt dieser Teil wieder seine übliche Chat-Gestaltung. Die Wahl eines anderen Stils behält deine Schaltereinstellungen bei.

| Schalter | Was er übernimmt |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Widget-Schrift im Chat verwenden** | Die Widget-Schrift für Nachrichten, Eingabefelder und Chat-Bedienelemente. |
| **Widget-Form im Chat verwenden** | Die Rahmenform für Roleplay-Nachrichten (klassisch und Visual novel), das Game-Dialogfeld, Eingabefelder und Bedienelemente. Conversation-Nachrichten behalten ihre eigene Form. |
| **Widget-Farben im Chat verwenden** | Rahmen-, Hintergrund- und Textfarben für diese Bereiche, einschließlich Conversation-Nachrichten. Auch deine eigenen Farben und Verläufe gelten. Wörtliche Rede behält die eigene Dialoghervorhebungsfarbe des jeweiligen Charakters oder der Persona. Eine HTML-Nachricht, etwa eine gestaltete Karte eines Agenten, behält die Textfarben, die sie selbst festlegt. |

Die Verlaufsschaltflächen (**Mehr laden**, **Ältere anzeigen**) folgen den Schaltern wie andere Chat-Bedienelemente. In Game mode erfassen sie außerdem Randbemerkungen, HUD-Widgets, das Kartenpanel, Charakterbögen, Protokolle, das Inventar, Kampfpanels und Dialoge. Professor Mari kann auch für diese Bereiche eigene Themes erstellen.

Ein eigenes Theme kann diese Stile überschreiben. Siehe [Fertige Stile für Chat-Fenster](custom-css-themes.md#ready-made-chat-window-styles).

<a id="display-size-and-chat-font-size"></a>
### Display size und Chat font size

In **Text & scale**:

- **Display size** legt die Basis-Textgröße der gesamten App auf diesem Gerät fest. Die Änderung gilt sofort. Wähle eine dieser Größen:

| Auswahl | Größe |
| --- | --- |
| **Tiny** | 12 px |
| **Small** | 14 px |
| **Medium** | 16 px |
| **Default** | 17 px |
| **Large** | 19 px |
| **Huge** | 22 px |
| **Extra large** | 26 px |
| **Extra extra large** | 30 px |
| **Maximum** | 34 px |

- **Chat font size** (Chat-Schriftgröße) ist ein Schieberegler für den Text der Chat-Nachrichten, von 12 px bis 72 px. Der Standard ist 16 px.
- **Chat picture size** (Bildgröße im Chat) legt fest, wie groß Bilder in Nachrichten der Modi Conversation und Roleplay erscheinen: **Small**, **Medium**, **Large** (Standard) oder **Full**, das die Nachrichtenbreite ohne Höhengrenze ausfüllt. Ein Chat oder ein Bild, dessen Größe du einzeln einstellst, behält diese Größe. Siehe [Bildgröße in einem Chat ändern](#change-the-size-of-pictures-in-one-chat). Nur Bilder im Nachrichtentext füllen bei **Full** die Breite, angehängte Bilder werden nicht vergrößert.
- **Dialog in Anführungszeichen fett** (standardmäßig an) zeigt wörtliche Rede in Chat-Nachrichten fett, etwa die Wörter innerhalb der Anführungszeichen in `"I missed you," she said.` Die Dialoghervorhebungsfarben gelten weiterhin. Schalte die Option aus, um die Dialogfarbe ohne Fettdruck zu behalten.
- **Anführungszeichen-Stil** legt fest, wie gerade und geschwungene Anführungszeichen im Nachrichtenfeld und in KI-Antworten vereinheitlicht werden. **Straight** (Standard) behält einfache Zeichen. **Typographic** wandelt sie in geschwungene Anführungszeichen und Apostrophe um. Anders als die beiden Anzeigeschalter ändert diese Einstellung den Text, den du eingibst und speicherst.
- **LaTeX-Symbole konvertieren** (standardmäßig an) zeigt von Modellen geschriebene LaTeX-Befehle als normale Symbole: `\rightarrow`, `\neq`, `\times` und `\alpha` erscheinen als `→`, `≠`, `×` und `α`. Code bleibt unverändert, und gespeicherte Nachrichten behalten ihren ursprünglichen Text.
- **Volltonfarben für Namen im Text verwenden** verwendet die hellste Farbe jedes Namensverlaufs. Dafür müssen die Namensfarben im Text unter **Chat-Einstellungen → Karten-Theming** eingeschaltet sein.

Im selben Abschnitt sitzt das Dropdown-Menü **Font** (Schriftart). Siehe [Eigene Schriftarten und Google Fonts](fonts.md).

<a id="change-the-size-of-pictures-in-one-chat"></a>

#### Bildgröße in einem Chat ändern

1. Klicke mit der rechten Maustaste auf ein Bild in einer Nachricht. Auf dem Smartphone oder Tablet hältst du das Bild gedrückt.
2. Wenn du nur dieses Bild anpassen willst, wähle **Only this picture** (nur dieses Bild). Entferne das Häkchen später, damit das Bild wieder die Größe des Chats bekommt.
3. Ziehe den Schieberegler **Picture size** (Bildgröße). Am Ende des Reglers ist die Größe **Full width** (volle Breite).

Dasselbe Menü öffnet sich über die Schaltfläche **Picture options** (Bildoptionen). Zeige auf ein Bild, um sie zu sehen, oder tippe auf dem Smartphone die Nachricht an. Über das Menü kannst du das Bild auch öffnen und herunterladen. Auf dem Smartphone oder Tablet kannst du es teilen, wenn der Browser das unterstützt. Am Computer kannst du es außerdem kopieren, wenn du Marinara Engine auf demselben Computer oder über HTTPS öffnest.

Um ein angehängtes Bild aus der Nachricht zu nehmen, wähle im Menü **Remove from message** (aus der Nachricht entfernen). Marinara Engine fragt vorher nach. Ein Bild, das Marinara Engine erzeugt hat, bleibt in der Galerie. Ein Bild, das du selbst angehängt hast, ist nur in der Nachricht gespeichert und lässt sich danach nicht wiederherstellen.

Ein Bild, das eine Karte selbst gestaltet, behält die Größe der Karte. Wenn du das Bildmenü des Browsers zurückhaben willst, schalte **Chat messages & avatars** unter **Settings → General → Input & editing → Right-click context menus** aus. Am Computer kannst du beim Rechtsklick auch `Shift` gedrückt halten.

### Textfarben und Kontur im Chat

Ebenfalls in **Text & scale**:

- **Chat text color** (Chat-Textfarbe) ist die Hauptfarbe des Nachrichtentexts. Der Standard ist `#d4d4d4` in Dark und `#1a1025` in Light.
- **Standard-Dialogfarbe** färbt wörtliche Rede, wenn ein Charakter oder eine Persona keine eigene Dialogue highlight color hat. Die Farbe des Charakters oder der Persona hat Vorrang. Solange **Widget-Farben im Chat verwenden** an ist, nutzt wörtliche Rede die Textfarbe des Chat-Stils.
- **Chat interface text color** legt den Text der Bedienelemente rund um den Chat fest: Tracker-Widgets, Ordnerbeschriftungen und Beschreibungen in den Einstellungen. Es gelten dieselben Standardwerte wie bei **Chat text color**.
- **Text outline / stroke** legt eine Kontur um den Text, damit er vor unruhigen Hintergründen lesbar bleibt. Stell die Farbe und eine **Width** (Breite) von 0 bis 5 px ein. Der Standard ist 0,5 px, und 0 schaltet die Kontur aus.

Leerst du ein Farbfeld, springt es auf den Standard des Farbschemas zurück.

### Atmosphere

**Weather effects** (Wettereffekte) ist standardmäßig an. Die Option zeigt Wetterpartikel passend zu Wetter und Tageszeit der Geschichte. Ist der Agent **World State** für den Chat aktiviert, liest er das Wetter aus der Geschichte, und der Effekt ändert sich von selbst. Siehe [Agenten: KI-Helfer für deine Chats](../agents/agents-overview.md). In Roleplay kannst du den Effekt unter **Weather effect** (Wettereffekt) in **Chat settings → Background** (Chat-Einstellungen → Hintergrund) auch selbst wählen. Ändert sich das Wetter der Geschichte, ersetzt der Agent World State deine Wahl.

### Backgrounds

Unter **Hintergründe** wählst du ein Bild und stellst die **Hintergrundunschärfe** ein. **Hintergründe der Chatliste** zeigt das Bild jedes Chats als gedämpftes Banner hinter seiner Zeile. Wähle **Active & hovered**, **Every row** oder **Off**. Siehe [Chat-Hintergründe](chat-backgrounds.md).

## Darstellung von Conversation

- **Chat layout** (in **Conversation presentation**) ändert mit einer Live-Vorschau, wie Conversation-Nachrichten aussehen. **Linear** (der Standard) zeigt Zeilen im Chat-Stil. **Bubbles** zeigt Sprechblasen wie im Messenger.
- **Custom bubble width** (Eigene Sprechblasenbreite, standardmäßig aus) legt fest, wie breit Sprechblasen im Layout **Bubbles** auf breiten Bildschirmen werden können. Ist die Option aus, bleiben Sprechblasen bei einer Lesebreite von ungefähr 65 bis 75 Zeichen pro Zeile. Schalte sie ein, um **Bubble width** (Sprechblasenbreite) von 40 % bis 100 % des Chatbereichs einzustellen. Der Regler beginnt bei 75 %. Bei 100 % füllen die Sprechblasen die Zeile neben dem Avatar aus. Das gilt für deine Blasen, für die der Charaktere und für Antworten, in denen mehrere Charaktere sprechen. Zeilen unter **Linear** nutzen bereits die volle Breite.
- **Custom message box width** (Eigene Breite für das Nachrichtenfeld, standardmäßig aus) macht das Nachrichtenfeld unten im Chat schmaler und zentriert es. Schalte die Option ein, um **Message box width** (Breite des Nachrichtenfelds) von 40 % bis 100 % des Chatbereichs einzustellen. Der Regler beginnt bei 75 %.
- Telefone und Fenster unter 768 Pixeln behalten für beide Optionen die Standardbreite.
- **Avatar shape** (Avatar-Form) ist **Circular** oder **Square**. Die Größe der Avatare bleibt gleich.
- **Always show swipe controls** (Swipe-Steuerung immer anzeigen) zeigt die Pfeile für Swipes (alternative Antworten) und den Zähler schon ab der ersten Antwort. Schalte die Option aus, damit sie erst nach einer Neugenerierung erscheinen.
- **Conversation-Farbverlauf** legt für alle Conversation-Chats einen zweifarbigen Hintergrund fest, mit getrennten Farben für **Dunkel** und **Hell**. **Deckkraft des Hintergrundbilds in Conversation** bestimmt, wie stark das Bild durch diese Tönung scheint.

## Darstellung von Roleplay

**Tracker panel** gestaltet das seitliche Tracker-Panel im Roleplay. Siehe [Roleplay-HUD und Tracker](../roleplay/hud-and-trackers.md).

**World State in the top bar** (World State in der oberen Leiste, standardmäßig aus, auf der Karte **Tracker panel**) verschiebt die Schaltfläche **World State** am Telefon oder in einem schmalen Fenster (unter 768 Pixeln) in die obere Leiste, mittig, wo Platz ist. Sie schwebt dann nicht mehr über dem Chat. Tippe darauf, um World State zu öffnen, und erneut, um es zu schließen. In breiteren Fenstern ändert sich nichts.

**Roleplay presentation** gestaltet die Roleplay-Nachrichten.

| Einstellung | Was sie tut | Standard |
| --- | --- | --- |
| **Chat-Position** | Wo Nachrichten und Eingabefeld auf breiten Bildschirmen stehen: **Links**, **Mitte** oder **Rechts**. Eine offene Seitenleiste oder ein Tracker panel auf derselben Seite schiebt sie zur Seite (siehe **Position der Seitenleiste**). Smartphones nutzen weiterhin die volle Breite. | **Mitte** |
| **Visual novel display** | Zeigt jeweils einen fertigen Absatz mit Dialogporträt und deinen Sprites. Die Einstellung ändert den aktuellen Roleplay-Chat und den Standard für Chats ohne gespeicherten Stil. | Aus |
| **Roleplay messages background opacity** | Ein Schieberegler von 0 % bis 100 %. Senke den Wert, damit der Hintergrund durch die Sprechblasen scheint. | 90 % |
| **Roleplay avatars** | Der Avatar-Stil neben jeder Nachricht: **None**, **Small circles**, **Small rectangles** oder **Glued side panel**. Nur auf diesem Gerät gespeichert. | **Small circles** |
| **Keep avatars in view** | Hält die Avatare sichtbar, während du durch eine lange Nachricht scrollst. | Aus |
| **Message avatar scale** | Ein Schieberegler von 75 % bis 250 %. Nur auf diesem Gerät gespeichert. | 100 % |
| **Standard-Sprite-Skalierung** | Ein Schieberegler von 50 % bis 175 %. Eine eigene Sprite-Größe des Chats hat weiterhin Vorrang. | 100 % |

Dieser Abschnitt enthält außerdem **Custom chat width**, **Always show swipe controls**, **Simplify Roleplay effects** (entfernt Transparenz und Schatten, die die Darstellung verlangsamen, damit die Navigation flüssig bleibt), **Denkprozess in Nachrichten anzeigen**, **Denkprozess ausgeklappt lassen**, **Avatare des Erzählers durchwechseln** und **Avatar-Rahmen des Erzählers einfärben** (verwendet die Namensfarbe jedes Charakters oder die erste Farbe eines Verlaufs). **Absätze automatisch abspielen** mit einer **Absatzverzögerung**, **Skalierung des Dialogporträts** und **Skalierung der Ganzkörper-Sprites** wirken nur, wenn **Visual novel display** an ist.

## Darstellung von Game mode

In **Game presentation** hat **Portraits and sprites** zwei Schieberegler: **Dialogue portrait scale** (75 % bis 175 %, Standard 100 %) und **Full-body sprite scale** (75 % bis 275 %, Standard 135 %).

**Dialoganzeige** bestimmt, wie sich das Dialogfeld verhält.

- **Classic dialogue box** (der Standard) zeigt ein einziges aktives Segment. Ältere Zeilen findest du über die Schaltfläche **Logs** (Protokolle).
- **History above dialogue box** zeigt frühere Segmente oberhalb des Felds, und die ganze Sitzung bleibt dort scrollbar.

**Game text effects** (standardmäßig an) animiert dramatische Wörter, Betonungen in GROSSBUCHSTABEN, Einschübe in Klammern und Texteffekt-Tags. Schalte die Option aus, wenn du schlichten Text willst.

## Einstellungen, die nur auf diesem Gerät gelten

Die meisten Appearance-Einstellungen werden mit deinen anderen Geräten synchronisiert. **Display size**, **Chat font size**, **Roleplay avatars**, **Message avatar scale**, **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color**, **Marinara mouse pointer** und **Simplify Roleplay effects** nicht. Sie werden im Browser gespeichert, den du gerade nutzt. Was synchronisiert wird, steht unter [Überblick über die Einstellungen](../settings/settings-overview.md).

## Verwandte Anleitungen

- [Eigene Schriftarten und Google Fonts](fonts.md)
- [Chat-Hintergründe](chat-backgrounds.md)
- [Eigene CSS-Themes (Theme library)](custom-css-themes.md)
- [Anleitung zum Card-CSS-Theming](card-css-theming.md)
- [Überblick über die Einstellungen](../settings/settings-overview.md)
