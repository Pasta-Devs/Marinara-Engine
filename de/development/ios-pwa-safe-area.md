# Untere Safe Area bei iOS-PWAs (für Entwickler)

In dieser Anleitung geht es um einen farbigen Streifen, der am unteren Bildschirmrand auftauchen kann. Er zeigt sich, wenn Marinara Engine als iPhone-App vom Home-Bildschirm läuft. Beschrieben werden der Fix, den Marinara mitliefert, der Kompromiss, den dieser Fix erzwingt, und die Diagnose des Streifens, falls eine spätere Änderung ihn zurückbringt.

Eine PWA (Progressive Web App) ist eine Website, die man auf dem Home-Bildschirm installiert und wie eine native App öffnet. Dieser Text richtet sich auf Code-Ebene an Mitwirkende, nicht an Endnutzende.

## Das Problem

Auf iPhones mit Home-Indikator (Face-ID-Modelle) ist der untere Bildschirmrand eine reservierte Safe Area für die Home-Geste. iOS behandelt diese Zone als rund 34 px hoch. Das entspricht dem Wert der CSS-Variablen `env(safe-area-inset-bottom)`.

Steht der Statusleisten-Stil der PWA auf `black-translucent`, lässt iOS kein `position: fixed`-Element mehr in diese Zone zeichnen. Jeder CSS-Workaround scheitert. WebKit begrenzt negative `bottom`-Offsets, `calc(100dvh + env(safe-area-inset-bottom))` und negative Höhenüberschreibungen.

Übrig bleibt ein sichtbarer Streifen unterhalb des Chat-Eingabefelds. Dieser Streifen – oft „Chin“ genannt – hat eine andere Farbe als der Rest der Oberfläche.

## Der ausgelieferte Fix

Marinara setzt den Statusleisten-Stil auf `black` statt auf `black-translucent`. Der Meta-Tag steht in `packages/client/index.html`.

```html
<meta name="apple-mobile-web-app-status-bar-style" content="black" />
```

