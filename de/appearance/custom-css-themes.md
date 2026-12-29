# Eigene CSS-Themes (Theme Library)

Ein eigenes CSS-Theme verändert das Aussehen der gesamten Marinara-App. In der **Design-Bibliothek** legst du Themes an, importierst und exportierst sie und wechselst zwischen ihnen. Diese Anleitung listet außerdem die CSS-Variablen und Klassen auf, die ein Theme nutzen kann, und erklärt, wie Themes mit Card CSS zusammenspielen. Für eine schnelle Änderung ohne CSS siehe [Chat-Widget-Stil](appearance-settings.md#chat-widget-style).

Bevor du anfängst: Öffnest du Marinara von einem anderen Gerät aus, etwa vom Handy, braucht der Server ein Admin-Secret, bevor du Themes anlegen, bearbeiten, importieren oder entfernen kannst. Zum Wechseln auf ein bereits installiertes Theme brauchst du kein Secret. Auf dem Rechner, auf dem der Server läuft, ist kein Secret nötig.

1. Setze auf dem Server `ADMIN_SECRET` in der Datei `.env`.
2. Öffne in der App **Settings → Advanced → Server & Updates → Admin Access** (Einstellungen → Erweitert → Server und Updates → Admin-Zugriff) und trag denselben Wert ein.

Siehe die [Referenz zur Server-Konfiguration](../CONFIGURATION.md) und die [Anleitung zum Fernzugriff](../REMOTE_ACCESS.md). Willst du zu einem Theme wechseln, das dir jemand gegeben hat, geh zu [Ein Theme aktivieren](#activating-a-theme).

## Was ein eigenes Theme ist

CSS steht für Cascading Style Sheets und ist der Code, der Farben, Rahmen und Abstände festlegt. Ein Theme ist ein Block CSS, der den Seitenhintergrund, die Akzentfarbe, Karten, Rahmen, Text und mehr ändern kann.

Themes liegen in der **Theme Library** auf deinem Marinara-Server und erscheinen deshalb auf jedem Gerät, das sich mit demselben Server verbindet. Aktiv sein kann immer nur ein Theme, behalten kannst du so viele, wie du willst.

## Wo die Theme Library steckt

1. Öffne **Settings**.
2. Öffne den Tab **Appearance**.
3. Such den Bereich **Theme Library**.

## Ein Theme anlegen

1. Klick im Bereich **Theme Library** auf **Create Theme** (Theme anlegen).
2. Gib im Namensfeld einen Namen ein (dort steht „Theme name...“).
3. Schreib dein CSS in das große Textfeld oder füg es dort ein.
4. Lass **Preview** (Vorschau) an, um deine Änderungen beim Tippen live zu sehen. Schalte sie aus, um die Live-Vorschau zu beenden.
5. Klick auf **Save** (Speichern).

Ein neues Theme startet mit einer Vorlage, die gängige Variablen als auskommentierte Beispiele auflistet. Entferne die Kommentarzeichen und trag eigene Werte ein. Ein brandneues Theme wird beim Speichern aktiviert, und du siehst: Theme "My Theme" saved and activated.

Um ein Theme später zu ändern, such es unter **Installed Themes** (installierte Themes), klick auf das Code-Symbol (Tooltip **Edit theme CSS**), bearbeite es und klick auf **Save**. Das Bearbeiten ändert nicht, welches Theme aktiv ist.

## Themes importieren und exportieren

So importierst du ein Theme:

1. Klick im Bereich **Theme Library** auf **Import File** (Datei importieren).
2. Wähle eine `.css`- oder `.json`-Datei.
3. Lies die Meldung. Sie nennt, wie viele Themes importiert, übersprungen oder nicht übernommen wurden.

Aus einer `.css`-Datei wird ein Theme, benannt nach der Datei. Eine `.json`-Datei kann ein oder mehrere Themes enthalten. Importiere eine aus Marinara exportierte Datei unverändert, oder schreib selbst eine kleine:

```json
{ "name": "My Theme", "css": "..." }
```

Importierte Themes aktivieren sich nicht von selbst. Ein Theme mit demselben Namen und demselben CSS wie eines, das schon auf dem Server liegt, wird übersprungen.

Zum Exportieren klickst du in der Zeile des Themes unter **Installed Themes** auf das Upload-Symbol (Tooltip **Export theme**). Marinara lädt eine `.json`-Datei herunter, die du anderswo importieren kannst.

<a id="activating-a-theme"></a>

## Ein Theme aktivieren

**Installed Themes** listet alle Themes auf, ganz oben mit dem Eintrag **Default Theme** (Standard-Theme).

1. Klick auf den Namen eines Themes, um es zu aktivieren. Ein Häkchen zeigt das aktive Theme.
2. Klick auf **Default Theme**, um eigene Themes abzuschalten und zum eingebauten Aussehen zurückzukehren.

**Reset Appearance** (Darstellung zurücksetzen) oben in **App Style** (App-Stil) unter **Settings → Appearance** (Einstellungen → Darstellung) schaltet ebenfalls das aktive Theme ab.

Um ein Theme zu löschen, klick auf das Papierkorb-Symbol (Tooltip **Remove theme**) und bestätige im Dialogfenster **Delete Theme**. Damit wird sein CSS dauerhaft vom Server gelöscht.

Wenn es nicht funktioniert hat: Sieht die App falsch aus, prüf sowohl das aktive Theme als auch etwaiges Card CSS im Chat. Siehe [Themes und Card CSS](#themes-and-card-css).

<a id="ready-made-chat-window-styles"></a>

## Fertige Stile für Chat-Fenster

<a id="carry-the-style-into-the-chat"></a>

**Chat-Widget-Stil** gestaltet Chat-Schaltflächen, Fenster und Abschnitte ohne CSS neu. Siehe [Chat-Widget-Stil](appearance-settings.md#chat-widget-style) und [Den Widget-Stil im Chat nutzen](appearance-settings.md#use-the-widget-style-in-the-chat).

Ein eigenes Theme kann die Stile weiterhin überschreiben. Die Variablen für Fenster und Abschnitte unter [Chat-Fenster und Abschnitte gestalten](#styling-chat-windows-and-drawers) haben Vorrang vor den Farben des Stils. Nutze `--mari-window-font-family` für die Fensterschrift, `--mari-drawer-radius` für die Ecken der Abschnitte und `--mari-window-ornament: none`, um die Verzierung am Titel auszublenden. Um alle Verzierungen des Stils zu entfernen, wähle zuerst **Default**.

<a id="themes-and-card-css"></a>

## Themes und Card CSS

Marinara kennt zwei Wege, eigenes CSS einzubringen, und beide können gleichzeitig aktiv sein.

- Ein eigenes Theme verändert das Aussehen der ganzen App. Es darf Marinaras Kernvariablen überschreiben, `!important` verwenden und `position: fixed` nutzen.
- Card CSS ist in eine Charakterkarte oder Persona-Karte eingebettet und wird pro Chat eingeschaltet. Es wird strenger bereinigt: Es kann keine Kernvariablen überschreiben, `!important` wird entfernt, und aus `position: fixed` wird `position: absolute`. Es gestaltet Chatnachrichten, nicht die ganze App. Siehe die [Anleitung zum Card-CSS-Theming](card-css-theming.md).

## Grenzen für Größe und Name

Ein Theme-Name darf bis zu 200 Zeichen lang sein. Das CSS darf bis zu 256 KiB umfassen, gemessen in UTF-8-Bytes. Ein größeres Theme wird beim Speichern oder Importieren abgelehnt. Das CSS eigener Themes wird außerdem bereinigt, bevor es wirkt: Stile, die eine Datei von einer anderen Website laden, funktionieren nicht. Bette ein Bild oder eine Schrift stattdessen als `data:`-URI ein.

## Die CSS-Variablen-Referenz

Dieser Abschnitt und die folgenden dienen als Referenz für Theme-Autoren.

Im Theme-Editor gibt es eine ausklappbare **CSS Variable Reference** (CSS-Variablen-Referenz). Ein Klick darauf zeigt die nützlichsten Variablen, die sich überschreiben lassen. Ein Theme verändert die App, indem es diese Variablen in einem `:root`-Block setzt. Die Referenz listet folgende Variablen:

| Variable | Wirkung |
| --- | --- |
| `--background` | Seitenhintergrund |
| `--foreground` | Haupttext |
| `--primary` | Akzent und Schaltflächen |
| `--primary-foreground` | Text auf Primärfarbe |
| `--secondary` | Karten und Eingabefelder |
| `--card` | Kartenhintergrund |
| `--border` | Rahmen |
| `--muted-foreground` | Gedimmter Text |
| `--sidebar` | Hintergrund der Seitenleiste |
| `--sidebar-border` | Rahmen der Seitenleiste |
| `--marinara-shell-edge-border` | Linker und rechter Rand der Hülle |
| `--destructive` | Fehler und Löschen |
| `--popover` | Einige kleine Schaltflächen |
| `--accent` | Hervorhebung beim Draufzeigen |

Ein Theme kann jede CSS-Variable setzen, die Marinara verwendet, nicht nur diese. Manche Effekte haben eigene Variablen. Zum Beispiel fordert `--marinara-theme-accent-pulse: enabled` die pulsierende Akzent-Animation an.

## Welche Variable welchen Teil der App färbt

Manche Variablen färben mehr, als ihr Name in der Tabelle vermuten lässt, und in den Einstellungen übernehmen zwei davon den Wert einer dritten. Wenn eine Änderung scheinbar nichts bewirkt, schlag den betreffenden Teil der App hier nach.

| Teil der App | Gefärbt von |
| --- | --- |
| Die Seitenleiste und ein Panel, das neben ihr geöffnet ist oder in einem eigenen Fenster schwebt (Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections, Agents) | `--sidebar` |
| Editor-Seiten (Editoren für Charaktere, Personas, Presets, Lorebooks, Verbindungen und Agenten) | `--sidebar` in Dark mit dem visuellen Stil **Default (Marinara)**, sonst `--background` |
| Karten, die Kästen in Editoren sowie die Panels und Schaltflächen der Chat-Bedienelemente | `--card` |
| Menüs: Kontextmenüs, Listen und Auswahlen, die Menüs im Eingabefeld des Chats und bei Professor Mari, Pop-ups, Hinweise und Hilfeblasen | `--mari-menu-bg`. Ohne Wert greift es auf `--mari-window-bg` zurück, dann auf `--card` (siehe [Menüs gestalten](#styling-menus)) |
| Die Schaltflächen zum Annehmen und Ablehnen eines eingehenden Anrufs und einige weitere kleine Schaltflächen, die über etwas anderem liegen | `--popover` |
| Chat Settings und die übrigen Chat-Fenster | `--mari-window-bg`. Ohne Wert greift es auf die eigene Farbe des Chat-Widget-Stils zurück (die Stile **Prof. Mari** und **Dottore** setzen eine), dann auf `--card`. Mit diesen Stilen färbt `--card` allein die Fenster nicht um; setze `--mari-window-bg` (siehe [Chat-Fenster und aufklappbare Abschnitte gestalten](#styling-chat-windows-and-drawers)) |
| Die Seite hinter allem | `--background` |

**In den Einstellungen** sind `--background` und `--secondary` beide auf `--sidebar` gesetzt, deshalb bewirkt eine Änderung von `--background` dort nichts. Die Abschnittskarten der Einstellungen werden mit 55 % der Deckkraft dieser Farbe gezeichnet. Ein durchscheinendes `--sidebar` macht die Karten also noch durchscheinender: Bei einer Deckkraft von 0,65 haben die Karten am Ende etwa 0,36.

**Für ein durchscheinendes Theme (Glas-Look)** lass `--background` deckend und mach die Flächen darüber durchscheinend. Ein Panel, das über anderen Inhalten schwebt, braucht mehr Deckkraft, um lesbar zu bleiben, als eines, das daneben sitzt. Sind Panels schwer lesbar, erhöhe zuerst die Deckkraft von `--sidebar`, dann von `--card`, dann die der `--mari-window-*`-Farben:

```css
:root {
  --background: #0b1220;
  --sidebar: rgb(16 28 46 / 0.88);
  --card: rgb(24 40 64 / 0.8);
}
```

<a id="styling-chat-windows-and-drawers"></a>

## Chat-Fenster und aufklappbare Abschnitte gestalten

Am Computer öffnet sich **Chat Settings** als verschiebbares Fenster. Seine aufklappbaren Abschnitte heißen **drawers**. Ein Abschnitt lässt sich in ein eigenes Fenster herauslösen und anschließend zu einer kleinen verschiebbaren Schaltfläche minimieren, einer **bubble**.

Auch andere Chat-Tools nutzen diese Fenster und Schaltflächen: Game controls, Session, Volume, Game Assets, verknüpfte Chats und Paket-Bedienelemente. Am Telefon öffnen sich die meisten Fenster als Panels über die ganze Breite; Echo Chamber bleibt ein kompaktes Fenster, das du verschieben und dessen Größe du ändern kannst. Aus Chat Settings herausgelöste Tools erscheinen im verschiebbaren Drei-Punkte-Menü **Chat tools** (Chat-Tools); Tracker-Schaltflächen bleiben separat.

Mit den folgenden Klassen, Datenattributen und Variablen gestaltet ein Theme diese Teile gemeinsam. Deine Theme-Regeln überschreiben die Standardwerte ohne `!important`.

### Klassen

| Teil | Klasse |
| --- | --- |
| Fenster | `.mari-window` |
| Titelleiste | `.mari-window__header` |
| Titel und sein Symbol | `.mari-window__title-row` |
| Titel | `.mari-window__title` |
| Schaltflächen der Titelleiste (Reset View, Favoritenstern, Tracker Panel, Anheften, Sperren, Schließen, Put back) | `.mari-window__controls` (jede Schaltfläche hat `.mari-window__control`) |
| Fensterinhalt | `.mari-window__body` |
| Kanten und Ecken zur Größenänderung | `.mari-window__resize-handle` |
| Eckmarkierung, wenn Mauszeiger oder Tastaturfokus im Fenster liegen | `.mari-window__resize-grip` |
| Aufklappbarer Abschnitt | `.mari-drawer` |
| Kopfzeile und Titel des Abschnitts | `.mari-drawer__header`, `.mari-drawer__title` |
| Symbol, Anzahl und **?** des Abschnitts | `.mari-drawer__icon`, `.mari-drawer__count`, `.mari-drawer__help` |
| Vorschau eines zugeklappten Abschnitts (das kleine Tracker-Widget) | `.mari-drawer__summary` |
| Schaltflächen neben dem Pfeil und zum Herauslösen | `.mari-drawer__actions`, `.mari-drawer__popout` |
| Pfeil und Inhalt des Abschnitts | `.mari-drawer__arrow`, `.mari-drawer__body` |
| Vorschau, die beim Herausziehen eines Abschnitts dem Mauszeiger folgt | `.mari-drawer-ghost` |
| Schaltfläche eines minimierten Fensters (bubble) | `.mari-window-bubble` |
| Aktuelle Übersicht, die eine Fensterschaltfläche statt ihres Symbols zeigt (das Banner von World State) | `.mari-window-bubble__banner` |
| Hilfslinie beim Ausrichten einer gezogenen Schaltfläche an einer anderen | `.mari-window-snap-guide` |
| Punkt während der Arbeit von Agenten (Chat-Settings-Schaltfläche, Trackers-Fenster) | `.mari-agents-running-dot` |

### Datenattribute

- `data-window` benennt ein Fenster und seine Schaltfläche: `chat-settings`, `trackers`, die Steuerungsfenster `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>` und `control:beholder:<package>` sowie `drawer:<window>:<drawer>` für einen herausgelösten Abschnitt, etwa `drawer:chat-settings:chat-name`.
- `data-drawer` benennt einen Abschnitt, etwa `chat-name`. Einige Namen beginnen mit dem Chat-Modus, zum Beispiel `roleplay-agents` oder `conversation-agents`. Tracker nutzen `tracker-world`, `tracker-persona`, `tracker-characters`, `tracker-quests`, `tracker-inventory`, `tracker-custom` und `agent-activity`.
- `data-presentation` ist bei einem Computerfenster `"window"` und bei einem Telefon-Panel `"sheet"`.
- `data-pinned` und `data-locked` sind `"true"`, solange das Fenster angeheftet oder gesperrt ist.
- `data-window-control` benennt jede Schaltfläche der Titelleiste: `"pop-out"`, `"pin"`, `"lock"`, `"close"` oder `"put-back"`. Eine aktivierte Anheft- oder Sperrschaltfläche hat außerdem `aria-pressed="true"`.
- `data-chat-settings-control` kennzeichnet die zusätzlichen Schaltflächen in der Titelleiste von Chat Settings: `"reset-view"`, `"favorite-layout"` und `"tracker-panel"`. Der Favoritenstern hat `aria-pressed="true"` und ein ausgefülltes Symbol, wenn die aktuelle Anordnung zum gespeicherten Favoriten passt.
- `data-edge` ist an den jeweiligen Größenänderungsgriffen `"n"`, `"s"`, `"e"`, `"w"`, `"ne"`, `"nw"`, `"se"` oder `"sw"`.
- Die Schaltfläche eines offenen Abschnitts innerhalb von `.mari-drawer__header` hat `aria-expanded="true"`.
- `data-drawer-control="pop-out"` kennzeichnet die Schaltfläche zum Herauslösen eines Abschnitts.
- `data-outside="true"` kennzeichnet eine Ziehvorschau, die weit genug außerhalb ihres Fensters liegt, um beim Loslassen herausgelöst zu werden.
- `data-axis` ist `"x"` bei einer senkrechten Ausrichtungslinie und `"y"` bei einer waagerechten.
- `data-detached` ist `"true"`, wenn ein Abschnitt in einem eigenen Fenster erscheint, sowohl am Fenster als auch am Abschnitt darin. Das Fenster eines herausgelösten Abschnitts heißt `data-window="drawer:<window>:<drawer>"`, etwa `data-window="drawer:chat-settings:chat-name"`; `data-drawer-host` benennt sein Ursprungsfenster.
- `data-dragging` ist am Abschnitt `"true"`, während du seinen Titel ziehst. `data-drop-target` ist an einem Fenster `"true"`, während du einen herausgelösten Abschnitt darüber hältst, um ihn zurückzulegen.
- Eine Fensterschaltfläche trägt das `data-window` ihres Fensters und `data-minimized="true"`, etwa `.mari-window-bubble[data-window="control:volume"]`. Steuerungsfenster heißen `control:game`, `control:session`, `control:volume`, `control:assets`, `control:connected-chat`, `control:package:<package>` und `control:beholder:<package>`. Während du die Schaltfläche ziehst, ist ihr `data-dragging` gleich `"true"`. Eine Fensterschaltfläche, die statt ihres Symbols eine aktuelle Übersicht zeigt, etwa ein minimierter World-State-Tracker, hat `data-banner="true"` und wird so breit wie die Übersicht.
- Eine gesperrte Fensterschaltfläche hat `data-locked="true"`, auch die Chat-Settings-Schaltfläche. Sie öffnet weiterhin das Fenster, lässt sich aber erst nach dem Entsperren bewegen. Mit `.mari-window-bubble[data-locked="true"]` kannst du diese Schaltflächen anders gestalten.
- Am Telefon haben Fenster und ihre etwas größeren Schaltflächen `data-presentation="sheet"`. Die Schaltfläche des Tracker Panel ist `.mari-window-bubble[data-tracker-panel-toggle="bubble"]`.
- Auch die Chat-Settings-Schaltfläche ist eine bubble: `.mari-window-bubble[data-chat-settings-button]`. Solange Chat Settings offen ist, hat sie `data-open="true"`. Ist **Chat Settings in the top bar** (Chat-Einstellungen in der oberen Leiste) an, steht sie auf dem Handy stattdessen als Schaltfläche in der oberen Leiste. Dort hat sie dieselben zwei Attribute, aber nicht die Klasse.
- Ein herausgelöster Abschnitt verkleinert sich zu einer Schaltfläche mit `data-drawer-host` (dem Ursprungsfenster). Die **Put back**-Schaltfläche seines Fensters ist `[data-window-control="put-back"]`.

### Variablen

Jede Variable fällt auf die gemeinsamen Farben der Chat-Bedienelemente zurück. Ein Theme muss deshalb nur die Werte festlegen, die es ändern soll.

| Variable | Was sie steuert |
| --- | --- |
| `--mari-window-bg` | Fensterhintergrund |
| `--mari-window-text` | Fenstertext |
| `--mari-window-border`, `--mari-window-border-width` | Fensterrahmen |
| `--mari-window-radius` | Rundung der Fensterecken |
| `--mari-window-shadow` | Fensterschatten |
| `--mari-window-backdrop-filter` | Unschärfe hinter dem Fenster |
| `--mari-window-header-bg`, `--mari-window-header-text`, `--mari-window-header-border` | Farben der Titelleiste |
| `--mari-window-header-padding` | Innenabstände der Titelleiste |
| `--mari-window-control-color`, `--mari-window-control-color-hover`, `--mari-window-control-bg-hover` | Schaltflächen der Titelleiste, einschließlich Favoritenstern |
| `--mari-window-control-color-active`, `--mari-window-control-bg-active` | Aktivierte Titelleisten-Schaltflächen, einschließlich Anheften, Sperren und ausgefülltem Favoritenstern |
| `--mari-window-control-radius`, `--mari-window-control-gap` | Rundung und Abstand der Schaltflächen |
| `--mari-window-focus-ring` | Umriss für den Tastaturfokus und für das Fenster, in das ein Abschnitt zurückgelegt wird |
| `--mari-window-resize-handle-size` | Breite der Kanten zur Größenänderung |
| `--mari-window-bubble-size`, `--mari-window-bubble-radius`, `--mari-window-bubble-shadow` | Größe, Rundung und Schatten der Fensterschaltfläche |
| `--mari-window-bubble-bg`, `--mari-window-bubble-bg-hover`, `--mari-window-bubble-border` | Hintergrund und Rahmen der Fensterschaltfläche |
| `--mari-window-bubble-text`, `--mari-window-bubble-text-hover` | Symbolfarbe der Fensterschaltfläche |
| `--mari-window-snap-guide` | Farbe der Ausrichtungslinie |
| `--mari-drawer-bg`, `--mari-drawer-border` | Hintergrund und Trennlinie des Abschnitts |
| `--mari-drawer-header-bg`, `--mari-drawer-header-bg-hover` | Farben der Abschnittskopfzeile |
| `--mari-drawer-header-padding`, `--mari-drawer-body-padding-inline`, `--mari-drawer-body-padding-bottom` | Abstände im Abschnitt |
| `--mari-drawer-title-color`, `--mari-drawer-icon-color`, `--mari-drawer-arrow-color` | Text und Symbole der Abschnittskopfzeile |
| `--mari-drawer-count-bg`, `--mari-drawer-count-text` | Anzahl-Markierung am Abschnitt |

Setze eine Variable in `:root`, um alle Fenster zu ändern, oder an einem Selektor für ein einzelnes Fenster:

```css
:root {
  --mari-window-radius: 0.5rem;
  --mari-window-bubble-bg: #3b0764;
}

[data-window="chat-settings"] .mari-drawer[data-drawer="chat-name"] {
  --mari-drawer-border: transparent;
}
```

<a id="styling-menus"></a>

## Menüs gestalten

Kontextmenüs, die Listen und Auswahlen, die sich aus einem Feld öffnen, die Menüs im Eingabefeld des Chats und bei Professor Mari, Emoji- und andere Pop-ups sowie die Hilfeblasen haben alle die Klasse `.mari-menu`. Sie sehen aus wie die Chat-Fenster, ein Theme, das die `--mari-window-*`-Variablen setzt, bekommt also passende Menüs. Damit Menüs einen eigenen Look bekommen, setze diese Variablen:

| Variable | Was sie steuert | Ohne Wert gilt |
| --- | --- | --- |
| `--mari-menu-bg` | Menühintergrund | `--mari-window-bg`, dann `--card` |
| `--mari-menu-text` | Menütext; der graue Text wird daraus gemischt | `--mari-window-text`, dann `--foreground` |
| `--mari-menu-border` | Farbe des Menürahmens | `--mari-window-border` |
| `--mari-menu-radius` | Rundung der Menüecken | `--mari-window-radius` |
| `--mari-menu-shadow` | Menüschatten | `--mari-window-shadow` |
| `--mari-menu-backdrop-filter` | Unschärfe hinter dem Menü | `--mari-window-backdrop-filter`, dann 12 px Unschärfe |

Dieses Beispiel macht jedes Menü durchsichtiger als die Fenster, mit stärkerer Unschärfe:

```css
:root {
  --mari-menu-bg: rgb(24 40 64 / 0.55);
  --mari-menu-backdrop-filter: blur(20px);
}
```

Ist **Tint menus with the accent color** (Menüs mit der Akzentfarbe tönen) unter **Einstellungen → Erscheinungsbild** an, liegt eine durchscheinende Schicht der Akzentfarbe über deinem Menühintergrund. Willst du dafür eine andere Farbe, setze `--mari-menu-tint` in `:root`, zum Beispiel `--mari-menu-tint: #7cc8ff;`. Die Variable nimmt eine einzelne Farbe, keinen Verlauf, und bewirkt nichts, solange der Schalter aus ist. Deine Farbe wird so verwendet, wie du sie schreibst; prüfe also, ob der graue Text darauf noch lesbar ist.

- **Model for this chat** (Modell für diesen Chat) bleibt deckend, damit ein unruhiger Chat-Hintergrund nie durch die Modellnamen scheint. Ist **Use widget colors in chat** an, folgt es wie die anderen Menüs `--mari-menu-bg` und `--mari-window-bg`.
- Ist **Use widget colors in chat** an, übernehmen die Menüs des Chats die Farben des Chat-Widget-Stils, wenn das Theme keine der beiden Variablen setzt. Die `--mari-chat-*`-Variablen färben Nachrichten und Eingabefelder, nicht Menüs.
- Wo Effekte reduziert sind, gibt es keine Unschärfe, ein durchscheinender Menühintergrund liegt dann auf der deckenden Seitenfarbe.
- Die Zeile unter dem Mauszeiger bekommt einen schwachen Hauch der Textfarbe des Menüs und passt so zu jedem Menühintergrund. `--accent` ändert sie nicht.
- Ein Hintergrund, den du im **UI Editor** (Oberflächen-Editor) für **Menus and pop-ups** (Menüs und Pop-ups) setzt, ersetzt den ganzen Menühintergrund samt Akzenttönung, auch bei den oben genannten deckenden Menüs. Eine durchscheinende Farbe dort macht auch **Model for this chat** durchscheinend.
- Am Telefon öffnen sich viele Menüs als Panel vom unteren Bildschirmrand. Sie nutzen dieselben Variablen, nur dass ein solches Panel oben eine eigene Rundung hat. Auf iPhone und iPad haben die meisten dieser Panels keine Unschärfe, ein durchscheinender Menühintergrund liegt dort also ebenfalls auf der deckenden Seitenfarbe.

## Schwebende Panels gestalten

Am Computer können Settings, Chats, Characters, Personas, Lorebooks, Presets, Connections und Agents in einem eigenen Fenster schweben (siehe [Ein Panel neben deiner Arbeit schweben lassen (Computer)](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)). Diese Fenster sind keine Chat-Fenster, deshalb erreichen die Klassen oben sie nicht. Ein Theme kann diese nutzen:

| Teil | Klasse oder Attribut |
| --- | --- |
| Die Ebene, die ein schwebendes Panel trägt | `.mari-snap-float` |
| Das Fenster des Panels | `.mari-snap-float__panel` |
| Seine Titelleiste | `.mari-snap-float__header` |
| Wo das Fenster sitzt | `data-snap-float` an `.mari-snap-float`: `"free"`, wenn es frei platziert ist, `"left"` oder `"right"`, wenn es an einem Bildschirmrand angedockt ist, `"max"`, wenn es den Bildschirm füllt |

Der Hintergrund des Fensters ist `--sidebar`, ein Theme, das `--sidebar` setzt, ändert also bereits seinen Hintergrund. Nutze die Klassen für Rahmen, Rundungen, Schatten oder eine Unschärfe hinter dem Fenster. Die Regeln deines Themes überschreiben die Standardwerte ohne `!important`:

```css
.mari-snap-float__panel {
  backdrop-filter: blur(14px);
}

.mari-snap-float[data-snap-float="free"] > .mari-snap-float__panel {
  box-shadow:
    0 0 0 1px rgb(120 170 255 / 0.3),
    0 24px 48px -12px rgb(0 0 0 / 0.5);
}
```

Gestalte nur diese Fenster. Verwende sie nie dazu, ein Bedienelement auszublenden, zu verdecken oder zu verschieben.

<a id="styling-messages-input-boxes-and-chat-controls"></a>

## Nachrichten, Eingabefelder und Chat-Bedienelemente gestalten

Mit den drei **Use widget … in chat**-Schaltern kann auch ein eigenes Theme das Widget-Design im restlichen Chat nutzen. Ein Theme kann jeden Teil mit den folgenden Variablen überschreiben. Bitte Professor Mari um ein passendes Chat-Theme, wenn du das CSS nicht selbst schreiben möchtest.

| Teil | Klasse |
| --- | --- |
| Nachrichtenfelder in Roleplay und Game, Randbemerkungen, HUD-Widgets, Kartenpanel und Charakterbögen in Game sowie Chat-Eingabefelder | `.mari-chat-style-surface` |
| Protokolle, Inventar, Kampfpanels, Entscheidungen und Dialogfenster in Game; die Panels tragen zusätzlich `data-game-section` mit ihrem Namen, etwa `logs`, `inventory` oder `combat-actions` | `.mari-game-section.mari-chat-style-surface` |
| Game-Inhalte in einem Fenster wie dem Journal, die sich nach den Farben des Fensters richten | `.mari-game-section` |
| Conversation-Nachrichten (nur Schrift und Farben) | `.mari-chat-style-conversation` |
| Conversation-Nachrichtentext ohne Rahmen | `.mari-chat-style-text` |
| Chat-Bedienelemente, einschließlich Calls und Conversation-Gruppensteuerung | `.mari-chat-style-control` |
| Verlaufsschaltflächen: **Load More**, **Show older**, **Show newer**, **Latest** sowie **Older**, **All** und **Show more older logs** in den Game-Protokollen. Sie haben zusätzlich `.mari-chat-style-control` | `.mari-chat-history-pager` |
| Eine Nachricht aus HTML, etwa die gestaltete Karte eines Agenten. Darin gesetzte Textfarben bleiben erhalten, wenn **Use widget colors in chat** an ist | `.mari-html-content` |

| Variable | Wirkung |
| --- | --- |
| `--mari-chat-font-family` | Schrift für die zugehörigen Chatbereiche |
| `--mari-chat-bg` | Hintergrund der Felder; nimmt eine Farbe oder einen Farbverlauf an |
| `--mari-chat-text` | Lesbare einheitliche Textfarbe |
| `--mari-chat-border` | Umriss der Felder; nimmt eine Farbe oder einen Farbverlauf an |
| `--mari-chat-border-color` | Einheitliche Ersatzfarbe für den Rahmen |
| `--mari-chat-radius` | Eckenrundung, außer bei Conversation-Nachrichten |
| `--mari-chat-control-bg`, `--mari-chat-control-bg-hover` | Hintergründe der Chat-Schaltflächen |
| `--mari-chat-control-color`, `--mari-chat-control-radius` | Symbolfarbe und Rundung der Chat-Schaltflächen |
| `--mari-chat-input-bg` | Hintergrund in Eingabefeldern |

Ein Beispiel mit eingeschaltetem **Use widget font in chat** und **Use widget colors in chat**:

```css
:root {
  --mari-chat-font-family: Georgia, serif;
  --mari-chat-bg: #251e29;
  --mari-chat-text: #f4e8dc;
  --mari-chat-border: linear-gradient(100deg, #d6aa66, #dda0b2);
}
```

Nicht gesetzte Variablen folgen den Widget-Einstellungen und dem Preset. Damit diese Variablen über die eingebaute Gestaltung wirken, muss der zugehörige Schalter an sein. Conversation-Nachrichten behalten ihre eigene Form, auch wenn **Use widget shape in chat** an ist. Eigene Themes können die Klassen auch direkt ansprechen; Fokusumrisse, Menüs und Nachrichteninhalte dürfen dabei nicht von dekorativen Formen abgeschnitten werden.

Sprechblasen in Conversation sind standardmäßig höchstens `32rem` breit. Setz `--mari-conversation-bubble-max-width`, um das mit oder ohne die Schalter **Use widget … in chat** zu ändern, etwa `:root { --mari-conversation-bubble-max-width: 100%; }`. Am Computer hat **Custom bubble width** (Eigene Sprechblasenbreite) unter **Settings → Appearance → Conversation Presentation** Vorrang, solange die Einstellung eingeschaltet ist.

Am Telefon klappt das Drei-Punkte-Menü zu runden Schaltflächen auf. Sein Auslöser ist `[data-chat-tools-menu-button]`, die geöffnete Spalte ist `[data-chat-tools-menu]`, und bei jedem Listeneintrag enthält `data-chat-tools-menu-item` die Fenster-ID. Tool-Schaltflächen nutzen `.mari-window-bubble.mari-chat-tools-button` und `data-chat-tools-menu-tool` mit derselben ID. Die Spalte hat keinen Fensterrahmen. Ihre Schaltflächen folgen den Widget-Farben und der Schaltflächengröße unabhängig von den drei Schaltern für den restlichen Chat und behalten dabei ihre runde Form.

<a id="styling-character-sheets"></a>

## Charakterbögen gestalten

Der Charakterbogen eines Regelsatzes sieht in Roleplay und in Game Mode gleich aus. Mit diesen Klassen und Datenattributen kann ein Theme ihn gestalten.

| Teil | Klasse | Datenattribute |
| --- | --- | --- |
| Der ganze Bogen | `.mari-ruleset-sheet` | `data-ruleset` (die ID des Regelsatzes, etwa `local/my-rules`), `data-rank-display` (`value`, `label`, `dots`, `roman` oder `number`), `data-editing="true"`, solange er bearbeitet wird |
| Der Titel und die Schaltfläche **Edit ruleset sheet** (Regelsatzbogen bearbeiten) | `.mari-ruleset-sheet__header` | |
| Die Tabs | `.mari-ruleset-sheet__tabs` | jeder Tab hat `data-tab-id` und `aria-selected` |
| Die Überschrift einer Gruppe | `.mari-ruleset-sheet__heading` | |
| Ein Feld oben auf dem Bogen | `.mari-ruleset-sheet__field` (in `.mari-ruleset-sheet__fields`) | `data-field`, oder `data-derived` für einen berechneten Wert |
| Ein Attribut | `.mari-ruleset-sheet__ability` (in `.mari-ruleset-sheet__abilities`); sein Attributswert und sein Probenwert sind `__ability-score` und `__ability-value` | `data-ability`; eine Gruppe von Attributen hat `data-section` |
| Eine Ressource, etwa Gesundheit | `.mari-ruleset-sheet__pool` (in `.mari-ruleset-sheet__pools`) | `data-pool`; eine Gruppe von Ressourcen hat `data-pool-group` |
| Eine Leiste | `.mari-ruleset-sheet__track` (in `.mari-ruleset-sheet__tracks`) | `data-track`; eine Wundleiste hat zusätzlich `data-wound="true"` |
| Zustände | `.mari-ruleset-sheet__conditions` | |
| Eine ausgebildete Fertigkeit oder ein Rettungswurf | `.mari-ruleset-sheet__rank` (in `.mari-ruleset-sheet__trained`, nach Gruppe in `.mari-ruleset-sheet__rank-group`); ihr Rang – oder ihr Probenwert, wo der Regelsatz Ränge als Probenwerte zeigt (`data-rank-display="value"`) – ist `__rank-value`, der Probenwert, der am Handy daneben steht, `__rank-check`, ihre Übung `__practice` | `data-skill` oder `data-save`, `data-tier` (die ID der Stufe), `data-rank` (`0` ohne Ausbildung, `1` die nächste Stufe und so weiter) |
| Eine Fertigkeit oder ein Rettungswurf, während der Bogen bearbeitet wird | `.mari-ruleset-sheet-editor__rank` | `data-skill` oder `data-save`, `data-tier`, `data-rank` |
| Eine Liste, etwa Ausrüstung | `.mari-ruleset-sheet__list`; jede Zeile ist `.mari-ruleset-sheet__list-row` | `data-list`; eine angehakte Zeile hat `data-marked="true"` |

Dieses Beispiel zeigt Rang 2 eines Regelsatzes als zwei Sterne. Füg für jeden Rang, den du ändern willst, ein solches Regelpaar hinzu. Nutze es nur bei einem Regelsatz, der Ränge als Punkte, Namen, römische Zahlen oder Zahlen zeigt: Wo er Probenwerte zeigt, enthält `__rank-value` den Probenwert, und das Beispiel würde ihn ausblenden.

```css
.mari-ruleset-sheet[data-ruleset="local/my-rules"]
  .mari-ruleset-sheet__rank[data-rank="2"]
  .mari-ruleset-sheet__rank-value {
  font-size: 0;
}
.mari-ruleset-sheet[data-ruleset="local/my-rules"]
  .mari-ruleset-sheet__rank[data-rank="2"]
  .mari-ruleset-sheet__rank-value::after {
  content: "★★";
  font-size: 0.6875rem;
}
```

## Verwandte Anleitungen

- [Anleitung zum Card-CSS-Theming](card-css-theming.md)
- [Darstellungseinstellungen](appearance-settings.md)
- [Referenz zur Server-Konfiguration](../CONFIGURATION.md)
- [Fernzugriff: Anmeldung und IP-Allowlist](../REMOTE_ACCESS.md)