Der Viewport-Tag behält `viewport-fit=cover`. Das `interactive-widget=resizes-content` darin ist für Android-Browser: Die Seite wird kleiner, wenn sich die Tastatur öffnet, und das Nachrichtenfeld bleibt darüber.

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content" />
```

Im Modus `black` sperrt iOS die untere Zone nicht. Die App-Shell nutzt `fixed inset-0` und zeichnet deshalb bis ganz nach unten in die Safe Area hinein. Auf iPhone und iPad gibt `globals.css` ihr die Höhe des sichtbaren Bildschirms, die `AppShell.tsx` misst (`--mari-visual-viewport-height`), sodass sie über einer geöffneten Tastatur endet. Der className der Shell in `packages/client/src/components/layout/AppShell.tsx` lautet:

```
mari-app mari-app-background-paint fixed inset-0 flex overflow-hidden
```

## Der Kompromiss

Eine gläserne Statusleiste und ein gefüllter unterer Rand sind nicht gleichzeitig zu haben. Im Modus `black` ist die Statusleiste ein durchgehend dunkler Balken. `black-translucent` sieht oben mit seiner Transparenz hübscher aus, macht den unteren Streifen aber unentfernbar. Das ist eine harte Beschränkung von iOS.

<a id="landscape-the-cameras-side-insets"></a>

## Querformat: seitliche Abstände für die Kamera

Wird ein iPhone quer gehalten, sitzt seine Kamera (Notch oder Dynamic Island) am linken oder rechten Rand. Mit `viewport-fit=cover` reicht die Seite darunter, und iOS meldet den Platz als `env(safe-area-inset-left)` und `env(safe-area-inset-right)`. Bei Dynamic-Island-Modellen sind das auf beiden Seiten ungefähr 59 px, unabhängig von der Drehrichtung. Die Android-App, die Marinara in Termux öffnet (`android/`, Ziel-SDK 34, nicht Edge-to-Edge), liegt außerhalb des Kameraausschnitts, deshalb sind dort beide Abstände 0. Die Android-App in `mobile/` zeichnet Edge-to-Edge und meldet die tatsächlichen Abstände, wie es auch andere Android-Browser im Vollbild oder bei Edge-to-Edge können; dieselben Variablen decken auch das ab.

Marinara hält die App aus diesem Bereich heraus, ähnlich wie beim Statusleisten-Streifen im Hochformat:

- `packages/client/src/styles/globals.css` liest die beiden Abstände einmal in `--mari-safe-area-inset-left` und `--mari-safe-area-inset-right` auf `:root` ein. Alles andere liest diese Variablen, nie direkt `env()`. `scripts/regressions/ui/mobile-safe-area-inset.regression.ts` setzt das durch. Dialoge, Omnibar, Vollbild-Editoren und TopBar-Bedienelemente behalten diesen Schutz vor Kamera und abgerundeten Ecken.
- Auf dem iPhone erkennt `AppShell.tsx` die Kameraseite über `window.orientation` (oder `screen.orientation.angle`, wenn es nicht verfügbar ist). Bei 90° liegt die Kamera links, bei −90°/270° rechts. Ein Attribut `data-mari-camera-side` auf `<html>` erlaubt CSS, nur den gegenüberliegenden **Shell**-Abstand auf 0 zu setzen: `--mari-shell-inset-left` oder `--mari-shell-inset-right`. Bei unbekannten Drehwinkeln sowie auf iPad und Android bleiben die Systemabstände erhalten.
- In der Handy-Shell bezieht `.mari-app` seine Werte für `left` und `right` aus den Shell-Variablen. Der Seitenhintergrund des Bodys füllt den Kamerabereich in derselben Farbe wie der Statusleisten-Streifen im Hochformat, ohne gespiegelten Rand auf der anderen Seite.
- Fixierte Elemente innerhalb der Shell richten sich am Bildschirm aus, nicht an der Shell, deshalb muss jedes selbst den Kamerabereich freihalten. Die Handy-Panels und ihre Backdrops in `AppShell.tsx` nutzen `MOBILE_SHELL_PANEL_X_CLASS` mit den Shell-Variablen. Dekorationen wie die Sterne der Shell sind `absolute` und bleiben so innerhalb der Shell.

Zum Prüfen ohne Handy öffnest du einen Touch-Viewport mit 874×402 und setzt beide Variablen in einer `:root`-Stylesheet-Regel auf `59px` (Inline-Styles überstimmen den Kameraseiten-Selektor). In Chromium kannst du die echten Abstände stattdessen mit dem DevTools-Protocol-Befehl `Emulation.setSafeAreaInsetsOverride` emulieren. `e2e/phone-camera-side.e2e.ts` prüft beide Drehrichtungen, die ältere und neuere Orientierungs-API, unbekannte Drehwinkel und andere Geräte. Der E2E-Test "a phone turned sideways keeps the app out from under its camera" prüft den Fallback, der beide Abstände erhält.

## So wurde der Fehler gefunden

Der Streifen ließ sich einkreisen, indem jede Ebene eingefärbt und die App neu geöffnet wurde. Füge die Diagnose-Styles in `packages/client/dist/index.html` ein, und zwar in den dortigen Inline-Block `<style>`. Nach dieser Datei fragt der Browser den Server jedes Mal. Änderungen sind beim nächsten Öffnen sichtbar, ganz ohne Cache-Leerung.

```
html, body { background-color: #ff0000 !important; }
.mari-chat-input-box { background-color: #00ff00 !important; }
.mari-app { background: #0000ff !important; }
```

Das Ergebnis liest sich so:

- Chin rot heißt: Dort zeichnet die HTML-Fläche. Im Modus `black-translucent` kann kein fixiertes Element sie überdecken.
- Chin blau heißt: Die Box der App-Shell reicht bis nach unten. Das ist der gewünschte Zustand.
- Chin grün heißt: Das Eingabefeld selbst füllt die Fläche bis zur Kante.

## Wenn ein Update den Fix zerlegt

### Symptom: Der Chin-Streifen unter dem Eingabefeld ist zurück

Prüfung 1. Vergewissere dich, dass `apple-mobile-web-app-status-bar-style` in `packages/client/index.html` weiterhin auf `black` steht. Wurde der Wert zurück auf `black-translucent` gesetzt, stell ihn wieder auf `black`.

Prüfung 2. Vergewissere dich, dass der AppShell-className in `packages/client/src/components/layout/AppShell.tsx` weiterhin `mari-app mari-app-background-paint fixed inset-0 flex overflow-hidden` lautet. Kombiniere `inset-0` niemals mit `h-screen`, `h-dvh` oder `max-h-screen`. Das schnürt die fixierte Shell zu stark ein, und die Tastatur auf dem Handy schiebt die Oberfläche hin und her.

Prüfung 3. Führe die Farbdiagnose von oben aus, um zu sehen, welche Ebene den Chin zeichnet. Beende die App hart und öffne sie neu. Eine Cache-Leerung ist nicht nötig, denn nach `dist/index.html` fragt der Browser jedes Mal.

- Chin rot, Shell sonst blau: Die Box der Shell reicht nicht bis nach unten. Prüfe, ob der Statusleisten-Stil `black` ist.
- Chin weiterhin rot bei blauer Shell: Die Shell deckt nicht ab. Prüfe, ob `fixed inset-0` unversehrt ist und `--mari-visual-viewport-height` auf `<html>` der vollen Bildschirmhöhe entspricht.
- Chin blau: Die Shell deckt ab, aber das Eingabefeld füllt nicht bis nach unten. Prüfe den Innenabstand des Eingabe-Wrappers weiter unten.

### Symptom: Das Eingabefeld klebt an der Bildschirmkante

Die Chat-Eingaben brauchen unten Innenabstand an ihrem äußeren Wrapper, damit der Abstand natürlich wirkt – nicht `pb-0`. Auf Smartphones ersetzt die Regel `.chat-input-container` in `globals.css` die ersten beiden Werte durch `max(0.5em, var(--mari-bottom-clearance))`.

- `packages/client/src/components/chat/ChatInput.tsx`: Der Wrapper lautet `mari-chat-input chat-input-container px-3 pb-3`.
- `packages/client/src/components/chat/ConversationInput.tsx`: Der Wrapper lautet `mari-chat-input chat-input-container relative px-2 sm:px-3 pb-3`.
- `packages/client/src/components/game/GameNarration.tsx` mit der Eingabe von Game Mode: Der Wrapper lautet `pb-[max(0.75rem,var(--mari-bottom-clearance))]`.

## Neu bauen

Der Server liefert den gebauten Client aus `packages/client/dist` aus. Jede Quelltextänderung braucht deshalb einen neuen Build.

```
pnpm build:client
```

Beende danach die PWA hart und öffne sie neu. Die neue `index.html` nennt die neuen JS- und CSS-Dateien, du musst also keine Website-Daten löschen.

Nach `dist/index.html` fragt der Browser jedes Mal. Nutze die Datei für schnelle Diagnose-Styles, ohne komplett neu zu bauen.

## Die wichtigsten Fakten

- `black-translucent` liefert eine transparente Statusleiste, sperrt aber die untere Safe Area. Einen CSS-Workaround gibt es nicht.
- `black` oder `default` liefert eine deckende Statusleiste und lässt fixierte Elemente bis in die untere Safe Area reichen.
- `env(safe-area-inset-bottom)` beträgt auf Face-ID-iPhones etwa 34 px. Damit lässt sich bedienbarer Inhalt bei Bedarf über den Home-Indikator anheben.
- Im Modus `black-translucent` entsprechen die Viewport-Einheiten `dvh` und `lvh` der sicheren Inhaltshöhe, nicht der physischen Bildschirmhöhe. Zieh die Shell damit nicht über diese Grenze hinaus.
- `interactive-widget=resizes-content` hält das Nachrichtenfeld in Android-Browsern über der Tastatur. Lass es im Viewport-Tag; `e2e/core-flows.e2e.ts` prüft, dass es dort steht.

## Verwandte Anleitungen

- [Frontend-Architektur (für Entwickler)](frontend.md)
- [Anleitung für iOS-/iPadOS-PWAs](../installation/ios-pwa.md)
