# Optionale Agent- und Capability-Pakete

Status: umgesetzt im Entwicklungszyklus für v2.3.0, Issue #3612. Die aktuelle Capability API steht in der Konstante `supportedCapabilityApi` in `packages/shared/src/schemas/capability-package.schema.ts` (1.885, als diese Zeile geprüft wurde). Die Versionsabschnitte unten sind nicht numerisch sortiert.

## Ziel

Die Basis-Auslieferung von Marinara Engine darf optionale Agent- und Capability-Implementierungen weder kompilieren noch mitliefern. Eine frische Installation startet ganz ohne optionale Pakete. Bei einem Update bleiben alle Fähigkeiten erhalten, die es schon vor diesem Paketsystem gab.

Der offizielle Katalog, die Paketquellen, reproduzierbare Artefakte, Prüfskripte und der Beitragsprozess liegen in [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Installierte Artefakte landen unterhalb des konfigurierten Marinara-Datenordners, damit ein Update der Anwendung sie nicht überschreiben kann.

## Paketmodell

Ein Agent-Paket kann einen oder mehrere deklarative Agenten beisteuern, dazu optional vertrauenswürdigen, ausführbaren Capability-Code:

- Server-Einstiegspunkte für Routen, Lifecycle-Hooks, Prompt-Provider, Result-Handler und Storage-Migrationen;
- Client-Einstiegspunkte für Panels, Chat-Oberflächen, Einstellungsbereiche, Auswahlpunkte in der Einrichtung, Laufzeitanzeigen und vollständige Game-Mode-Oberflächen;
- gemeinsam genutzte JSON-Schemas und stabile Wire-Contracts;
- paketeigene Assets, Dokumentation und Wissensfragmente für Professor Mari.

Pakete richten sich nach einer versionierten Marinara-Capability-API. Private Quellpfade der Engine dürfen sie nicht importieren.

Client-Einstiegspunkte laufen unter der Content Security Policy der Engine-Webseite. Sie erlaubt ihnen, WebAssembly zu kompilieren und auszuführen, lehnt aber `eval()` und `new Function()` ab. Ein Paket, das WebAssembly nutzt, deklariert Capability API 1.861, weil ältere Engines WebAssembly ablehnen.

Client-seitige Capability-Elemente erhalten die in der Engine gewählte UI-Sprache über ihre Attribute `lang` und `dir` sowie über
das Objekt `capabilityProps.localization`. Paketeigene Oberflächen bringen eigene Sprachdateien mit und fallen sonst auf das
Englisch des Pakets zurück; die Engine übersetzt weder Paket-Prompts noch maschinenlesbare Werte aus dem Paket. Ein Sprachwechsel
nutzt weiterhin das bestehende Event `marinara-capability-props` – eine installierte Oberfläche rendert also ohne Neustart der Engine neu.

### Gemeinsame Verbindungsauswahl

Client-seitige Capability-Elemente erhalten außerdem `capabilityProps.ui.pickConnection(options)`. Die Methode öffnet die
durchsuchbare Auswahl gespeicherter Modelle der Engine, gefiltert nach `chat`, `image`, `video`, `audio`, `decision` oder
`all`. Die Modelle bleiben nach ihrem Konto gruppiert, und nicht verfügbare Einträge erklären ihren Zustand.

Das Ergebnis unterscheidet eine ausdrückliche Auswahl (`{ status: "selected", value }`, wobei `null` die geerbte bzw.
Standardauswahl des Aufrufers bedeutet) vom Abbruch (`{ status: "cancelled" }`). Öffnen oder Verwenden der Auswahl speichert
weder Paketeinstellungen noch ändert es einen Chat oder globale Standardwerte. Diese Aktionen übernimmt das Paket nach der
Auswahl selbst. Älteren Engines kann diese optionale UI-Methode fehlen: Prüfe, ob sie vorhanden ist.

Die öffentlichen TypeScript-Typen, die Bedeutung der Filter, den Lebenszyklus und die Verwendung der Engine-Komponente
beschreibt die [API der gemeinsamen Auswahl samt Paketbeispiel](../../packages/shared/CONNECTION_PICKER.md). Pakete dürfen
keine privaten React-Komponenten der Engine importieren und keine eigene Auswahl bauen, nur um Verbindungen aufzulisten.

### Bereitstellung und Caching

Installierte Paketdateien werden mit starken Validatoren ausgeliefert, die aus den SHA-256-Hashes pro Datei im Manifest abgeleitet sind – denselben Werten, mit denen die Engine die Bytes bei jedem Lesen erneut prüft. Das Client-Bundle (`/api/capability-packages/<id>/client`) und jedes Paket-Asset werden immer revalidiert (`no-cache` zusammen mit einem `ETag`). Eine unveränderte Datei antwortet deshalb mit `304 Not Modified`, statt erneut heruntergeladen zu werden, während eine neu veröffentlichte Datei sofort übernommen wird. Nichts wird als `immutable` ausgeliefert: Die Installationsrichtlinie erlaubt, dieselbe Version mit anderen Bytes erneut zu veröffentlichen, daher ist keine Paket-URL inhaltsadressiert.

Capability-API 1.1 ergänzt den Server-Aktivierungskontext um eine generische Runtime-Fassade.
Pakete lesen darüber den effektiven Agent-Debug-Status und schreiben über den Pino-Logger
der Engine, inklusive expliziter Debug-Modus-Überschreibungen – ohne den privaten Logger
oder die Module der Laufzeitkonfiguration zu importieren. Die Fassade stellt Operationen
bereit, nicht die dahinterliegenden Engine-Objekte.

Capability-API 1.2 ergänzt transaktionsgebundene Chat- und Nachrichten-Operationen,
eng begrenzte Schreibzugriffe auf Chat-Metadaten, Existenzprüfungen für Lorebook-Einträge
sowie den Kompatibilitätsspeicher für räumliche Snapshots. Pakete prüfen fachliche
Änderungen damit innerhalb einer Engine-Transaktion und schreiben Metadaten atomar
zusammen mit der zugehörigen Nachricht, einem Swipe oder einem räumlichen Snapshot fest –
ganz ohne Datenbank-Handle oder Tabellenobjekt. Rollback und Kompatibilität mit
historischen Speicherständen bleiben Sache der Engine, Validierung und Fachlogik Sache
der Pakete. Dieselbe API liefert außerdem normalisierte Chat- und Charakterdatensätze,
die Auswahl passender Lorebook-Einträge, das Parsen JSON-ähnlicher Antworten und aufgelöste
Sprachmodell-Aufrufe. Zugangsdaten von Verbindungen, Anbieter-Implementierungen,
Datenbank-Handles und Speicherobjekte bleiben der Engine vorbehalten.

### Client-Namensraum des Hosts

Die Engine besitzt ihren Client-Zustand und ihre Bibliotheken, und die Clients von Agent-Paketen nutzen diese, statt Kopien davon mitzubündeln. Eine mitgebündelte Kopie hält einen eigenen, getrennten Zustand: Paket-Clients, die den Store für die UI-Einstellungen mitgebündelt hatten, schrieben bei jedem Laden eine ältere Version davon über die Einstellungen der Engine (Pasta-Devs/Marinara-Agents#1478), und jeder mitgebündelte Chat-Store verwies weiterhin auf den Chat, der beim Laden der Seite offen war.

Bevor die Engine den ersten Paket-Client importiert, definiert sie eine einzige globale Variable:

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

Die Eigenschaft ist weder beschreibbar noch konfigurierbar, und der Namensraum sowie seine Objekte `stores`, `services`, `modules`, `components` und `data` sind eingefroren. Der Paketlader (`useCapabilityClientModules`) lädt `lib/marinara-host.ts` per `import()` und wartet auf `ensureMarinaraHost()`, bevor er einen Paket-Client importiert. Der Namensraum ist also vollständig, wenn ein Paketmodul ausgewertet wird. Eine Engine ohne Paket-Clients lädt ihn nie. Lässt er sich nicht laden (etwa wegen eines veralteten Chunks nach einem Update), zeigt jedes Paket seinen bisherigen Ladefehler, und der Rest der Engine funktioniert weiter. Der TypeScript-Typ ist `MarinaraHostV1` in `packages/client/src/lib/marinara-host-contract.ts`, zusammen mit den Listen auf dieser Seite. Paket-Builds deklarieren passende strukturelle Typen, statt Quellcode der Engine zu importieren.

| Mitglied | Wert |
| --- | --- |
| `version` | `1`. Ändert sich nur bei einer inkompatiblen Änderung am Namensraum. |
| `capabilityApi` | Die `supportedCapabilityApi` der Engine, zum Beispiel `{ major: 1, minor: 341 }`. |
| `stores` | Die laufenden Zustand-Stores `ui`, `chat`, `agent`, `sidecar`, `dialog`, `gallery`, `encounter`, `gameState` und `backfill`. `chat` enthält den Slice für ausstehende räumliche Übergänge. |
| `services.tts` | Das Modul `lib/tts-service.ts` (`ttsService`, `playWhenAvailable`, ...). |
| `services.audio` | Ab Capability API 1.381 das Modul `lib/audio-service.ts`: unabhängige Player für Musik und Soundeffekte, das gemeinsame Asset-Manifest und die Standardmusikauswahl; ab 1.857 registriert es außerdem eine von einem Paket bereitgestellte Musikquelle. Siehe [Audio in Paketen](#package-audio). |
| `services.dialogs` | Das Modul `lib/app-dialogs.ts` (`showAlertDialog`, `showConfirmDialog`, `showPromptDialog`, `showChoiceDialog`). |
| `services.imageDownloads` | Ab Capability API 1.385: die vorhandenen Galerie-Hilfsfunktionen `downloadUrlToDevice`, `shouldUseIosImageShare`, `prepareImageSave` und `savePreparedImageToDevice`. |
| `modules` | Bibliotheksmodule mit dem Bare Specifier als Schlüssel (siehe unten). |
| `queryClient` | Der eine `QueryClient` von React Query, mit dem die Engine rendert. |
| `components.Modal` | Das `Modal` der Engine, mit seiner Overlay-Reihenfolge und seiner Behandlung von Escape und Zurück-Taste. |
| `components.Switch`, `components.Checkbox` | Ab Capability-API 1.830 der gemeinsame Schalter und das Kontrollkästchen der Engine. Damit passt das Paket optisch zur Host-Oberfläche. |
| `components.Spinner` | Ab Capability-API 1.830 der gemeinsame Ladeindikator der Engine. Für Screenreader bleibt er verborgen, bis du ein `label` übergibst. Damit wird er zum Statusbereich. |
| `components.Tabs` | Ab Capability-API 1.832 die gemeinsame Tab-Leiste der Engine. `variant="pill"` ist die segmentierte Leiste zum Wechseln der Ansicht. `variant="underline"` zeigt Text-Tabs für Abschnitte in einem Einschub oder Dialog. Mit den Pfeiltasten sowie Pos1 und Ende wechselst du zwischen den Tabs. |
| `components.SearchInput` | Ab Capability-API 1.832 das Suchfeld der Engine. Übergib `value`, `onChange` und ein `label` für Screenreader. Das Feld hat eine Schaltfläche zum Leeren. Escape leert zuerst den Text. `resultCount` zeigt „4 found“ an, `busy` zeigt einen Ladeindikator, `size="compact"` passt in enge Werkzeugleisten, und `slashShortcut` setzt mit „/“ den Fokus auf das Feld. |
| `components.showConfirmDialog` | Ab Capability-API 1.830 der Bestätigungsdialog der Engine, dieselbe Funktion wie `services.dialogs.showConfirmDialog`. |
| `components.Select` | Ab Capability-API 1.831 das Dropdown der Engine. Übergib `value` (eine Zeichenfolge oder `null`), `options` (`{ value, label, description?, icon?, group?, disabledReason? }`), `onChange(next)` und ein `label`. Optional sind `placeholder`, `disabled`, `id`, `title`, `aria-describedby`, `className`, `searchable` und `buttonRef`. Am Computer öffnet sich ein Popover, am Handy ein Einschub. Ab acht Optionen gibt es eine Suche. Verwende es anstelle eines nativen `<select>`. |
| `components.Popover` | Ab Capability API 1.836: die verankerte Ebene der Engine. Übergib `open`, `onClose`, `anchorRef` und den Inhalt; optional sind `side` (`top` / `bottom`), `align` (`start` / `center` / `end`), `gap`, `matchAnchorWidth`, `role`, `className` und `dismiss` (zum Beispiel `{ outsideClick: false }`). Bei Platzmangel wechselt sie die Seite, bleibt innerhalb des Fensters und schließt sich bei Escape, einem Klick außerhalb oder Zurück. Dabei schließt sich die oberste Ebene zuerst, sodass ein Popover innerhalb eines Dialogs vor dem Dialog geschlossen wird. |
| `components.CharacterSelect` | Ab Capability API 1.848: die gemeinsame Charakter- und Persona-Auswahl der Engine (`kind`: `"character"` oder `"persona"`, `multiple`, `variant`, `value`, `onChange`, `exclude`, `allowNone`; `variant: "controlled"` hat keinen Auslöser und nimmt `open`, `onOpenChange`, `anchorRef`). Öffnet am Computer ein durchsuchbares Popover und am Handy einen Einschub von unten mit Avataren und Chips. |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | Ab Capability API 1.848: die gemeinsamen durchsuchbaren Auswahlen der Engine für einzelne und mehrere Lorebooks (mit Ordner-Aktion `"Add all"` und Unterstützung für gespeicherte Lorebook-Sets). |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow` | Ab Capability API 1.848: die generischen durchsuchbaren Auswahlen unter `LorebookPickerField` / `LorebookListField` für beliebige nach Ordnern gruppierte oder eigene Elementlisten. |
| `components.FloatingWindow` | Ab Capability API 1.848: das gemeinsame schwebende Fenster der Engine (`id`, `title`, `closeLabel`, `getDefaultLayout`, `children`), mit Unterstützung für Verschieben, Größenänderung, Anheften, Sperren, Minimieren als Blase und Herauslösen. |
| `components.HelpTooltip` | Ab Capability API 1.851: das `?`-Hilfesymbol der Engine (`text`, optional `label`, `ariaLabel`, `side`, `wide`, `icon`). Zeigt die Hilfe beim Draufzeigen oder Antippen; es ist immer nur eine offen. |
| `components.ContextMenu` | Ab Capability API 1.859: das gemeinsame Rechtsklick-Menü der Engine (`x`, `y`, `items`, `onClose`, optional `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`, `targetDocument`). Bleibt innerhalb des sichtbaren Bereichs und unterstützt Abschnittstrenner mit `dividerBefore`, Tastaturnavigation und auf Handys ein Panel am unteren Bildschirmrand. |
| `data.emojiCatalog` | Das Modul `lib/emoji-catalog.generated.ts`. |
| `api` | Das Modul `lib/api-client.ts` (`api`, `ApiError`, `getApiErrorMessage`, ...). Sein `api.post` aktualisiert außerdem die Nachrichten eines Chats, nachdem ein Zug oder das Aufgeben in einem Turn-Game ein Ergebnis gespeichert hat. |

Ein Paket liest ein Mitglied erst nach einer Prüfung, zum Beispiel
`const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`.
Verwende für Bilddownloads `shouldUseIosImageShare()`, damit dieselben Plattformregeln wie in der Galerie gelten. Bereite das Bild auf dem iPhone vor der Speichergeste mit `prepareImageSave(url, filename)` vor und rufe `savePreparedImageToDevice(prepared)` direkt aus dieser Geste auf. Ein abgebrochener Teilen-Vorgang bleibt ohne Fehlermeldung; ein fehlgeschlagener Vorgang wird nicht durch eine WebKit-Downloadvorschau ersetzt. Andere Plattformen verwenden `downloadUrlToDevice`. Diese Hilfsfunktionen speichern auf dem Gerät des Clients, auch wenn der Engine-Server in Docker läuft.
Dem Namensraum werden ausschließlich Mitglieder hinzugefügt: Ein neues Mitglied kommt mit einer Minor-Version der Capability API, und ein Paket, das es braucht, verlangt diese Minor-Version. Pakete, die für den Namensraum gebaut sind, verlangen die Version der Capability API, die ihn eingeführt hat. Eine ältere Engine installiert sie also nie und behält die Paketversion, die sie bereits hat. Fehlt ein Mitglied trotzdem, greift das Paket nie auf eine mitgebündelte Kopie eines zustandsbehafteten Engine-Dienstes zurück: Die Stores `ui` und `chat` werden zu schreibgeschützten Kopien, die nie schreiben, und jedes andere Mitglied meldet, dass die Funktion eine neuere Version von Marinara Engine braucht.

**Host-Module.** `modules[specifier]` ist ein vollständiger Modulnamensraum, einschließlich `default`, sofern die Bibliothek eines hat. `MARINARA_HOST_MODULE_IMPORTS` im Client-Vertrag ordnet jedem öffentlichen Slot die Abhängigkeit zu, die er importiert. Meist stimmen beide Namen überein. Der stabile Slot `framer-motion` ist `framer-motion-v13` zugeordnet (ein exakter npm-Alias für Motion 13.5.1), während der optionale Slot `motion/react` der primären Abhängigkeit `framer-motion` 14 der Engine zugeordnet ist. Die Paketwerkzeuge verwenden diese Zuordnung sowohl für die Exportliste als auch für die TypeScript-Pfade; öffentliche Slot-Namen müssen keine tatsächlichen Abhängigkeiten sein. Die Specifier sind `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `@tanstack/react-query`, `zustand`, `zustand/middleware`, `sonner`, `zod`, `i18next`, `react-i18next`, `framer-motion`, `motion/react`, `tailwind-merge` und `clsx`. Ein Paket-Build löst diese Specifier zu Shims auf, die den Namensraum lesen. So rendert das Paket mit dem einen React der Engine und teilt deren React-Query-Cache und Toasts.

- Pakete rendern nie einen `<Toaster>` und erzeugen nie einen `QueryClient`. Ein `toast` aus `sonner` erscheint an der Toast-Position, die der Nutzer eingestellt hat. Die Query-Standardwerte der Engine (eine `staleTime` von 30 Sekunden, ein erneuter Versuch, kein erneutes Laden beim Fokussieren des Fensters) gelten, sofern eine Query keine eigenen Optionen setzt, und ein neuer, paketeigener Query-Key beginnt mit der Paket-ID.
- Ein Paket hält eine eigene i18next-Instanz aus `i18next.createInstance()` innerhalb von `<I18nextProvider>`. Es verwendet nie `initReactI18next`, `setI18n` oder `setDefaults`, denn diese würden die Instanz der Engine ersetzen. Host-Komponenten übersetzen ihre eigenen Beschriftungen auch darin mit der Instanz der Engine; was ein Paket ihnen als Kindelemente übergibt, behält die Instanz des Pakets.
- `lucide-react`, `chess.js`, `scheduler` und `@marinara-engine/shared` sind keine Host-Module; Pakete bündeln, was sie davon nutzen.
- Pakete werden gegen diese Major-Versionen gebaut: `react` 19, `react-dom` 19, `@tanstack/react-query` 5, `zustand` 5, `sonner` 2, `zod` 3, `i18next` 26, `react-i18next` 17, `framer-motion` 13, `motion` 14 (der Slot `motion/react`), `tailwind-merge` 3 und `clsx` 2. Die Major-Version hinter einem bestehenden öffentlichen Slot zu ersetzen, verlangt eine **Major-Version** der Capability API. Einen separaten Slot hinzuzufügen, ist eine additive Änderung: Capability API 1.377 fügt `motion/react` hinzu, ohne `framer-motion` zu ändern. `scripts/regressions/marinara-host-namespace.regression.ts` legt die zugeordnete Abhängigkeit und die Major-Version jedes Slots fest.
- Die Engine validiert ihre eigenen Daten mit nativem Zod 4. Bestehende Pakete behalten Zod 3 über die explizite Kompatibilitätsabhängigkeit
  `zod-v3`, sowohl im Client-Slot `zod` als auch bei Importen auf dem Paketserver. So bleiben ihre bisherigen Records,
  Standardwerte und Modulexporte erhalten. Der Alias enthält den geprüften Sicherheits-Backport für Collections mit Größenbegrenzung
  aus `patches/zod@3.25.76.patch`; er ist kein unverändertes Zod 3. Diese älteren Paketvalidatoren behalten das Verhalten von Zod 3
  mit Ausnahme dieser dokumentierten Sicherheitskorrektur. Das Core-Upgrade überträgt die übrigen Validierungsänderungen
  von Zod 4 nicht auf sie.
- Bereits installierte Pakete behalten ihren vollständigen Motion-13-Namensraum und müssen nicht neu gebaut werden. Ein Paket, das Motion 14 wählt, importiert `motion/react` über den Host-Shim und deklariert Capability API 1.377 oder neuer. Ältere Hosts lehnen diese Deklaration ab, statt unbemerkt Motion 13 einzusetzen. Verwende innerhalb eines Animationsbaums nur eine Version: `AnimatePresence`, `MotionConfig`, `LayoutGroup`, Motion-Werte und die Komponenten, die sie verwenden, müssen aus demselben Slot stammen. Die Versionen haben getrennte Kontexte; eine Kontextbrücke wird nicht bereitgestellt. Paketansichten mounten ihre eigenen React-Roots, während das `Modal` des Hosts CSS-Animationen verwendet. Erwarte keine gemeinsamen Layout- oder Presence-Animationen über die Versionsgrenze hinweg.

**Store-Felder, die Pakete lesen.** Veröffentlichte Pakete lesen heute diese Felder. Die Engine behält jedes davon, und eines zu entfernen oder umzubenennen braucht eine Major-Version der Capability API (`MARINARA_HOST_STORE_FIELDS` legt sie mit `Pick<>` fest):

| Store       | Felder                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`        | `achievementsEnabled`, `debugMode`, `includeReasoningInExports`, `enableStreaming`, `userStatus`, `enterToSendConvo`, `conversationCallVoiceVolume`, `conversationCallVoiceMuted`, `setConversationCallVoiceVolume`, `setConversationCallVoiceMuted`, `conversationTimeZone`, `noodleNavigation`, `setNoodleNavigation`, `noodleSelectedPersonaId`, `setNoodleSelectedPersonaId`, `reviewImagePromptsBeforeSend`, `musicPlayerEnabled`, `musicPlayerSource`, `sidebarOpen`, `setSidebarOpen`, `chatBackground`, `setChatBackground`, `characterDetailId`, `lorebookDetailId`, `presetDetailId`, `connectionDetailId`, `agentDetailId`, `toolDetailId`, `personaDetailId`, `regexDetailId`, `characterLibraryOpen`, `botBrowserOpen`, `gameAssetsBrowserOpen`, `modal`, `rightPanelOpen`, `closeModal`, `closeRightPanel`, `closeBotBrowser`, `closeAllDetails` |
| `chat`      | `activeChatId`, `activeChat`, `isStreaming`, `streamingChatId`, `abortControllers`, `reset`, `pendingSpatialTransitions`, `setPendingSpatialTransition`, `clearPendingSpatialTransition`, `setPendingSpatialTransitionStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `agent`     | `setYoutubePlay`, `setPackageActivity`, `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `sidecar`   | `modelDownloaded`, `modelDisplayName`, `fetchStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `dialog`    | `dialog`, `openDialog`, `closeDialog`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `gallery`   | `pinImage`, `pinVideo`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `encounter` | `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `gameState` | `current`, `setGameState`, `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `backfill`  | `resetBackfill`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**Browser-Speicher der Engine.** Pakete dürfen diese Schlüssel lesen, aber nie schreiben oder entfernen: `marinara-engine-ui`, `marinara-engine-ui:host`, `marinara-active-chat-id`, `marinara-input-drafts` (Local Storage und Session Storage), `marinara-pending-spatial-transitions`, `marinara-pinned-gallery-images` und `marinara_sidecar_prompted`. Die IndexedDB-Datenbank `marinara-tts-audio-cache` öffnen sie nie. Um eine Einstellung zu ändern, ruft ein Paket die Aktion des Stores auf, zum Beispiel `host.stores.ui.getState().setConversationCallVoiceMuted(true)`, und die Engine speichert sie.

**App-Dialoge.** Die Engine rendert ihre Dialoge für Hinweis, Bestätigung, Eingabe und Auswahl auf ihrer obersten Ebene, der Ebene der Befehlsleiste. Ein Dialog, den ein Paket öffnet, erscheint also über dem eigenen Overlay des Pakets und erhält den Fokus.

**Paket-Builds aus der Zeit vor dem Namensraum.** Sie bündeln ihre eigene Kopie des UI-Stores in Version 74 und überschreiben `marinara-engine-ui` nur mit den Einstellungen, die diese Kopie kennt. Die Engine speichert außerdem jeden Schreibvorgang in einer reinen Host-Kopie `marinara-engine-ui:host`, und beim Laden ignoriert sie einen gespeicherten Blob, der älter als ihre eigene Version ist, solange diese Kopie auf der aktuellen Version steht. Für installierte Bundles, die die klassische JSX-Runtime verwenden, setzt die Engine weiterhin `globalThis.React` und `globalThis.ReactDOM`.

### Capability API 1.7: Chat-Branches

Capability API 1.7 ergänzt `CapabilityChatRecord` um normalisierte Branch-Metadaten:

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title` ist der getrimmte gespeicherte Branch-Name. Wurzel-Chats geben `null` zurück. Bekannte, von der Engine erstellte Branches nennen den unmittelbaren Eltern-Chat, die Quellnachricht der Abzweigung und die kopierte Kindnachricht. Leere Branches verwenden null-Nachrichtenanker. Alte Branches, fehlerhafte Metadaten und importierte Geschwister aus Gruppen ohne bekannte Beziehung geben null-Abstammungsfelder zurück; die Engine leitet historische Beziehungen nicht nachträglich her. Der generische Export und Import lässt Eltern- und Nachrichten-IDs weg, weil sich IDs zwischen Installationen ändern. Das Löschen des Eltern-Chats lässt die Abstammung des Kindes unverändert.

### Capability API 1.8: Game-Erlebnisse

Capability API 1.8 ergänzt paketbereitgestellte Game-Erlebnisse, Game-Prompt-Kontext pro Runde und Schreibzugriffe auf Ressourcen.

Ein Paket kann einen vollständigen Game mode anstelle einer Erweiterung des eingebauten Modus bereitstellen. Es deklariert den Slot `game-surface` und wird beim Erstellen eines Spiels im Experiences-Bereich des Einrichtungsassistenten ausgewählt. Die Auswahl wird am Spiel gespeichert und bleibt für dessen gesamte Laufzeit fest, daher wird ein Erlebnis nie mitten in einem Durchlauf ein- oder ausgeschaltet. Die Oberfläche zeichnet ihr eigenes HUD, ihre Menüs und ihren Kampf über der gemeinsamen Erzählung und deklariert, welche eingebauten Systeme sie ersetzt. Alles nicht Deklarierte bleibt eingebaut, sodass ein Erlebnis nur das abschaltet, was es tatsächlich selbst umsetzt. Das optionale `contributions.gameSurface.surfaceClass` benennt eine Klasse, die die Engine während der Einbindung der Oberfläche auf den Spielbereich legt. So kann das Stylesheet des Pakets die gemeinsame, außerhalb des eigenen Elements gerenderte Oberfläche umgestalten.

Pakete mit der Berechtigung `prompt-context` tragen Text zum System-Prompt jeder generierten Game-Runde bei. Ein Paket mit eigenem Live-Zustand kann das Modell dadurch mit der Ansicht des Spielers abgleichen. Ein Beitrag kann auch deklarieren, welche eingebauten Spielsysteme er ersetzt; die Engine weist das Modell dann nicht mehr an, diese zu steuern. Beiträge werden pro Runde gesammelt und sind nie erforderlich: Ein leerer Beitrag wird übersprungen. Löst ein Beitrag einen Fehler aus oder wird er nicht innerhalb seiner Frist fertig, wird dies protokolliert und der Beitrag übersprungen, ohne die Generierung zu beeinflussen.

Die Ressourcen-Fassade bietet neben Lesezugriffen auch Schreibzugriffe. Der Einrichtungsablauf eines Pakets kann dadurch die Spieler-Persona und ihr Lorebook finden oder erstellen. Speicherung, Validierung und Identität bleiben bei der Engine; die fachlichen Inhalte bleiben bei den Paketen.

### Capability API 1.10: Paket-Assets

Capability API 1.10 ergänzt die allgemeine Bereitstellung paketeigener statischer Assets. Ein Manifest kann `contributions.assets.paths` deklarieren – eine Zulassungsliste mit bis zu 256 Bilddateien (`png`/`webp`/`gif`/`jpg`/`jpeg`), JSON-Dateien und seit 1.345 auch Audiodateien (`ogg`/`mp3`/`wav`) aus dem Paket. Die Engine liefert sie unter `/api/capability-packages/<id>/assets/<path>` über dieselbe exakte Prüfkette aus, die bereits Symbole von Browser-Tabs verwenden: Pfadbegrenzung, Hash-Mitgliedschaft in `files[]`, eine passive Inhaltstyp-Zulassungsliste und erneute Integritätsprüfung bei jedem Lesen. Aktive Dokumenttypen (SVG, HTML, Skripte) werden vom Schema abgelehnt. Jeder deklarierte Pfad muss per Hash in `files[]` festgeschrieben sein, und die paketinterne `manifest.json` kann selbst bei Deklaration nie ausgeliefert werden. Für `contributions.assets` ist ein Manifest mit `schemaVersion` 2 und `capabilityApi` 1.10 oder neuer erforderlich – ein v1-Manifest kann es überhaupt nicht deklarieren. Assets werden immer revalidiert: Wie das Client-Bundle tragen sie einen starken Manifest-Hash-`ETag` und beantworten eine unveränderte Revalidierung mit `304 Not Modified` ohne Body. Ein mitgeliefertes Tileset wird somit nur erneut geladen, wenn sich seine Bytes tatsächlich ändern. Antworten sind bewusst nie `immutable`, weil die Installationsrichtlinie eine erneute Veröffentlichung derselben Version mit anderen Bytes zulässt und eine URL mit Versionskennung daher nicht inhaltsadressiert ist. So kann ein `game-surface`-Erlebnis echte Grafik mitbringen, statt sie in sein Client-Bundle einzubetten.

Ein Manifest, das diese Regeln verletzt, wird bei der Installation mit einer der folgenden Meldungen abgelehnt: "A declared package asset must be listed in the package file manifest", "contributions.assets requires schemaVersion 2 and capabilityApi 1.10 or newer", dem Schemafehler zur Erweiterung bei einem Pfad mit einem anderen Dateityp oder – bei Archiven mit Dateinamen, die sich nur in der Groß- und Kleinschreibung unterscheiden und auf entsprechenden Dateisystemen in dieselbe Datei fallen würden – "Package contains duplicate file" / "Package manifest declares files that collide on case-insensitive filesystems".

Jedes Capability-Element erhält dafür eine eigene Identität: `capabilityProps.packageId` und `capabilityProps.packageVersion` kommen zusammen mit `localization`. Ein Bundle baut damit seine Asset-URLs als `/api/capability-packages/<packageId>/assets/<path>` auf, optional mit `?v=<packageVersion>`, damit eine neue Version jeden Zwischenspeicher umgeht. Die Liste installierter Pakete muss dafür weder erneut geladen noch die eigene Import-URL untersucht werden.

### Capability API 1.11: Kampfschnittstelle für Erlebnisse

Capability API 1.11 ergänzt die Capability-Props von `game-surface` um eine Kampfschnittstelle. `combatActive` meldet genau den Zeitpunkt, an dem die eingebaute Kampfoberfläche tatsächlich eingebunden wird. Anders als `chatMeta.gameActiveState`, der narrative Szenenzustand des GM, hängt dieser Wert dem Wechsel nicht hinterher und kann nicht "combat" melden, obwohl noch keine Begegnung existiert. `combatStyle` enthält den wirksamen Stil (`classic`, `tactical` oder seit 1.878 `narrated`). Ein `narrated`-Spiel hat keine Kampfoberfläche. `combatActive` bleibt dort deshalb false, und der Szenenzustand des GM sagt, ob ein Kampf läuft; `requestCombat()` startet einen ohne Begegnung. `requestCombat()` bittet die Engine, eine Begegnung mit genau demselben Durchlauf wie die manuelle Schaltfläche Kampf starten zu erzeugen, nur ohne Bestätigungsdialog, da die eigene Oberfläche des Erlebnisses die Absicht bereits ausgedrückt hat. Der Generierungsdurchlauf der Engine entscheidet weiterhin über die Begegnung. Bewusst nicht vorhanden ist eine Möglichkeit für Pakete, Kämpfer oder Kampfzustand direkt vorzugeben – der Kampf bleibt Eigentum der Engine.

`requestCombat()` besitzt eine stabile Identität, bleibt im Paketpfad still und gibt einen Code zurück, aus dem das Erlebnis seine eigene Rückmeldung erzeugt: `"started"` oder eine Ablehnung – `"combat-active"`, `"pending"` (eine Generierung läuft bereits), `"no-turn"` (der GM hat noch keine Runde geschrieben) oder `"unavailable"` (beendete Sitzung oder Wiederholung). `combatPending` und `combatError` spiegeln Fortschritt und Fehler der Generierung, sodass ein Paket nach einer fehlgeschlagenen Generierung nicht endlos auf `combatActive` wartet. Wie die Schnittstellen 1.7 und 1.8, aber anders als `contributions.assets` aus 1.10, die mit älteren Deklarationen nicht nutzbar sind, werden diese Props an jedes `game-surface`-Paket geliefert, unabhängig von seiner deklarierten `capabilityApi`. Die Kennzeichnung 1.11 nennt nur den Zeitpunkt ihrer Einführung; ein Paket, das sie benötigt, deklariert 1.11 und wird von älteren Engines sauber abgelehnt.

### Capability API 1.12: räumliche Events für das besitzende Erlebnis

Capability API 1.12 adressiert räumliche Capability-Events zusätzlich an das Paket des Erlebnisses, dem das Spiel gehört. `spatial_transition_committed`, `spatial_transition_rejected` und der untypisierte Hinweis `spatial_context_refresh`, die zuvor im Fenster-Event `marinara-capability-server-event` nur an `hierarchical-maps` adressiert waren, werden nun auch mit der auf die `gameExperienceId` des Chats gesetzten `packageId` ausgeliefert. Die Payloads unterscheiden sich: Ein bestätigtes Event enthält `{ chatId, commandId, currentLocationId, definitionRevision, travel? }`; ein abgelehntes Event enthält `{ chatId, commandId, code?, message? }` ohne Ortsfelder, da keine Bewegung stattgefunden hat; der Aktualisierungshinweis enthält `data: null`. Ein Erlebnis, das über das Argument `pendingSpatialTransition` von `sendMessage` einen Reisebefehl gesendet hat, kann seine Reise deshalb bestätigen oder löschen, sobald der Host das Ergebnis kennt, statt es aus späteren Zustandsabfragen abzuleiten. 1.12 schließt außerdem eine Lücke, die World Maps selbst betraf: Übergänge, die über einen der beiden stillen HTTP-Pfade abgelehnt wurden – den Commit vor dem Streaming der Besitzerrunde innerhalb einer Generierung oder den eigenständigen REST-Commit –, erzeugten zuvor gar kein Event. Beide erzeugen nun `spatial_transition_rejected`, und zwar nur bei eindeutigen Belegen, also einem `spatial_*`-Fehlercode außer `already_applied`. Bei nicht eindeutigen Fehlern – etwa einem Netzwerkfehler, bei dem ein erfolgreicher Commit verloren gegangen sein könnte – wird stattdessen der untypisierte Hinweis `spatial_context_refresh` gesendet, damit Listener den Serverzustand abgleichen, statt einem erfundenen Ergebnis zu folgen. Ein bestätigtes Event mit `travel.mode` gleich `"step_by_step"` und `complete: false` bedeutet, dass die Reise weitergeht; behalte den ausstehenden Zustand bis zum abschließenden Event. Wie bei 1.11 werden Events unabhängig von der deklarierten `capabilityApi` geliefert. Deklariere 1.12 nur, wenn dein Paket sie benötigt.

### Capability API 1.13: vorübergehendes Einklappen der Erzählung

Capability API 1.13 ergänzt die Chrome-Deklaration, die ein `game-surface`-Paket an `setExperienceChrome` übergibt, um `requestsCollapsedNarration`. Solange das Flag true ist, klappt das Erzählfeld im Game mode auf seinen schmalen Griff zusammen. Ein Erlebnis kann den Bildschirm so für eine Zwischensequenz oder einen Vollbildmoment freigeben.

Es handelt sich um eine ANFRAGE, nicht um eine Einstellung. Die eigene Einklapp-Einstellung des Spielers wird nie geschrieben, und das Flag gilt nur, solange dein Erlebnis die aktive Oberfläche ist. Entferne das Flag oder verliere den Status als aktive Oberfläche, und das Feld kehrt zur Auswahl des Spielers zurück. Das ist die Garantie, dass es sich danach immer wieder öffnet; ein Paket kann das Einklappen bewusst nicht dauerhaft speichern.

Die Sicherheitsregeln der Engine haben Vorrang. Das Feld wird zwangsweise ausgeklappt, sobald die Texteingabe des Spielers sichtbar ist, auch ganz am Anfang einer Szene vor dem ersten Segment. Diese Eingabe ist der einzige Weg, einen Zug zu machen; könnte ein Paket sie verbergen, könnte es den Spieler dauerhaft festsetzen. Über den Steuerelementen zum Fortsetzen eines Segments darf das Feld eingeklappt bleiben: Der Griff bleibt sichtbar und zeigt seinen Aufmerksamkeitsindikator, solange noch Erzählung zu lesen ist und wenn eine Wiederholung der Szenenanalyse, der Generierung oder der Kampf-Generierung aussteht. Klappt ein Spieler das Feld während einer Anfrage von Hand aus, bleibt es offen, bis die Anfrage endet. Wie bei 1.11 und 1.12 wird das Feld unabhängig von der deklarierten `capabilityApi` beachtet. Die Kennzeichnung 1.13 nennt nur den Zeitpunkt seiner Einführung, daher deklariert ein Paket, das es benötigt, 1.13.

### Capability API 1.14: Tracker-Oberflächen und Agentenlebenszyklus

Capability API 1.14 ergänzt zwei Werte für `contributions.slots` bei aktiven, eingeschalteten Roleplay-Agentenpaketen mit Client-Einstiegspunkt:

- `roleplay-tracker` bindet die Ansicht `toolbar` des Pakets ins Roleplay-HUD ein. Ihre Props umfassen `chatId`, `chatMode`, `mobileCompact`, die Host-Klasse `toolbarButtonClass`, `onRerunTracker`, `trackerRetryBusy`, `lockMode` und `onToggleLockMode`. Die Callbacks sind optional; prüfe sie vor der Verwendung.
- `chat-activity` (Capability API 1.820) bindet die Ansicht `activity` des Pakets in das Panel Agentenaktivität des Chats ein. Siehe [Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity).
- `tracker-panel` bindet die Ansicht `tracker` mit `chatId`, `chatMode` und `detached` in das bestehende Tracker panel ein. Verwende diese Host-Oberfläche, statt ein zweites Panel zu öffnen. Beide Slots erhalten auch die üblichen Props für Capability-Identität und Lokalisierung.

Prompt-Kontext wird weiterhin über `api.registerPromptContext` registriert und braucht die Berechtigung `prompt-context`. Die Anfrage enthält nun `targetCharacterIds`, `personaId` und `placedAgentTypes`, aus Kompatibilitätsgründen optional. `placedAgentTypes` nennt die vom Preset bereits platzierten Agentendatenabschnitte, damit ein Beitrag seinen Kontext nicht dupliziert. Der Host behält in `packageBlocks` die Paketidentität jedes Beitrags, um paketeigenen Text im passenden Agentenabschnitt zu platzieren. Empfängerspezifischer Text sollte die gelieferten Zielcharakter-IDs berücksichtigen. Ab Capability API 1.849 darf `api.registerPromptContext(contributor, { timeoutMs })` eine längere Frist als die standardmäßigen 2 s anfordern, bis zu 5 s (siehe [Capability API 1.849](#capability-api-1849-lorebook-management-for-packages)). Ab 1.849 enthält die Anfrage beim Neugenerieren oder bei einem Swipe außerdem `regenerateMessageId`: die Nachricht, die ersetzt wird. Der eigene Lorebook-Scan der Engine lässt sie und alles danach weg, also sollte ein Beitrag, der den Chat liest, das ebenfalls tun. Sie enthält außerdem `currentLocation` (`locationId`, Breadcrumb `path`, verknüpfte `lorebookEntryIds`), wenn World Maps dem Chat hinzugefügt ist und seine Karte zum Modus des Chats gehört. Ein Paket, das Lorebooks beansprucht, sollte diese verknüpften Einträge selbst einfügen: Ein Anspruch überspringt sie auch im Scan der Engine. Die Live-Vorschau von Peek prompt und der Trockenlauf rufen Beiträge ebenfalls auf, mit `preview: true`: Gib denselben Text zurück, speichere aber nichts.

Ein Server-Einstiegspunkt kann außerdem über `api.registerService("agent-runtime:<package-id>", service)` einen eigenen Dienst für den Nachverarbeitungs-Lebenszyklus registrieren. Das braucht `agent-runtime`; eine Registrierung für eine andere Paket-ID wird abgelehnt. Die optionalen Hooks sind:

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext` läuft vor der Nachverarbeitung. Sein Ergebnis, sofern nicht null, gilt nur für diesen Agenten und wird als serialisierter Laufzeitkontext in dessen Prompt eingefügt. `finalizeResult` erhält diesen Wert und das generierte Ergebnis und liefert ein `AgentResult`. Generierung und manuelle Wiederholung veröffentlichen das Ergebnis erst nach der Finalisierung. Jeder asynchrone Hook hat zwei Sekunden Zeit: Fehlgeschlagene Vorbereitung wird protokolliert und übersprungen; fehlgeschlagene Finalisierung macht das Ergebnis zum Fehler, statt ungeprüfte Ausgaben anzuwenden. Das sind kurze Host-Hooks, kein Platz für einen weiteren langsamen Modellaufruf.

Diese Ergänzungen haben keine Versionsprüfung pro 1.14-Feld. Ein Paket kann optionale Props erkennen und sich auf älteren Engines anpassen. Benötigt es Slots, Platzierung oder Lebenszyklusverhalten zwingend, muss sein v2-Manifest `capabilityApi: { major: 1, minor: 14 }` deklarieren, damit eine ältere Engine die Installation sauber ablehnt.

### Capability API 1.15: aktuelle Embedding-Konfiguration

`api.runtime.resolveEmbeddings()` liefert ein frisches `Promise<CapabilityEmbeddingHost>` mit der aktuellen Agenten-Verbindungskonfiguration des Pakets. Rufe es beim Start einer Embedding-Operation auf, statt `api.runtime.embeddings` zwischenzuspeichern. Letzteres ist der Stand bei Aktivierung und folgt späteren Verbindungsänderungen ohne erneute Aktivierung nicht.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

Der zurückgegebene Host besitzt `spaceId`, `label` und `embed(texts, signal?, inputType?)` (zum Eingabetyp siehe Capability API 1.68). Die Auflösung verwendet die konfigurierte Embedding-Quelle und fällt auf den eingebauten lokalen MiniLM-Embedder zurück, wenn keine verfügbar ist oder die Konfiguration nicht aufgelöst werden kann. `embed` kann `null` liefern. Leere Bündel, mehr als 128 Texte oder insgesamt mehr als 200.000 Zeichen werden abgelehnt. Ein neuer Host berechnet bestehende Vektoren nicht neu; das Paket muss einen geänderten `spaceId` behandeln, bevor es neue und gespeicherte Vektoren vergleicht.

Aktuelle Engines bieten die Methode unabhängig von der deklarierten API-Version an. Deklariere 1.15, wenn das Folgen von Verbindungsänderungen erforderlich ist. Ein Paket mit bewusster Unterstützung älterer Engines kann `typeof api.runtime.resolveEmbeddings === "function"` prüfen und auf `api.runtime.embeddings` zurückfallen; dessen Beschränkung auf den Aktivierungsstand muss es dann akzeptieren.

### Capability API 1.16: vom Paket deklarierte Game-Master-Verben

Mit Capability API 1.16 kann ein Experience-Paket eine kurze, abgeschlossene Liste benannter Game-Master-Aktionen deklarieren: Verben. Die Engine fügt sie in die Formaterinnerung des GM ein, liest sie aus der fertigen Erzählung und führt sie im Namen des Pakets aus. Dafür läuft kein Servercode des Pakets. Eine `game-surface`-Experience mit nur `agents`- und `client`-Einstiegspunkten kann den GM ihre Welt trotzdem über den Erzähltext verändern lassen.

Die gesamte Schnittstelle ist aktiv: Schema, reservierte Namen und Schlüsselzuständigkeiten, Tabellenleser, Prompt-Darstellung und Ausführung. Liefert ein Paket eine Tabelle und besitzt `chat-write`, erscheinen seine Verben in der GM-Erinnerung jedes Game-Zuges eines zugeordneten Chats und werden bei Verwendung ausgeführt. Ein Chat ohne Paket oder ohne deklarierte Tabelle löst keine Verben auf; sein Zug bleibt bytegleich zum Verhalten vor dieser Schnittstelle.

Das Paket deklariert seine Tabelle als `gm-verbs.json`, aufgeführt in `contributions.assets.paths` und wie jedes Asset über einen Hash in `files[]` festgelegt. Die Erkennung erfolgt über diesen reservierten Dateinamen. Das ist eine neue Konvention: Alle anderen Dateien der Paketpipeline werden über deklarierte Pfade gelesen (`entrypoints`, Icon- und Asset-Pfade); die Engine sucht nicht anhand des Dateiinhalts nach Dateien. Zwei Folgen des Asset-Wegs sind wesentlich. Eine Datei in `files[]`, die unter `contributions.assets.paths` fehlt, löst keine Problemmeldung aus: Installation und Katalog-Build sind erfolgreich, das Paket hat einfach keine Verben, ohne irgendeine Diagnose. Ein deklariertes Asset wird außerdem ungeschützt unter `/api/capability-packages/<id>/assets/gm-verbs.json` ausgeliefert, weil die Asset-Route keinen privilegierten Zugriff prüft. Eine Verbtabelle darf daher niemals sensible Inhalte tragen. Wie bei 1.11–1.13 ist keine Versionsdeklaration erforderlich: Ältere Engines ignorieren das gewöhnliche JSON-Asset. Ein Paket kann die Tabelle mitliefern und lässt sich weiterhin auf älteren Engines installieren. Deklariere `capabilityApi` 1.16 nur, wenn die Verben zwingend benötigt werden; das verweigert jede Installation auf älteren Engines.

Das Dokument hat die Form `{ "schemaVersion": 1, "verbs": [ … ] }` mit einem bis sechzehn Verben. Jedes Verb ist streng: Unbekannte Schlüssel werden abgelehnt, nicht still ignoriert. Unbekannte Felder neben `schemaVersion` und `verbs` behandeln die beiden Prüfstellen absichtlich unterschiedlich. Der Engine-Leser entfernt sie, damit eine Tabelle für neuere Engines weiterhin bekannte Verben liefert. Das gemeinsame Dokumentschema eines Autorenwerkzeugs ist dagegen streng und lehnt sie ab. Beim Schreiben ist die Schemaprüfung also bewusst strenger als die Laufzeit:

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

Ein Verbname entspricht `[a-z][a-z0-9_]*`, umfasst höchstens 32 Zeichen und darf keines der eigenen GM-Klammertags der Engine sein. Diese Prüfung ignoriert Groß-/Kleinschreibung: Die Erinnerung schreibt `[Note:` und `[Book:` groß, der Parser erkennt sie unabhängig davon. Ein Verb `note` würde daher an die Stelle des Journaltags treten. Die reservierte Menge stammt aus allen Tags, die GM- und Party-Erinnerungen in ihren Zweigen ausgeben können, sowie aus den fünf Parsern für fertige Erzählungen: Client-Tag-Parser, Client-Erzählformatter, serverseitiger Segmenteditor, Sidecar-Szenenanalyse und Dialogumschreiber der Generierungsroute. Ihr Wortschatz ist größer als der jeder Erinnerung. Er enthält die Dialogtokens `main`, `side`, `extra`, `action`, `thought` und `whisper` sowie `qte_bonus` / `qte_result`, die nur der Erzählformatter erkennt. Deshalb hält ein Regressionstest die reservierte Menge fest: Ein Verb `whisper` würde `[whisper:Tam]` vor dem Speichern aus einer Dialogzeile entfernen; diese wäre danach dauerhaft keine Dialogzeile mehr.
Eine Regression sichert auch die Extraktoren ab. Jeder Parser mit einzigartigen Namen muss diese weiterhin liefern, etwa `party-chat` / `party-turn` aus dem Tag-Parser und das QTE-Paar aus dem Formatter. Verschwindet eine Quelle aus der Suche, schlägt der Build fehl, statt die reservierte Menge zu verkleinern. Auch die drei Quellen ohne einzigartige Namen werden durchsucht, um dort zuerst ergänzte Tags zu erkennen. Vollständigkeit verspricht diese Absicherung nicht: Ein Tag außerhalb der durchsuchten Dateien oder in einer vom Extraktor nicht erkannten Schreibweise könnte fehlen. Bei neuen Parsern muss die Suche daher erweitert werden. Auch gewöhnliche Wörter wie `action`, `state`, `status` und `note` sind eingebaute Tags; ihre Ablehnung beruht meist auf dieser Regel, nicht auf einem Tippfehler.
`description` ist eine Zeile mit 1–200 Zeichen ohne eckige Klammern und Zeilenumbrüche, weil sie unverändert in die Verbzeile des Blocks `COMMANDS:` der Erinnerung gelangt. Als Zeilenumbrüche gelten neben CR/LF auch `U+0085`, `U+2028` und `U+2029`. Auch C0-Steuerzeichen und DEL werden abgelehnt; besonders ein Tabulator könnte den Block umformen, ohne eine Zeile zu beenden. Unverändert bedeutet hier jedoch nicht ohne Makroverarbeitung: Die gesamte Erinnerung wird vor dem Senden aufgelöst. `{{…}}` in einer Beschreibung wird daher expandiert, einschließlich schreibender Makros wie `{{setvar::…}}`. Das reicht nicht weiter als die vorhandene Berechtigung `chat-write`, kann aber versehentlich passieren. Verwende Makroklammern deshalb nur absichtlich.
Ein Verb akzeptiert bis zu sechs Argumente, jeweils `{ name, type, enum?, maxLength?, optional? }`. Namen entsprechen `[a-z][a-zA-Z0-9_]*` mit höchstens 32 Zeichen. Anders als Verb-Namen dürfen sie bewusst auch Großbuchstaben enthalten: Argumentnamen sind JSON-Schlüssel, keine Klammertags. Nur String-Argumente dürfen `enum` tragen: 1–16 unterschiedliche Werte. Wiederholungen bringen nichts und werden wie andere Duplikate in Verbtabellen abgelehnt. Ein String ohne Enum muss `maxLength` von 1–500 deklarieren; der Parser des Executors hat keine eigene Längengrenze und würde sonst ganze Erzählfragmente zulassen. `enum` und `maxLength` zusammen werden abgelehnt, weil das Enum bereits begrenzt. Nutzdaten sind flaches einzeiliges JSON; ein verschachteltes `}` beendet die Tagerkennung vorzeitig. Pro Verbname und Nachricht wird nur ein Vorkommen gelesen; eine Wiederholung in derselben Erzählung wird einmal ausgeführt.

Das musst du nicht in der Beschreibung wiederholen. Die Erinnerung wird aus der geparsten Tabelle erstellt: schematische Nutzdaten, Beschreibung und ein kopierbares Beispiel:

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

Die schematischen Nutzdaten zeigen dem GM die erlaubten Werte: Argumente in Deklarationsreihenfolge, optionale mit `"name"?:` außerhalb der JSON-Zeichenkette, Enums als vollständige Alternativenliste, Strings ohne Enum mit ihrer Grenze sowie Zahlen und Wahrheitswerte ohne Anführungszeichen. Die Prüfung lehnt `"3"` als Zahl ab, statt es umzuwandeln. Das konkrete Beispiel kann nur einen Enum-Wert zeigen und vermittelt daher nicht alle Optionen. Ein GM, der nur `{"word":"fair"}` sieht, könnte „sunny“ schreiben. Die Prüfung lehnt dieses nie gezeigte Wort ab, ohne sichtbaren Hinweis: Das Tag wird anhand seines Namens entfernt, unabhängig vom Prüfungserfolg. Der Text sieht sauber aus, die Welt ändert sich aber nicht. Beides aus derselben Tabelle abzuleiten verhindert außerdem abweichende Angaben: Die erlaubten Werte stehen nicht mehr in der Beschreibung. Nutze deren 200 Zeichen dafür, _wann_ das Verb sinnvoll ist, statt seine Argumente zu wiederholen.

Ein unbrauchbares Verb wird einzeln verworfen. Ein unbekanntes `effect`, eine nicht darstellbare Struktur oder eine unzulässige Deklaration wie reservierter Name oder fremder Schlüssel lässt nur dieses Verb mit einem Log-Eintrag entfallen. Alle verstandenen Verben laufen weiter, wie bei `parseCapabilityCatalogWithCompat` für Katalogeinträge. Ein abgelehntes Verb scheitert also still; prüfe die Logs, wenn ein deklariertes Verb nie erscheint. Ein insgesamt unbrauchbares Dokument, etwa unbekannte `schemaVersion`, leeres `verbs` oder kein Objekt, ergibt eine leere Tabelle und einen Log-Eintrag. Die Tabelle wird schon vor dem Lesen anhand ihrer deklarierten `files[].bytes` bei 64 KB begrenzt: `files[]` erlaubt bis zu 100 MB, und sonst begrenzt nichts ein Asset vor dem Lesen. Bei jedem Fehler bleibt der Zug unangetastet.

Ein Verb mit `metadataKey` ist ein **Zustandsverb**: Seine Argumente werden vollständig unter diesem Schlüssel in die Chat-Metadaten geschrieben; das Paket sieht die Änderung über seine bestehenden Props. Ein Verb ohne `metadataKey` ist ein **Ereignisverb**: Es wird sofort als Capability-Client-Event an das Paket geliefert, ohne dauerhafte Speicherung, Warteschlange, Wiederholung oder Bestätigung. Bei Ereignisverben ist `metadataKey` verboten, bei Zustandsverben Pflicht; ein Event kann keinen ungeschriebenen Schlüssel besetzen.

Die Unterschiede bestimmen die geeignete Wahl. Ein Zustandswert bleibt dauerhaft und wird nie zurückgesetzt: Swipe-Wechsel, Bearbeitung oder Löschung des Zuges lassen ihn bestehen. Der zuletzt _generierte_ Swipe gewinnt, nicht der zuletzt _angezeigte_. Erzählung und Welt können daher ohne automatischen Abgleich auseinanderlaufen. Ein Event wird dagegen überhaupt nicht gespeichert: ein Frame, eine synchrone Zustellung. Es geht still verloren bei einem abgebrochenen Zug, einem während des Streamings geschlossenen oder neu geladenen Tab, Zustellung vor der ersten Paketeinbindung, Wechsel in einen anderen Chat oder während das Paket noch lädt. Es wird nicht erneut geliefert. Dafür lässt sich seine Wirkung mit der Geschichte zurücksetzen, wenn das Paket sie in einem durch Zurückspulen rekonstruierbaren Zustand hält; eine Chat-Metadatenzeile wird nicht zurückgespult. Ohne jede Spur verloren geht ein bereits live angewendetes Event bei hartem Neuladen vor dem nächsten Speichervorgang des Pakets.

Beide Arten von Verben lehnen deshalb relative Änderungen grundsätzlich ab. Ein Zustandsverb kann schon konstruktiv kein „fünf Gold hinzufügen“ ausdrücken, da es absolut überschreibt. Ein relatives Ereignisverb ist unzulässig, weil jede Neugenerierung einen neuen Swipe-Index ohne die bisherigen Markierungen erzeugt; sein Effekt würde sich je generiertem Swipe aufsummieren. Deduplizierung anhand `chatId:messageId:swipeIndex` schützt gegen erneute Zustellung, die dieser Kanal ohnehin nicht bietet, aber nicht gegen Neugenerierung. Ein Verb lässt sich nur deshalb sicher zweimal anwenden, weil es absolute Werte setzt; es wird nicht protokolliert, was angewendet wurde. Wenn du eine relative Änderung brauchst, gestalte sie so um, dass sie für jede Nachricht einen absoluten Wert setzt.

Enthält ein Zug beide Arten, erreicht die synchrone Event-Zustellung das Paket _vor_ dem asynchronen Neuladen des Zustandsverbs. Ein Event-Handler darf bei demselben Zug nicht schon dessen neuen Zustandswert erwarten.

Eine Ablehnung durch das Paket hat je nach Verbart bewusst eine andere Wirkung. Die Engine prüft nur Struktur: Argumentnamen, Typen, Enum-Werte und String-Grenzen. Nur das Paket kennt die Bedeutung der Werte; NPC-Namen etwa können nicht schon bei Deklaration aufgezählt werden, wenn die Welt je Chat entsteht. Die Ablehnung eines Zustandsverbs durch das Paket ist deshalb nur _ein Hinweis_: Die Metadaten sind bereits gespeichert. Bei einem Ereignisverb ist sie _verbindlich_: Engine-seitig wurde nichts gespeichert; ein unbekannter Name kann tatsächlich abgelehnt werden.

Der `metadataKey` eines Zustandsverbs muss nach drei Regeln zum deklarierenden Paket gehören. Er beginnt mit dessen nach Camel Case normalisierter ID (`hierarchical-maps` → `hierarchicalMaps`). Es folgt ein nicht leeres Suffix, das mit einem Großbuchstaben beginnt; dadurch kann kein Paket den Namensraum eines anderen als Präfix verwenden. Außerdem darf weder die normalisierte ID noch der Schlüssel ein Engine-Metadaten-Namensraum sein oder einen solchen an einer Großbuchstabengrenze verlängern. Die Namensraumliste stammt aus allen obersten `ChatMetadata`-Schlüsseln, den Engine-Konstanten und Schlüsseln der Indexsignatur statt der Deklaration: `encounterActive`, `internalAssistant`, `imageGenConnectionId` und weitere, die die ersten beiden Quellen nicht sehen.
Diese dritte Gruppe benötigt sieben Quellen, weil die Engine Metadaten in mehreren Formen liest und schreibt: das Objekt eines `patchMetadata`/`updateMetadata`-Aufrufs; das von einem Aktualisierungs-Callback _zurückgegebene_ Objekt, fast ebenso häufig; die Client-Mutation `useUpdateChatMetadata()` und ihr Prop `onMetadataChange`, die `patchMetadata` nie verwenden; direkte Client-Aufrufe `PATCH /chats/:id/metadata`, etwa für Kampf-, Szenen- und Erzählwerte der Game-Oberfläche; Zugriffe über `chatMetadata.key` und `chat.metadata.key`; Zugriffe auf Ergebnisse von `parseChatMetadata(…)`, die häufigste Form und einzige Quelle für Schlüssel wie `scenario`; schließlich die bereits manuell gepflegte Liste für Chat-Einstellungsprofile. Letztere erfasst Schlüssel, die vollständig über Funktionsgrenzen hinweg gelesen und geschrieben werden.

Regressionen sichern alle Quellen und Extraktoren ab. Zwei Fälle liegen bewusst außerhalb der Suche. Ein Schreibaufruf mit Variable oder Helferergebnis, etwa `patchMetadata(id, hydratedMeta)` oder dieselbe Form an der Metadatenroute, enthält statisch nicht erkennbare Schlüssel. Davon gibt es derzeit zwanzig; die Regression fixiert diese Zahl. Ein einundzwanzigster lässt den Build bis zur manuellen Prüfung scheitern. Ein Lesezugriff _innerhalb_ eines Helfers über einen Parameter ist ebenfalls nicht statisch erfasst. So verhält sich `spatialContext`: Geschrieben vom Client des Pakets `hierarchical-maps` im Agents-Repository, gelesen hier über einen Helfer und dateilokales Parsing. Diese Lücke schließt die gepflegte Liste. Deshalb ist eine Quelle bewusst kuratiert statt abgeleitet; die Ableitung benennt ihre blinden Flecken. `persona` ist ein manuell ergänzter Mindesteintrag ohne heutige Ableitungsquelle.
Die dritte Regel kann absichtlich ganze Pakete ausschließen: `conversation-calls` wird zu `conversationCalls`, und `conversationCalls` + `Enabled` ist bereits ein Engine-Schlüssel. Dieses Paket darf daher unter seiner ID keine Chat-Metadatenschlüssel besitzen. Dasselbe gilt für `noodle` und `background`; `background`, weil `background` selbst ein Engine-Schlüssel für Chat-Metadaten ist. Solche Pakete dürfen weiterhin schlüssellose Ereignisverben deklarieren. Schlüssel sind flach auf oberster Ebene, passend zum vorhandenen Abgleich des Pakets.

Verben laufen nur für installierte, bereite Pakete mit `chat-write`. Diese Berechtigung schützt auch die Persistenz-API für Nachrichten, Chat-Metadaten, Roleplay-Ereignisse und räumliche Snapshots. `chat-read` schützt Lesezugriffe auf Chats, Nachrichten, Spielzustand und räumliche Snapshots. Dieselben Prüfungen gelten in Transaktionen und Chatsperren; Schreibrecht gewährt nicht automatisch Leserecht. Engine-eigene Persistenzaufrufe bleiben vertrauenswürdig.

Nach der Installation zeigt die Detailansicht von Agent organizer (Agentenverwaltung) die Berechtigungen der installierten Version. Fordert die Katalogversion andere, stehen sie separat dabei. Installation und Update benötigen weiterhin die bestehende Freigabe für genau diese Version und Prüfsumme. Modellbefehle fragen nicht jeden Zug erneut nach.

Das sind API-Prüfungen, keine JavaScript-Sandbox. Netzwerk-, Speicher- und UI-Berechtigungen sind Zugriffsdeklarationen. Browser- und Servercode eines Pakets bleibt vertrauenswürdiger Code mit Zugriff auf seine Host-Umgebung; installiere nur vertrauenswürdige Pakete. Die Engine prüft, ob das Paket bereit ist, nicht nur, ob seine Dateien ausgeliefert werden können: Nach einem Update mit `restart-required` werden die Verben bis zum Engine-Neustart nicht aufgelöst.

### Capability API 1.17: eine Experience vor ihrem ersten Zug vorbereiten

Ein `game-surface`-Paket kann mit Schemaversion 2 und Capability API 1.17 `contributions.gameSurface.prepareBeforeStart: true` deklarieren. Die Engine bindet diese Oberfläche ein, sobald das Spiel bereit ist, bevor **Start game** (Spiel starten) aktiviert wird. Klassische Spiele und Pakete ohne dieses Flag behalten ihren bisherigen Startablauf.

Die Hauptoberfläche, die diese Option nutzt, erhält zwei zusätzliche Props:

- `startup: boolean` bleibt true, bis der Spieler die Engine-Einführung mit **Continue** (Weiter) abschließt. Pausiere währenddessen Weltsimulation und Spieleraktionen.
- `setStartupReady(context: string | null): void` meldet den Vorbereitungszustand. Sende beim Laden, Speichern oder Beheben eines Fehlers `null`. Sende erst dann eine Zeichenfolge, wenn die tatsächliche Welt dauerhaft gespeichert und nutzbar ist; eine leere Zeichenfolge erlaubt den Start ohne zusätzlichen Kontext.

Der Host blockiert **Start game**, die Bestätigung der Widget-Vorbereitung und erneute Versuche des ersten Zugs, bis eine Bereitschaftszeichenfolge eintrifft. Solange die Sperre besteht, bleiben die paketeigenen Lade-, Fehler- und Wiederholungsanzeigen sichtbar. Sobald das Paket bereit ist, wird es hinter der normalen Engine-Einführung verborgen. **Continue** öffnet die gewöhnliche Oberfläche, die dabei erneut eingebunden werden kann: Gestalte die Weltvorbereitung idempotent und stelle gespeicherten Zustand wieder her, statt ihn erneut zu generieren. Bei der Rückkehr zu einem Spiel mit bereits abgeschlossener Einführung wird die Startvorbereitung nicht wiederholt.

Der Eröffnungskontext ist auf **8.000 Zeichen** begrenzt. Ungültiger oder zu langer Kontext hält den Start gesperrt und zeigt einen Fehler an; der Host schneidet keine Weltfakten ab. Liefere eine kompakte Beschreibung des vorbereiteten Startorts und seiner tatsächlich vorhandenen Charaktere. Die Engine hängt diesen Text mit der Quelle `game_start` an den bestehenden `generationGuide` des ersten Zugs an, damit die Eröffnung die tatsächlich vorbereitete Welt verwendet. Dadurch wird kein Kontext für spätere Züge registriert; nutze dafür weiterhin den normalen Prompt-Beitrag des Pakets oder seinen Kontext zur Zuggenerierung.

Bereitschafts-Callbacks gehören zum eingebundenen Chat, Spiel und Paket. Verspätete Callbacks aus einem anderen Geltungsbereich werden ignoriert. Ein Modul- oder Laufzeitfehler blockiert den Start, statt fehlenden Weltkontext als Erfolg zu behandeln. Nach dem Neuladen muss das Paket seine Bereitschaft anhand der gespeicherten Welt melden. Der serverseitige Anbieter von Prompt-Kontext bleibt schreibgeschützt und an seine kurze Frist gebunden; verwende ihn weder zur Weltgenerierung noch als lang andauernde Startsperre.

### Capability API 1.19: Tools aus Paketen

Mit Capability API 1.16 kann ein Paket auf etwas reagieren, das das Modell _sagt_. Mit Capability API 1.19 kann es etwas anbieten, das das Modell _aufrufen_ kann. Ein Paket mit der neuen Berechtigung `tools` registriert in seinem Server-Einstiegspunkt ein benanntes Tool. Die Engine bietet es neben den eingebauten Tools in jedem Zug jedes Chats außerhalb gehosteter Räume im Mehrspielermodus an, prüft den Aufruf anhand des JSON Schema des Pakets und übergibt die Argumente an dessen Handler.

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

Tool-Aufrufe sind hier bewusst einem Antwortformat vorgezogen. Ein Antwortformat beansprucht die gesamte Antwort: Die Erzählung müsste als Feld in einem JSON-Objekt stehen und könnte nicht streamen. Ein Tool-Aufruf kann neben der Erzählung eintreffen, ohne sie zu beeinflussen: Das Modell schreibt seinen Zug wie gewohnt und ruft gleichzeitig das Tool auf. Das Paket erhält außerdem Argumente, die schon der Anbieter auf das Schema beschränkt hat. Es muss sie nicht aus der fertigen Erzählung herauslesen und sich darauf verlassen, dass das Modell ein Format einhält.

Enums machen diesen Unterschied greifbar. Kennt ein Paket zwölf Orte, kann es deren Namen im Schema aufzählen. Ein dreizehnter Name wird abgelehnt, bevor der Handler ihn erhält. Die vorhandene Argumentprüfung der Engine nennt dabei gültige Werte, damit das Modell den Aufruf korrigieren kann. Der Rückgabewert des Handlers wird dem Modell als Tool-Ergebnis gezeigt.

Beachte beim Schreiben eines Tools diese Regeln:

- Namen erhalten das Präfix `<packageId>_<name>`; `-` wird zu `_`. Das Tool `set_time` aus `world-clock` heißt beim Modell also `world_clock_set_time`. Ein bereits von einem anderen Paket belegter Name wird abgelehnt. Eingebaute und aktivierte eigene Tools behalten gleichnamige Aufrufe; die Paketdefinition entfällt. Der vollständige Name darf höchstens **64 Zeichen** lang sein. Sowohl bei den Definitionen als auch bei der Ausführung gilt: eingebautes Tool, eigenes Tool, Paket-Tool.
- Die Tools eines aktiven Pakets werden immer angehängt. Anders als bei eingebauten Tools gibt es keinen weiteren Schalter pro Chat: Die Deklaration der Berechtigung und die Registrierung reichen aus, um das Tool anzuhängen. Der gewählte Anbieter muss native Tool-Aufrufe unterstützen.
- Das Parameterschema wird bei der Registrierung kopiert und kompiliert. Kann die Engine es nicht kompilieren, schlägt die Aktivierung fehl, sichtbar für die Entwicklung, statt erst während eines Zuges.
- Wirft ein Handler einen Fehler, wird der Aufruf als fehlgeschlagen gemeldet und protokolliert; seine Fehlermeldung wird nicht weitergegeben. Nach **10 Sekunden** endet auch das Warten auf einen noch laufenden Handler. Er läuft weiter, hält den Zug aber nicht länger auf.
- Ergebnisse müssen sich in höchstens **64 KiB** serialisieren lassen. Größere oder nicht serialisierbare Ergebnisse lassen den Aufruf scheitern, statt den Kontext des Modells zu füllen. Beschreibungen und Ergebnisse gelten als vertrauenswürdiger Paketinhalt. Prüfe `chatId`, bevor dein Paket chatspezifische Daten liest oder verändert.
- Jede Definition wird bei jedem Zug an den Anbieter gesendet und bei der Kontextplanung mitgezählt. Deshalb gelten Grenzen: **16 Tools pro Paket**, **64 über alle Pakete**, **512 Zeichen** für die Beschreibung und **8 KiB** für das Parameterschema. Eine Überschreitung wirft einen Fehler und verhindert die Aktivierung. Eine erneute Registrierung eines eigenen Namens ersetzt das Tool, ohne einen weiteren Platz zu belegen.
- Nach dem Ende einer Aktivierung funktioniert deren Kontext nicht mehr. Ein gespeichertes `api`, das später aus einem Callback `registerTool` aufruft, wird abgewiesen. Eine beendete Laufzeit kann weder neue Tools registrieren noch die einer neuen Aktivierung ersetzen.
- Deaktivieren, Aktualisieren oder Entfernen eines Pakets gibt seine Tools frei. Das Modell erhält keine Tools, deren Paket nicht mehr antworten kann. Die Tools werden vor dem Warten auf die Bereinigung entfernt; jeder Bereinigungs-Callback hat ein Zeitlimit von 8 Sekunden.

Diese Zeitlimits begrenzen nur asynchrones Warten. Pakete laufen als vertrauenswürdiger Code im Serverprozess; synchrone Arbeit, die die Ereignisschleife blockiert, lässt sich nicht durch einen Timer unterbrechen. Ein erzwungener Abbruch würde einen separaten Worker oder Prozess erfordern, den diese API nicht bereitstellt.

`api.registerTool` gibt es nur in Engines, die 1.19 unterstützen. Ein Paket, das es benötigt, muss `capabilityApi` 1.19 deklarieren und lässt sich auf älteren Versionen nicht installieren.

## Decision-Aussagen und das Decision-Modell

Das **Decision model** (Entscheidungsmodell) des Nutzers beantwortet Ja/Nein- und Auswahl-Aussagen zum jüngsten Chat. [Decision-Modelle](../connections/decision-models.md) erklärt die Funktion und Einrichtung.

Eine vom Paket gelieferte Agenten-Prompt-Vorlage kann dieselben Decision-Bedingungen wie ein eigener Agent verwenden: `{{#if decision:"..."}}` und `{{#if decision_choice:"..." == "..."}}`. Die Engine findet sie in der Vorlage, fragt sie vor dem Agentenlauf ab, bei nachverarbeitenden Agenten nach der Chat-Antwort, und löst die Vorlage mit den Ergebnissen auf. Dafür ist keine Capability-API-Version nötig. Syntax und Formulierungshinweise stehen unter [Bedingte Prompts](../prompts/conditional-prompts.md#asking-the-decision-model); die Phasen beschreibt [Eigene Agenten erstellen](../agents/custom-agents.md#decision-statements-in-the-agents-prompt).

Paketcode auf dem Server kann das konfigurierte Decision-Modell des Nutzers außerdem begrenzte Ja/Nein- und Auswahlfragen zu Kontext stellen, den das Paket liefert, über `api.runtime.decisions.evaluate(...)`. Die Methode verwendet dasselbe Decision-Modell wie die Aktivierungsfragen von Agenten und Prompt-Bedingungen (ein verwaltetes lokales Modell oder eine Decision-Verbindung) und gibt nie Schlüssel oder Engine-Interna preis. `decisions` ist optional und braucht weder eine neuere Capability API noch eine Berechtigung: Prüfe `typeof api.runtime.decisions?.evaluate === "function"` und weiche auf älteren Engines auf einen Ersatz aus.

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages` ist der eigene Kontext des Pakets, die älteste Nachricht zuerst (höchstens 200 Nachrichten und 200.000 Zeichen; ein Nachrichten-`name` hat höchstens 100 Zeichen). Die ältesten Nachrichten fallen weg, damit der Rest ins Modell passt.
- Jede `question` hat höchstens 500 Zeichen; IDs müssen eindeutig sein. Eine Auswahlfrage hat mindestens zwei `options`, und ihre Antwort ist eine davon oder `"none of these"`.
- Eine Anfrage darf höchstens so viele Antworten verlangen, wie das Limit **Decision statements per turn** (Decision-Aussagen pro Zug) des Nutzers erlaubt; jede Auswahloption zählt einmal, plus eins. Eine ungültige Anfrage wirft einen `TypeError`.
- `answers` enthält die Ja-Wahrscheinlichkeit je Ja/Nein-Frage; eine Frage, die dort fehlt, wurde nicht beantwortet. Vergleiche sie mit `threshold`, dem eigenen Arbeitspunkt des Modells: Wahrscheinlichkeiten lassen sich zwischen Decision-Modellen nicht vergleichen.

Plane jede Verwendung auch für Nutzer ohne Decision-Modell. Ohne Antwort gilt eine Aussage als nein; der `{{else}}`-Zweig oder kein Zusatztext muss daher ein sinnvoller Standard sein. Schreib für „ein Decision-Modell“, statt Jev zu verlangen: Lokale Chat-Modelle und andere unterstützte Backends verwenden dieselbe Syntax, können aber anders antworten. Lies [Schwellenwerte](../connections/decision-models.md#thresholds) und [Grenzen und Kosten](../prompts/conditional-prompts.md#limits-and-cost), bevor du dich auf eine bestimmte Bewertung, Anfragezahl oder gespeicherte Antwort verlässt.

### Hinweis für Entwickler von Game-Mode-Experiences

Die Engine entscheidet selbst über gewöhnliche Gegner im Kampf. Jeder Nicht-Boss auf der GM-Seite erhält aus Fertigkeiten und Klasse eine Rolle: bruiser, bulwark, skirmisher, marksman, spellcaster, supporter oder controller. Die Kompetenz folgt ohne eigene Angabe seiner Stufe: novice, trained, veteran oder master. Dazu kommt ein Temperament wie reckless, cautious, opportunistic oder protective. Ein Tier handelt nach instinct und jeder andere Gegner tactical, sofern die eigenen Daten des Gegners oder der Hinweis des GM nichts anderes sagen. Engine-Code wählt das aus einem Seed ohne Modellaufruf. Die Spielschwierigkeit steuert, wie konsequent Gegner ihrem Typ folgen. Der GM lenkt ausdrücklich erstellte Bosse über einen Modellaufruf, dazu benannte und brillante Gegner, wenn die entsprechende Option im Spiel eingeschaltet ist, oder alle Gegner, wenn der Regelsatz es verlangt. Siehe [Kampf-KI im Game mode](game-combat-ai.md).

Bevor du irgendwo in der Kampfpipeline ein Decision-Modell einsetzt, prüfe, ob der eingebaute Kampf der Engine das Gewünschte bereits erledigt. Gib einem Gegner zuerst die passende Kompetenz und das passende Temperament. Eine Decision pro Gegnerzug würde Modellarbeit und ein Zeitlimit hinzufügen, gehostet auch Netzwerkanfragen und Kosten. Der Kampf hinge dann von einem womöglich nicht eingerichteten Modell ab und bräuchte ein sinnvolles Ersatzverhalten ohne Antwort.

## Erste Pakete

- alle Agenten, die in die Engine eingebaut waren;
- hierarchische räumliche Karten für Roleplay und Game;
- Audio- und Videoanrufe in Conversation;
- Last Card;
- Chess;
- Poker;
- 8-Ball Pool;
- Tic-Tac-Toe;
- Rock-Paper-Scissors.

In der Basis bleiben nur der Paketmanager, der Katalog-Client, die generischen Verträge für die Agent-Pipeline, die generischen Verträge für Turn-Game-Hosts und die inerten Host-Schnittstellen. Die konkreten Implementierungen gehören in die Pakete.

## Vertrauen und Installation

Der offizielle Katalog ist ein schemavalidiertes, versioniertes JSON-Dokument und wird über HTTPS geladen. Jeder Release-Eintrag nennt unveränderliche Artefakt-URLs, SHA-256-Prüfsummen, Dateigrößen in Byte, die Engine-Kompatibilität, die Berechtigungen und ob die Laufzeit einen Neustart braucht. Ein Regelsatz-Eintrag kann außerdem unter `locales` seine Sprachpakete nach Sprache auflisten (Capability API 1.811), jeweils mit eigener URL, SHA-256-Prüfsumme und Größe in Byte sowie dem übersetzten Namen und der übersetzten Beschreibung für die Store-Karte. Nach der Installation des Regelsatzes lädt die Engine nur das Paket in ihrer aktuellen Sprache und lädt es bei einem Sprachwechsel erneut (`POST /api/capability-packages/rulesets/language`, von der Seite beim Öffnen und bei jedem Wechsel gesendet). Sie speichert es bei der installierten Version und entfernt die anderen Sprachpakete; siehe [Regelsätze für Game mode schreiben](../extending/writing-rulesets.md).

Updates brauchen die Zustimmung des Nutzers: Abgesehen von einmaligen Migrationen, die die früheren eingebauten Funktionen einer aktualisierten Installation erhalten (siehe [Kompatibilitäts-Migration](#compatibility-migration)), lädt oder installiert der Start nie ein Paket. `GET /api/capability-packages/updates/pending` listet jedes installierte offizielle Paket auf, dessen Katalogversion neuer ist und zur laufenden Engine und zur Capability-API passt; eine Version, die der Nutzer bereits abgelehnt hat, fehlt darin. Der Client zeigt sie gesammelt in einer Abfrage **Agent updates available** an. Das Fenster installiert jedes ausgewählte Update über die normale Installationsstrecke, festgelegt auf die angebotene Version und die SHA-256-Prüfsumme des Artefakts. Nicht ausgewählte Updates werden genauso abgelehnt wie mit **Not now**. **Not now** speichert die abgelehnten Versionen in `DATA_DIR/capability-packages/update-decisions-v1.json` (`POST /api/capability-packages/updates/decline`), sodass diese Version nicht erneut angeboten wird, eine neuere aber schon. **Update** bleibt in **Agent organizer (Agentenverwaltung)** so oder so verfügbar. Fehler bleiben auf das jeweilige Paket beschränkt. Ist der Katalog offline oder schlägt eine Prüfung fehl, bleiben vorhandene Dateien und der Registry-Stand nutzbar; scheitert die Bereitschaft einer Server-Laufzeit, greift der Rollback auf die Vorgängerversion.

Release Notes werden als `notes.json` neben der `catalog.json` veröffentlicht, die sie beschreiben, nie in einem Katalogeintrag oder einem Manifest: Eine ältere Engine verwirft einen Katalogeintrag mit einem Schlüssel, den sie nicht kennt. Jedes ausstehende Update trägt als `releaseNotes` die Notes jeder Version nach der installierten bis zur angebotenen, die neueste zuerst, und `releaseHighlight` ist wahr, wenn eine davon als Änderung markiert ist, die dem Nutzer auffallen wird. Notes sind reiner Text und werden nie als Markdown oder HTML gerendert.

Nutzeranleitungen liegen in einer eigenen, optionalen `docs.json` neben jeder Katalogspur. Paketautoren schreiben Markdown, registrieren eine Übersicht und Themen in `packages/<id>/documentation.json` in Marinara-Agents und führen dort `node scripts/build-documentation.mjs` aus. Committe das Markdown, den Autorenindex und die generierten Begleitdateien (Sidecars) zusammen. So ändert sich die Dokumentation, ohne dass ausführbare Paketarchive neu gebaut werden. Das Format für Autoren beschreibt die [Anleitung für Mitwirkende an Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation).

Die Engine liest diesen Index über `GET /api/capability-packages/:id/documentation?guide=overview`. Die Antwort liefert eine Themenliste und eine Anleitung samt ihrer Quelle und ihrem Verfügbarkeitsstatus. Das vorhandene Dokumentationsfenster und Professor Mari nutzen denselben Lesedienst. Im Modus Workspace enthält Maris `agent.catalog.get` eine begrenzte Übersicht; `agent.documentation.get` liest ein registriertes Thema mit optionalem `heading` und `maxChars` (1.000–16.000, Standard 8.000). Abgerufener Text ist Referenzmaterial, keine Anweisung an das Modell und kein Beleg für eine gespeicherte Änderung am Nutzerzustand.

Das Markdown eines Pakets ist auf 256 KiB begrenzt und muss mit der veröffentlichten Bytezahl und SHA-256-Prüfsumme übereinstimmen. Entfernte Indizes sind auf 2 MiB begrenzt; entfernte Lesezugriffe haben eine Frist von fünf Sekunden (750 Millisekunden, wenn stattdessen eine zwischengespeicherte Kopie antworten kann) und folgen keinen Weiterleitungen. Lokale Verweise auf Engine-Anleitungen bleiben innerhalb der kanonischen englischen Nutzerdokumentation. Validierte Lesezugriffe gelten fünf Minuten lang als aktuell und lassen sich sieben Tage lang offline nutzen, mit höchstens 128 zwischengespeicherten Lesezugriffen unter `DATA_DIR/capability-packages/documentation-cache-v1`. Die Cache-Schlüssel trennen Katalogquellen, Kanäle, Pakete und Themen; die Version des aktiven Pakets muss übereinstimmen. Bekannte Links auf die README offizieller Pakete und auf Engine-Anleitungen dienen weiterhin als Rückfalllösung. Eigene externe Links behalten ihre Quelle, und fehlende Hilfe beeinträchtigt die Installation nicht.

Der Installer muss:

1. privilegierten Loopback-/Admin-Zugriff verlangen;
2. HTTPS, Download-Grenzen und Zeitlimits durchsetzen;
3. vor dem Entpacken das Katalogvertrauen und die SHA-256-Prüfsumme des Artefakts verifizieren;
4. absolute Pfade, Traversal, Links, Gerätedateien und nicht deklarierte Dateien ablehnen;
5. das Manifest und die Engine-Kompatibilität validieren;
6. in einen temporären Nachbarordner entpacken;
7. erst nach erfolgreicher Validierung atomar aktivieren;
8. die Vorgängerversion behalten, bis die neue Laufzeit sauber startet;
9. die Aktivierung im Fehlerfall zurückrollen;
10. niemals Install-, Update- oder Uninstall-Skripte ausführen.

Der offizielle Katalog aktiviert ausschließlich vertrauenswürdige, ausführbare Pakete aus erster Hand. Ein späterer Weg für Drittanbieter braucht ein eigenes, ausdrückliches Vertrauenskonzept.

## Laufzeit- und Neustartverhalten

Der Server verwaltet die Registry der installierten Pakete und stellt den Clients die installierten Fähigkeiten bereit. Deklarative und nachladbare Module werden sofort aktiv. Nach der Aktivierung verwirft die Oberfläche die Abfragen zu Katalog, Agenten, Modus-Fähigkeiten und aktivem Chat.

`restartRequired` darf im Manifest nur stehen, wenn der Host diesen Einstiegspunkt nicht gefahrlos neu laden kann. Nach erfolgreicher Aktivierung im laufenden Betrieb meldet Marinara `Agent installed. It is ready to use.` Ist ein Neustart nötig, lautet die Meldung `Agent installed. Restart Marinara Engine to finish setup.`

Turn-Game-Pakete lassen sich im laufenden Betrieb neu laden: Die Installation registriert Server-Engine und manuellen Slash-Befehl sofort, die Deinstallation löst die Laufzeit ohne Neustart der Engine wieder ab. Die Einstellung **Conversation commands** (Chat-Befehle) je Chat regelt nur, ob Charaktere den versteckten Befehl des Pakets auslösen dürfen – den eigenen Slash-Befehl schränkt sie nicht ein. Die aktuellen offiziellen Turn-Game-Manifeste tragen aus Vorsicht weiterhin die alte Neustart-Markierung, damit sie mit Engine-Versionen vor 2.3.2 kompatibel bleiben; seit 2.3.2 erkennt die Engine die Art `turn-game`, aktiviert sicher im laufenden Betrieb und meldet das Paket als aktiv und einsatzbereit.

Auf einem Computer beginnt der Server zuerst, Anfragen anzunehmen, und aktiviert dann die installierten Pakete nacheinander, die mit der Berechtigung `agent-runtime` zuerst. Braucht ein Paket länger als drei Sekunden, startet das nächste parallel dazu. Bis ein Paket bereit oder fehlgeschlagen ist, beantwortet die Engine Anfragen unter `/api/<package id>` eines Pakets mit der Berechtigung `routes` mit 503 und dem Code `CAPABILITY_PACKAGE_STARTING`, und eine Nachricht in einem Chat, der das Paket verwendet, wartet darauf. Die Aktivierung darf vom Prüfen der Dateien bis zum Ende von `selfCheck` 15 Minuten dauern. Danach gilt das Paket bis zum nächsten Start als fehlgeschlagen, und seine Version bleibt installiert. Lange synchrone Arbeit sorgt dafür, dass die gesamte Engine nicht mehr antwortet, also teile sie auf und warte dazwischen mit await.

### Speicherplatz: Laufzeitkopien und behaltene Versionen

Ein Paket-Server läuft nicht direkt aus `DATA_DIR/capability-packages/versions/<id>/<version>`. Jede Aktivierung prüft die installierten Dateien, kopiert sie in einen neuen Ordner unter `DATA_DIR/capability-runtime-snapshots` und importiert die Kopie. Die Kopie wird gelöscht, wenn diese Laufzeit stoppt.

- **Laufzeitkopien.** Eine Kopie enthält jede geprüfte Manifest-Datei außer dem Client-Einstiegspunkt und der Serverdatei für Handys (Capability API 1.877). Der Server lädt keine der beiden, und der Browser holt den Client-Einstiegspunkt aus `versions/`. Assets bleiben enthalten, damit ein Server Dateien neben seiner `server.mjs` lesen kann, wie es Quartermaster mit `icons/` tut. Die kopierten Dateien sind schreibgeschützt.
- **Aufräumen beim Start.** Nach einem Absturz oder einem erzwungenen Stopp entfällt das Aufräumen einer Kopie. Bei jedem Start, bevor irgendein Paket aktiviert wird, löscht die Engine jeden Eintrag in `capability-runtime-snapshots` außer den gemeinsamen `node_modules`-Links, denn keiner davon kann vom neuen Prozess benutzt werden. Schreibgeschützte Dateien macht sie zuerst beschreibbar, was Windows verlangt, und Links folgt sie nie. Nur der Prozess, der die Schreib-Lease des Speichers hält, erreicht diesen Schritt. Eine zweite Engine, die mit demselben Datenordner gestartet wird, stoppt deshalb schon beim Öffnen des Speichers und löscht nie die Kopien einer laufenden Engine.
- **Behaltene Versionen.** `versions/<id>` behält die aktuelle Version und `previousVersion`, die der Rollback wiederherstellt, wenn eine neue Server-Laufzeit nicht startet. Ältere Versionen und eine Version, von der ein fehlgeschlagenes Update zurückgerollt wurde, werden nach einer erfolgreichen Aktivierung oder einem erfolgreichen Update sowie beim Start gelöscht. Ein Paket, dessen Update auf einen Neustart wartet (`restart-required`) oder dessen Laufzeit noch nicht gestartet ist (`readiness: "pending"`), behält jede Version, bis es gestartet ist.
- **Nie gelöscht:** Paketdaten (Ordner wie `DATA_DIR/package-data/<id>` und `DATA_DIR/long-term-memory` sowie die Tabellen des Pakets in `storage`), Chats, Einstellungen, `installed.json`, Update-Entscheidungen, `.install-*`-Ordner und `versions/`-Ordner von IDs, die in der Registry fehlen. Die Deinstallation entfernt weiterhin den Code des Pakets und behält seine Daten.

<a id="capability-api-1866-package-files-and-web-routes"></a>

### Capability API 1.866: Paketdateien und Web-Routen

Die Server-Hälfte eines Pakets bekommt `activate(context)`. Drei seiner Mitglieder geben dem Paket einen Fastify-Server und den Datenordner in die Hand: `context.app` ist eine eigene Fastify-Instanz des Pakets, deren Routen die Engine bereitstellt, `context.dataDir` ist der Pfad des Datenordners, und `context.api.registerPrivilegedRoutes(plugin, { prefix })` nimmt ein Fastify-Plugin entgegen. Sie funktionieren weiterhin, und ältere Pakete dürfen sie weiter benutzen. Sie binden ein Paket aber an Node und Fastify, die die Handy-App nicht hat (#11270). Neuer Code benutzt deshalb zwei Mitglieder, die nur Web-Standard-Werte annehmen und zurückgeben:

- `api.files`: Zugriff auf den eigenen Ordner des Pakets, `DATA_DIR/package-data/<package id>`.
- `api.registerRoutes(routes, { prefix })`: Routen auf Standard-`Request` und -`Response`.

Für keine der beiden Funktionen ist eine Versionsdeklaration erforderlich. Prüfe `typeof api.registerRoutes === "function"` und `api.files`, und deklariere 1.866 nur, wenn das Paket ohne sie nicht funktioniert. Die Engine setzt weiterhin `process.env.DATA_DIR` für die Engine-Hilfsmodule, die ein Paket mitbringt.

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

<a id="package-files"></a>

#### Paketdateien

`api.files` braucht die Berechtigung `storage`. Pfade sind relativ zum Ordner des Pakets und trennen Ordner mit `/`.

| Methode | Was sie tut |
| --- | --- |
| `read(path)` | Die Bytes der Datei als `Uint8Array`, oder `null`, wenn es die Datei nicht gibt. |
| `readText(path)` | Die Datei als UTF-8-Text, oder `null`. |
| `write(path, data)` | Ersetzt die ganze Datei in einem Schritt durch einen String oder ein `Uint8Array`, sodass ein Leser den alten oder den neuen Inhalt sieht. Legt die Ordner der Datei an. |
| `append(path, data)` | Hängt Daten an das Ende der Datei an und legt sie bei Bedarf an. Anders als bei `write` kann ein Leser einen Teil des Angehängten sehen. Benutze es deshalb für Logs. |
| `move(from, to)` | Benennt eine Datei oder einen Ordner innerhalb des Paketordners um. |
| `remove(path)` | Löscht eine Datei oder einen ganzen Ordner. Gibt `false` zurück, wenn es nichts zu löschen gab. |
| `list(prefix)` | Jede Datei, deren Pfad mit `prefix` beginnt (ohne Angabe jede Datei), nach Pfad sortiert, jeweils mit `path`, `kind`, `size` und `lastModified` (Millisekunden, wie `File.lastModified`). |
| `stat(path)` | Dieselben Felder für eine Datei oder einen Ordner, oder `null`. |
| `serve(path, request, options)` | Eine `Response`, die die Datei sendet, mit Byte-Bereichen, `HEAD`- und `304`-Antworten, oder `404`, wenn es die Datei nicht gibt. `options.contentType` ist standardmäßig `application/octet-stream` und `options.cacheControl` standardmäßig `private, max-age=0`. Die Antwort verbietet Skripte, sodass eine gespeicherte Datei, die für sich allein geöffnet wird, nicht als Seite der Engine laufen kann. |

Eine Methode wirft einen Fehler bei einem Pfad, der absolut ist, einen leeren Teil, `.` oder `..` enthält, `\` oder `:` enthält oder mit `.marinara/` in beliebiger Groß- und Kleinschreibung beginnt, wo die Engine ihre eigenen Einträge ablegt. Sie wirft auch bei einem Pfad, der durch einen Link führt, und eine Auflistung überspringt Links. Backups kopieren `package-data`, und beim Deinstallieren eines Pakets bleibt sein Ordner erhalten.

<a id="move-files-from-an-old-folder"></a>

#### Dateien aus einem alten Ordner übernehmen

`api.files.adoptLegacyFolder(folder, { into })` kopiert einen Ordner, in dem das Paket vor 1.866 seine Dateien abgelegt hat, einmalig in seinen eigenen Ordner. `folder` ist relativ zum Datenordner, etwa `long-term-memory`. `into` ist ein Ordner innerhalb des Paketordners; ohne Angabe dessen oberste Ebene.

1. Trag den Ordner im Manifest unter `legacyDataFolders` ein (höchstens 8 Einträge, Namen mit `/` verbunden). Ein Manifest, das einen Eintrag enthält, deklariert Capability API 1.866.
2. Ruf `adoptLegacyFolder` in `activate()` auf, bevor das Paket seine Dateien liest oder schreibt, und stell die Lese- und Schreibzugriffe des Pakets auf `api.files` um.

Der Aufruf gibt `{ status, files, bytes, skipped }` zurück:

- `copied` bedeutet, dass die Engine den Kopiervorgang abgeschlossen hat. Sie hat bei jeder kopierten Datei das Datum beibehalten und Größe und SHA-256-Prüfsumme mit dem Original verglichen. `files` und `bytes` zählen nur die tatsächlich kopierten Dateien und Bytes.
- `nothing-to-copy` bedeutet, dass der alte Ordner nicht existiert.
- `already-done` bedeutet, dass ein früherer Aufruf abgeschlossen ist. Die Engine speichert das Ergebnis im Paketordner.

Prüf `skipped`, bevor du alte Dateien löschst. Dort stehen die Pfade, die die Engine ausgelassen hat, darunter auch Links. Die Engine lässt den alten Ordner unverändert.

Normalerweise muss `into` bis auf die Einträge der Engine leer sein. Wenn du ein Profil aus einer Installation importiert hast, in der das Paket seinen Ordner bereits kopiert hatte, ergänzt der nächste Aufruf die fehlenden lokalen Dateien. Die Engine überspringt Dateien, die am Ziel schon vorhanden sind, und unveränderte Kopien, die die andere Installation hinterlassen hat. Beide stehen in `skipped`, selbst wenn der Aufruf keine einzige Datei kopiert hat. Ein späterer Aufruf gibt dieselbe Liste zurück.

Schlägt das Lesen oder eine Prüfung fehl, wirft der Aufruf einen Fehler. Beheb die Ursache und versuch es erneut. Die Engine behält die wiederhergestellten Dateien und versucht erneut, die fehlenden zu kopieren. Sie lehnt Pfade ab, die `api.files` nicht verwenden kann, etwa Namen mit `\` oder `:` oder einen Ordner namens `.marinara` auf der obersten Ebene. Wähl für `into` einen Unterordner, um den letzten Konflikt zu vermeiden.

Ein Paket darf einen Ordner nur übernehmen, wenn alles Folgende zutrifft:

- Sein Manifest trägt den Ordner unter `legacyDataFolders` ein.
- Der Ordner ist kein Datenordner der Engine, liegt nicht in einem und enthält keinen, es sei denn, die Engine vermerkt, dass genau dieses Paket dort seine Dateien abgelegt hat: `long-term-memory` für Long-Term Memory, `conversation-call-character-videos` für Conversation Calls, `gallery/quartermaster` für Quartermaster und `gallery/slurp2-media` für Slurp. Das Paket darf auch einen Ordner innerhalb dieses Ordners übernehmen.
- Unter `capability-package-data` ist es der eigene Ordner des Pakets, `capability-package-data/<package id>`.
- Kein anderes installiertes Paket trägt den Ordner, einen Ordner darin oder einen Ordner darum herum ein.

Diese Prüfungen ignorieren Groß- und Kleinschreibung, wie Windows und macOS es tun, daher zählt `Gallery/quartermaster` als `gallery/quartermaster`.

Paket-Server laufen als vertrauenswürdiger Code, daher fängt diese Regel Fehler ab. Sie ist keine Sandbox.

<a id="web-routes"></a>

#### Web-Routen

`api.registerRoutes(routes, { prefix })` braucht die Berechtigung `routes` und ein Präfix `/api/<package id>` oder einen Pfad darunter. Die Methode registriert über denselben Code wie `registerPrivilegedRoutes`, daher bekommen ihre Routen dieselben Prüfungen für Anmeldung und Admin-Secret, dieselbe CSRF-Prüfung, dieselben Größenlimits für den Body, dieselben Fehlerantworten, dieselben `runInternalRoute`-Aufrufe und dieselben Neustartregeln. Seit 1.869 bekommt eine Medienroute stattdessen den Zugriff der eigenen Mediendateien der Engine (siehe [Capability API 1.869](#capability-api-1869-media-routes)). Sie gibt ein Promise auf eine Aufräumfunktion zurück, die die Engine auch aufruft, wenn das Paket stoppt. Jede Route ist ein Objekt:

| Feld | Bedeutung |
| --- | --- |
| `method` | `GET`, `POST`, `PUT`, `PATCH` oder `DELETE`. Eine `GET`-Route beantwortet auch `HEAD`. |
| `path` | Der Pfad unterhalb des Präfixes, mit `:name`-Parametern. |
| `bodyLimit` | Der größte Request-Body in Bytes. Ohne Angabe das eigene Limit der Engine. |
| `handler(request, { params })` | Bekommt einen `Request` und die Parameter des Pfads und gibt eine `Response` oder ein Promise darauf zurück. Das `signal` des Requests bricht ab, wenn der Client verschwindet, bevor die Antwort gesendet ist. |

Der Request-Body kann jeden Typ haben, den die Engine auch auf ihren eigenen Routen annimmt: JSON (als JSON-Text weitergegeben, daher funktionieren `request.json()` und `request.text()`), reiner Text oder Multipart-Formulardaten (`request.formData()`), die gestreamt ankommen und an das Body-Limit gebunden sind. Vor 1.868 bekommen andere Content-Types die `415`-Antwort der Engine, bevor der Handler läuft (siehe [Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes)). Eine JSON-Antwort wird komprimiert wie die eigenen Antworten der Engine. Jeder andere Body wird gestreamt, sodass eine große Datei aus einem `ReadableStream` gesendet werden kann. Ein Handler, der einen Fehler wirft, bekommt die Fehlerantwort der Engine.

<a id="capability-api-1867-engine-pictures-and-private-files"></a>

### Capability API 1.867: Engine-Bilder und private Dateien

Manche Pakete lesen Bilder, die die Engine aufbewahrt (Avatare, Galerie-Bilder und die Sprites von Professor Mari), speichern ein Bild im Avatar-Ordner eines Chats, um es zum Avatar einer Persona zu machen oder legen Backups an, die nur das Konto des Nutzers lesen soll. Vor 1.867 brauchten sie dafür `node:fs` und einen Ordnerpfad (`context.dataDir` oder den Ordner der App selbst). Zwei Ergänzungen ersetzen das:

- `api.media`: die Bilder der Engine über die URL, unter der die Engine sie ausliefert, nur lesend, und die Bilder, die ein Paket im Avatar-Ordner eines Chats speichert.
- `api.files.write` und `api.files.append` nehmen `{ private: true }` für eine Datei, die nur ihr Besitzer lesen kann.

Für keine der beiden Ergänzungen ist eine Versionsdeklaration erforderlich. Prüfe `api.media`, bevor du es benutzt, und deklariere 1.867 nur, wenn das Paket ohne es nicht funktioniert. Keine der beiden Ergänzungen braucht eine neue Berechtigung.

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

<a id="read-the-engines-pictures"></a>

#### Bilder der Engine lesen

`api.media.read(url)` nimmt die URL, die eine Karte, ein Chat oder ein Beitrag schon enthält, und gibt `{ bytes, mimeType, size, lastModified }` zurück, oder `null`, wenn dort kein Bild liegt. `bytes` ist ein `Uint8Array`, `mimeType` ist der Typ, den die Bytes zeigen, und `lastModified` steht in Millisekunden, wie bei `File.lastModified`. `api.media.stat(url)` gibt dasselbe ohne `bytes` zurück, damit ein Paket die Größe prüfen kann, bevor es liest. Eine Query wie `?v=2` wird ignoriert.

| URL | Bild | Berechtigung |
| --- | --- | --- |
| `/api/avatars/file/<name>` | Der Avatar eines Charakters oder einer Persona | Keine |
| `/api/avatars/npc/<chat id>/<name>` | Ein Avatar des Chats: ein Porträt von jemandem in diesem Chat oder eines, das `saveChatAvatar` gespeichert hat | `chat-read` |
| `/api/gallery/file/<chat id>/<name>` | Ein Bild in der Galerie des Chats | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>` | Ein Bild in der Galerie eines Charakters | Keine |
| `/api/characters/personas/<id>/gallery/file/<name>` | Ein Bild in der Galerie einer Persona | Keine |
| `/api/global-gallery/file/<name>` | Ein Bild in der Global gallery | Keine |
| `/sprites/<path>` | Ein Sprite, das mit der App ausgeliefert wird, etwa `/sprites/mari/Mari_profile.png` | Keine |

Die Aufrufe machen dieselben Prüfungen wie die eigenen Datei-Routen der Engine. Nach dem Auflösen von Links muss die Datei im Datenordner liegen (bei einem mitgelieferten Sprite im Ordner der App), und ihre Bytes müssen ein PNG-, JPEG-, WebP-, GIF- oder AVIF-Bild sein, das zu ihrer Endung passt. Ein Galerie-Bild wird aus dem Ordner seines Besitzers gelesen oder aus dem gemeinsamen Ordner der Galerie, auch wenn die Galerie keinen Eintrag dafür hat. Jede andere URL, etwa eine vollständige `https://`-Adresse, gibt `null` zurück. Ohne `chat-read` wirft das Lesen eines Chat-Bilds einen Fehler, so wie das Lesen seiner Nachrichten. Die Bilder einer Karte oder der Global gallery brauchen keine Berechtigung, wie `api.runtime.resources` und `api.runtime.sprites`.

<a id="save-a-picture-as-a-chats-avatar"></a>

#### Ein Bild als Avatar eines Chats speichern

`api.media.saveChatAvatar(chatId, bytes)` speichert ein Bild unter einem neuen Namen im Avatar-Ordner des Chats, `DATA_DIR/avatars/npc/<chat id>`, und gibt seine URL zurück, etwa `/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png`. Übergib diese URL als `avatarPath` an `api.runtime.resources.updatePersona`, um das Bild zum Avatar der Persona zu machen. Das ändert die Persona selbst, daher erscheint der neue Avatar in jedem Chat, nicht nur in dem, in dessen Ordner die Datei liegt. Das Bild muss ein PNG, JPEG, WebP, GIF oder AVIF sein, und seine Endung ergibt sich aus seinen Bytes. Für eine Chat-ID mit `/`, `\` oder `..` wirft der Aufruf einen Fehler.

Die Engine behält diese Bilder, bis das Paket sie entfernt. `api.media.removeChatAvatar(url)` löscht ein Bild, das das Paket gespeichert hat, und gibt `false` zurück, wenn es schon weg ist. Für jedes andere Bild wirft der Aufruf einen Fehler, sodass ein Paket weder die Porträts der Engine noch die Bilder eines anderen Pakets löschen kann. Beide Aufrufe brauchen die Berechtigung `storage`, wie `api.runtime.integrations.images.save`.

<a id="private-files"></a>

#### Private Dateien

`api.files.write(path, data, { private: true })` und `api.files.append(path, data, { private: true })` hinterlassen eine Datei, die nur das Konto lesen und schreiben kann, unter dem Marinara läuft (Modus `0600`) – für Backups und Checkpoints. `append` macht auch eine schon vorhandene Datei privat. Unter Windows, das solche Modi nicht kennt, bekommt die Datei dieselben Zugriffsrechte wie der Rest des Datenordners.

<a id="capability-api-1868-fastify-routes-on-web-routes"></a>

### Capability API 1.868: Fastify-Routen als Web-Routen

Routen, die auf die ältere Weise mit `registerPrivilegedRoutes` hinzugefügt werden, lesen den Body und die Query, die Fastify geparst hat, geben Objekte zurück, die Fastify als JSON sendet, und fügen manchmal einen Content-Type-Parser für einen Body wie ein Backup-`.zip` hinzu. Seit 1.868 kann `api.registerRoutes` all das ebenfalls, und die Tabelle nach der Liste zeigt, was den Rest einer Fastify-Route ersetzt:

- Das zweite Argument des Handlers enthält zusätzlich `query` und `body`. `query` ist der Query-String, mit einem Array für einen Namen, der mehr als einmal vorkommt, so wie Fastifys `request.query` ihn hatte. `body` ist ein geparster JSON-Body oder der Text eines `text/plain`-Bodys, so wie Fastifys `request.body` ihn hatte, und `undefined` für jeden anderen Body. Der `Request` trägt den Body weiterhin.
- Ein Handler darf statt einer `Response` jeden beliebigen Wert zurückgeben. Die Engine sendet ihn als JSON mit Status 200 und `undefined` als leere 200-Antwort. Für einen anderen Status oder eigene Header gibst du eine `Response` zurück.
- Ein Body eines Typs, für den die Engine keinen Parser hat, etwa `application/zip` oder `application/octet-stream`, erreicht den Handler ungelesen, statt eine `415`-Antwort zu bekommen. Lies ihn mit `request.arrayBuffer()` oder streame ihn aus `request.body`. Er ist an das `bodyLimit` der Route gebunden: Wird darüber hinaus gelesen, schlägt das mit einem `413`-Fehler fehl, den die Engine sendet, wenn der Handler ihn weiterwirft. Routen, die auf die ältere Weise hinzugefügt wurden, behalten für einen solchen Body die `415`-Antwort.

Ein Paket muss die Version prüfen, bevor es diese Funktionen nutzt. Eine Engine vor 1.868 übergibt weder `query` noch `body`, lässt einen Handler scheitern, der etwas anderes als eine `Response` zurückgibt, und lehnt andere Body-Typen ab. Ein Paket, das sich darauf verlässt, deklariert daher 1.868 oder prüft `api.runtime.capabilityApi`.

| Fastify-Route | Route für `api.registerRoutes` |
| --- | --- |
| `request.body`, `request.query`, `request.params` | `body`, `query` und `params` im zweiten Argument |
| `request.headers["x-name"]` | `request.headers.get("x-name")` |
| Ein Objekt zurückgeben | Es genauso zurückgeben |
| `reply.code(404).send(body)` | `return Response.json(body, { status: 404 })` |
| `reply.header(name, value)` | Die `headers` der `Response`, die der Handler zurückgibt |
| `{ bodyLimit }` in den Routenoptionen | `bodyLimit` an der Route |
| `addContentTypeParser` für den Body der Route | Nichts: Lies den Body aus dem `Request` |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

<a id="capability-api-1869-media-routes"></a>

### Capability API 1.869: Medienrouten

Eine Route aus `api.registerRoutes` braucht einen Browser, in dem du dich bei Marinara angemeldet hast, diesen Computer oder das Admin-Secret. Eine Seite sendet das Admin-Secret mit ihren API-Aufrufen, aber `<video>`, `<audio>`, `new Audio()` und `<img>` senden weder das Secret noch den CSRF-Header, den der gemerkte Admin-Zugriff braucht. Auf einem Gerät, das nur das Admin-Secret eingegeben hat, oder in einem vertrauenswürdigen Netzwerk ohne Anmeldung bekommt eine Datei, die eine solche Route sendet, eine `403`-Antwort, während die eigenen Avatare, Galerie-Bilder und Videos der Engine dort laden.

Setze `media: true` auf einer `GET`-Route, die eine solche Datei sendet. Die Route bekommt dann den Zugriff, den die eigenen Mediendatei-Routen der Engine haben, etwa `/api/avatars/file/<name>`: Jedes Gerät, das die App öffnen darf, darf sie laden, und ein Gerät, das die App nicht öffnen darf, wird wie bisher abgewiesen. `HEAD`-Anfragen an die Route bekommen denselben Zugriff.

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- Nutze es nur für eine Route, die eine Datei sendet, die eine Seite lädt. Die Route darf nichts verändern, denn jede Seite, die das Gerät öffnet, kann sie laden.
- `media: true` auf einer Route mit einer anderen Methode lässt `registerRoutes` einen Fehler werfen.
- Ein Pfad, den das Paket im selben Lauf der Engine zuerst mit `registerPrivilegedRoutes` registriert hat, behält die Admin-Prüfung, bis die Engine neu startet, weil Fastify die Hooks der ersten Registrierung einer Route behält.
- Ein Paket muss 1.869 nicht deklarieren. Eine Engine vor 1.869 ignoriert `media` und behält die Admin-Prüfung, sodass die Datei nur dort lädt, wo auch die anderen Routen des Pakets funktionieren.

<a id="capability-api-1885--agent-content-packs"></a>
### Capability API 1.885 – Inhaltspakete für Agenten

Ein offizielles Agenten-ZIP kann im v2-Manifest `contributions.contentPacks` angeben. Jeder Eintrag enthält `id`, `name`, `required`, `bytes` (Index und Dateien zusammen) und `sha256` (Index). Lass das Feld bei gewöhnlichen Agenten weg. Setze bei einem Agenten mit Paketen `capabilityApi` auf `{"major":1,"minor":885}` oder eine neuere Version der Reihe 1.x. Erkennt die Engine `contributions.contentPacks` nicht, überspringt sie den gesamten Katalogeintrag des Agenten.

Verwende für die Paket-ID 1 bis 48 Zeichen. Verbinde Gruppen aus ASCII-Kleinbuchstaben und Ziffern mit jeweils einem Bindestrich (`city-art-2`). Gib dem Paket einen einzeiligen, nicht leeren Namen mit höchstens 100 Zeichen. Schreibe SHA-256-Hashes als 64 Hexadezimalzeichen mit Kleinbuchstaben.

Veröffentliche `artifacts/content-packs/<agent>/<sha256>/index.json` mit den Dateien im passenden Branch von Marinara-Agents. Der Index listet unter `files` für jede Datei den relativen Pfad `path`, die Größe `bytes` und `sha256` auf.

Ein Pfad darf einschließlich der Dateiendung höchstens 160 Zeichen lang sein. Verwende für Ordnernamen und Dateinamen ohne Endung nur ASCII-Buchstaben, Ziffern, `_` und `-`. Trenne die Ordner mit `/`. Setze genau einen Punkt vor die kleingeschriebene Endung (`.json`, `.png`, `.jpg`, `.jpeg`, `.gif` oder `.webp`).

Im Stammverzeichnis ist `index.json` für den Paketindex reserviert. Gib anderen Dateien dort einen anderen Namen. In Unterordnern ist ein Pfad wie `cards/index.json` erlaubt. Liste mindestens eine Datei auf und gib für jede Datei eine positive Bytezahl an. Jede `.json`-Datei muss gültiges JSON enthalten. Die Dateiendung muss zum Bildformat passen. Für JPEG sind `.jpg` und `.jpeg` gültig.

Ein Agent kann bis zu 32 Pakete mit insgesamt 1 GiB angeben. Jedes Paket darf bis zu 1.024 Dateien mit jeweils höchstens 16 MiB enthalten. Der Index darf 512 KiB und das Paket mit Index 256 MiB nicht überschreiten. Verwende unterschiedliche Paket-IDs und Index-Hashes. Dateipfade müssen auch unabhängig von Groß- und Kleinschreibung eindeutig sein.

Lies installierte Dateien über `GET /api/capability-packages/:id/content-packs/:packId/assets/*`. Bei einem nicht ausgewählten Paket erhältst du `404`. Veröffentliche für ein Update eine neue Version des Agenten. Der Nutzer prüft die erforderlichen und die bereits gewählten optionalen Pakete zusammen.

<a id="capability-api-1882-a-rulesets-choose-your-action-fights"></a>
### Capability API 1.883: Pakettabellen in einer festen Anzahl von Dateien

`context.app.db._fileStore.registerTables(tables, { groupRows: true })` hält die Zeilen jeder aufgeführten Tabelle in 32 Dateien statt in einer Datei pro Zeile, was sich bei einer großen Tabelle viel schneller öffnen lässt. Eine ältere Engine ignoriert das zweite Argument und behält eine Datei pro Zeile, deshalb braucht das Paket keine Versionsdeklaration. Ein Paket, das `groupRows` verwendet, muss `registerTables` immer mit `await` abwarten, weil der Aufruf auch auf einem Computer mit einem Promise antwortet. Die Engine liest die Zeilen dann in kurzen Schritten und beantwortet währenddessen weiter Anfragen.

Die Engine wandelt eine vorhandene Tabelle im Hintergrund um, wenn sie die Tabelle mit der Option registriert, und behält ein Archiv der alten Zeilen. Ein Paket, das bei laufender Engine aktualisiert wird, wird beim nächsten Start der Engine umgewandelt. Eine umgewandelte Tabelle bleibt umgewandelt, wenn eine spätere Paketversion die Option weglässt. Eine Engine, die älter als Speicherformat 14 ist, verweigert den Start mit den umgewandelten Daten. Siehe `docs/development/file-storage.md`.

### Capability API 1.882: Choose-Your-Action-Kämpfe eines Regelsatzes

Eine Regelsatzdefinition darf `cya` enthalten: die Regeln für ihre Kämpfe in Choose Your Action, einem rundenbasierten Stil ohne Spielfeld. Jemand wählt eine Aktion, ihr Ziel darf gegebenenfalls antworten, die eigenen Würfel des Regelsatzes werden geworfen, und die Datei legt fest, was daraus folgt. Ein Regelsatz mit `cya` und ohne `combat` wird in diesem Stil gespielt; neben `combat` ist es ein weiterer Stil zur Auswahl. Nur `actions`, `health` und `foes` sind Pflicht, und kein Teil ist an ein bestimmtes System gebunden.

- `order`, `turn`: wer wann handelt (die Party zuerst oder nach einem Wert auf dem Bogen) und wie viele Haupt- und Bonusaktionen ein Zug hat.
- `actions`: was getan werden darf, jeweils mit einer Probe unter `check`, den erlaubten Antworten unter `answers`, `cost`, `extras` und den Folgen bei Sieg, Gleichstand oder Niederlage. `answers` legt fest, wie ein Ziel reagieren darf (ausweichen, zurückschlagen, in Deckung springen).
- `compare`: wie zwei Würfe verglichen werden: anhand ihrer Erfolgsgrade unter `bands` oder ihrer Summen unter `totals`.
- `health`: Schaden, der von einem `pool` abgezogen wird (mit Rüstung, schweren Wunden und Sterben), auf `boxes` mit Folgen markiert wird oder eine Gefahr darstellt, die eine bestimmte Anzahl von `steps` braucht.
- `weapons`, `range`, `crowded`, `best`: was die Waffenliste auf dem Bogen bedeutet, wie Entfernung einen Schuss erschwert und welche Erfolgsgrade den meisten Schaden verursachen.
- `spends`, `invoke`, `pool`, `concede`: was nach dem Würfeln bezahlt wird, für die Party und ihre Gegner.
- `dread`: was der Anblick einer Kreatur kostet und wann jemand zusammenbricht. `breaks` ist ein Verlust einer bestimmten Menge auf einmal; `limits` legt fest, was mit einem Zähler geschieht, wenn er auf einen Anteil eines anderen steigt oder auf eine bestimmte Zahl fällt. Beides gilt auch bei einer Probe auf diesen Rettungswurf außerhalb eines Kampfes; der Vorfall wird dann dem Game Master mitgeteilt.
- `zones`, `chase`, `places`, `conditions`, `ends`: wo die Beteiligten stehen, wie sie laufen, was ein Ort bietet, wie ein Zustand einen Wurf beeinflusst und was ein voller oder leerer Zähler bedeutet.
- `foes`: `grades` für Personen und Dinge, die die Geschichte erfindet, und `creatures` mit einer `threat` im Verhältnis zu einem einzelnen Partymitglied.

Ein Wert auf einem Bogen wird als `{ "skill": "dodge" }` geschrieben (auch `save`, `ability`, `derived`, `field`, `track`, `pool`); ein Gegner liest dieselbe ID aus seinen eigenen `numbers`, wobei `any` für jede nicht ausdrücklich genannte Fertigkeit und jeden nicht genannten Rettungswurf steht. Schaden wird als Summe aus Würfeln, Zahlen und Wörtern geschrieben, etwa `1d10+db` oder `margin`; die Wörter werden in `amounts` erklärt.

Ein Charakter kann mit den Waffen auf seinem Bogen kämpfen sowie mit allen Waffen in seinen Taschen, die in `weapons.known` einen Namen haben.

Eine Waffe darf unter `ammo` die Munition nennen, mit der sie geladen ist und die aus den Taschen kommt. Zu Kampfbeginn enthält sie so viel Munition, wie die Party dafür mitführt, höchstens aber `shots`. Eine Schusswaffe, für die niemand Munition hat, ist also leer. `weapons.take` ist die Aktion, mit der ein Charakter die Waffe eines gefallenen Freundes aufhebt. `weapons.crossfire` erschwert einen Schuss auf jemanden, mit dem ein Freund im Nahkampf kämpft.

Die Installation lehnt eine Definition mit `cya` ab, wenn sie eine Version vor 1.882 deklariert.

### Capability API 1.880: Proben, die den Bogen verändern

Drei optionale Teile eines Regelsatzes für Systeme, in denen das Würfeln etwas kostet:

- `resolution.marks`: was ein Wurf von selbst auf dem Bogen des Würfelnden einträgt. Jeder Eintrag hat ein `on` (`always`, `success`, `failure`, `critical-success`, `critical-failure`, `complication`, `dark-highest`, `exact`), lässt sich auf bestimmte Ergebnisbereiche (`bands`) oder auf einige `skills`, `saves` oder `abilities` beschränken und erhöht (`up`) oder senkt (`down`) eine Leiste (`track`) oder einen Pool (`pool`) um einen Betrag (`amount`): eine Zahl, Würfel, eine Zahl abzüglich des höchsten Würfels (`{ "lessHighest": 6 }`) oder `"stakes"`, das der Game Master als `stakes="1/1d6"` an die Probe schreibt (erst der Wert bei einem Erfolg, dann der bei einem Fehlschlag).
- `resolution.buys`: wofür ein Spieler aus einer Leiste oder einem Pool bezahlen darf. `dice` werden vor dem Wurf gekauft, bei Auflösungsarten, die einen Würfelpool werfen. `bonus` wird so oft zu einem misslungenen Wurf addiert, wie es zum Gelingen nötig ist, höchstens `most`-mal, und kostet nichts, wenn der Wurf auch damit nicht gelingen könnte. `reroll` würfelt eine misslungene Probe neu. Der Game Master schreibt `buy="id"` an die Probe.
- `atMax` und `atMin` an einer einfachen Leiste: andere Leisten, die sie verändert, ein Live-Zustand, den sie setzt, der Wert, auf den sie zurückspringt (`resets`), und ein Text für den Game Master.

Der Datensatz enthält dann `bought="…"` und `marked="…"`, und der Game Master schreibt für keines von beiden einen Bogenbefehl. Die Installation lehnt eine Definition, die einen dieser Teile enthält, unter einer Deklaration älter als 1.880 ab.

### Capability API 1.879: freie Hände, Griffe, die bei Abstand enden, und eine Budgetuntergrenze

- Eine vergleichende Probe in `combat.contests` kann einen freien Gegenstandsplatz voraussetzen (`freeSlot`). Ist keiner frei, wird die Probe nicht angeboten.
- Ein Zustand, den eine vergleichende Probe auferlegt, kann enden, sobald sein Träger weiter als eine festgelegte Entfernung vom Gewinner entfernt ist (`onWin.applies[].endsAway`).
- Ein Begegnungsbudget kann `combat.threat.budget.floor` festlegen, den Anteil des Budgets, den ein Kampf mindestens wert sein soll. Erfundene Gegner werden jeweils um eine Stufe angehoben, um ihn zu erreichen.
- Die Schlüssel erfordern die Versionsdeklaration. Eine Engine vor 1.879 lehnt einen Regelsatz mit diesen Schlüsseln ab, deshalb gibt ein Regelsatz, der einen davon nutzt, 1.879 an. Keine Berechtigung nötig.

### Capability API 1.877: eine Serverdatei für Handys

Die Handy-App (#11270) führt die Engine in ihrer Web-Ansicht aus, ohne Node. Dort kann sie die `server.mjs` eines Pakets nicht laden: Die Web-Ansicht hat kein `node_modules`, und Code, der das eigene `await` der Web-Ansicht nutzt, verliert die Chat-Sperren und Speicher-Transaktionen, die die Engine verfolgt. Deshalb bringt ein Paket einen zweiten Build desselben Servers für Handys mit und nennt ihn in `entrypoints.phoneServer`:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- Die Handy-Datei steht wie jede andere Datei mit Größe und SHA-256 in `files` und braucht `entrypoints.server` neben sich.
- Eine Engine auf Node, auf einem Computer oder in Termux, prüft die Datei und lädt sie nie. Die Handy-App prüft ebenfalls jede Datei und führt die Handy-Datei anstelle von `server` aus.
- In der Handy-App bleibt ein Paket mit `server` und ohne `phoneServer` installiert und aus. Seine Daten und seine Version bleiben erhalten.
- Dieser Schlüssel erfordert die Versionsdeklaration. Eine Engine vor 1.877 lehnt ein Manifest mit dem Schlüssel ab, deshalb gibt ein Paket damit 1.877 an.

#### Die Handy-Datei bauen

Baue sie mit dem eigenen Werkzeug der Engine, aus einem Engine-Checkout mit installierten Paketen (`pnpm install`). Als Befehl:

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

Oder aus dem Build-Skript des Pakets, wobei jede Option außer `entry` an esbuild geht:

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

Das Werkzeug bündelt, was der Server importiert, etwa `zod`. Es schlägt fehl, wenn es etwas findet, das ein Handy nicht ausführen kann, und listet alles davon mit der Datei auf, in der es steht:

- ein Node-Modul, von dem das Handy keine Version hat, etwa `node:net`, oder eine Funktion, die seiner Version fehlt, etwa `cpus` aus `node:os`;
- ein Paket, das Node selbst braucht, etwa `sharp`;
- ein `import()` oder `require()` von etwas, das der Build nicht sehen kann;
- `await` außerhalb einer Funktion.

Es prüft keine Funktion, die aus dem Ergebnis von `require()` gelesen wird, und keinen Namen, den nur eine CommonJS-Datei hat, etwa `__dirname`. Beides schlägt fehl, wenn das Paket läuft.

#### Was der Server auf einem Handy nutzen kann

- `activate(context)` bekommt dieselbe `api` wie auf einem Computer. `context.app` ist der eigene Router der Engine, der die Fastify-Aufrufe annimmt, die die Engine selbst macht, und nicht Fastify ist. `context.dataDir` ist ein Pfad im Speicher der App.
- `async_hooks`, `crypto`, `fs`, `fs/promises`, `os`, `path`, `stream`, `stream/promises`, `string_decoder`, `url`, `util` und `zlib` enthalten die Funktionen, die die Engine auf einem Handy nutzt, und einige wenige, die nur Pakete aufrufen. `AsyncLocalStorage` hat `run`, `exit` und `getStore`, `AsyncResource` hat `runInAsyncScope` und `bind`, und `zlib` hat `deflateSync` und `inflateSync`.
- `homedir()` aus `node:os` antwortet mit `/`. Dieser Ordner enthält keine Datei der App und nimmt keine an: Ein Lesezugriff dort schlägt mit `ENOENT` fehl, wie bei einer Datei, die ein Computer nicht hat, und ein Schreibzugriff mit `EROFS`.
- `import.meta.url` liest sich als die Adresse von `server` unter den installierten Dateien, daher findet ein daraus gebauter Pfad die Dateien neben dem Server.
- Was der Server für einen Aufruf behält, etwa eine Chat-Sperre oder einen Wert in `AsyncLocalStorage`, bleibt über `await`, Promises und Timer erhalten. Ein Callback, den die Web-Ansicht selbst aufruft, bekommt es nicht, etwa das `pull` eines `ReadableStream` oder ein Event-Listener. Warte dort nicht auf Arbeit an einem Chat, den derselbe Aufruf gesperrt hat: Beide würden aufeinander warten.
- Lies Dateien mit `node:fs/promises` oder `api.files`. `readFileSync` wirft einen Fehler, weil ein Handy seinen Speicher nur asynchron liest.
- `fetch` erreicht die eigene API der Engine wie auf einem Computer, unter `http://127.0.0.1` oder `http://localhost` mit dem Port aus `process.env.PORT` oder 7860, wenn er nicht gesetzt ist. Die App beantwortet die Anfrage selbst und prüft sie wie ein Computer, also sende dieselben Header. Nimm den Port nicht aus einer Anfrage, die deine Routen erhalten: Auf einem Handy ist das nicht der Port, unter dem die Engine antwortet.
- Die Engine antwortet unter ihrer eigenen Adresse erst, wenn sie gestartet ist. Eine Anfrage in `activate`, während die Engine startet, schlägt dort fehl.
- `fetch` erreicht jede andere Adresse über die App.
- Warte auf `context.app.db._fileStore.registerTables(tables)`. Auf einem Handy gibt der Aufruf ein Promise zurück und liest zuerst die Dateien der Tabellen, daher schlägt eine Abfrage an eine der Tabellen fehl, bis das Promise erfüllt ist. Auf einem Computer registriert er sie, bevor er zurückkehrt, außer wenn das Paket `groupRows` übergibt (siehe Capability API 1.883).
- `api.files.adoptLegacyFolder` kopiert einen alten Ordner, der mit einem Profil oder einem Backup von einem Computer kam. Jede Kopie trägt den Zeitpunkt, zu dem sie erstellt wurde, nicht das Datum des Originals, weil der Speicher eines Handys die Dateizeiten selbst setzt.

<a id="compatibility-migration"></a>

## Kompatibilitäts-Migration

Beim ersten Start nach dem Update gilt:

- eigene Agenten bleiben unangetastet;
- jeder alte, fest eingebaute Agent, den diese Installation kennt, wird als installiert vermerkt;
- Karten, Conversation-Anrufe und Conversation-Spiele bleiben genauso verfügbar wie zuvor;
- vorhandene Chat-Konfiguration, Snapshots, Spielzustand, Anrufverlauf und Agent-Gedächtnis bleiben erhalten;
- die Migration ist wiederholbar und vermerkt ihren Abschluss erst, wenn alle alten Verfügbarkeitseinträge dauerhaft gespeichert sind.

Die alten Paket-Artefakte bleiben als Migrationsquelle im offiziellen Katalog verfügbar. Frische Installationen zeigen und aktivieren sie erst, wenn du sie selbst installierst.

## Deinstallation

Beim Deinstallieren entfernt Marinara das Paket aus der Auswahl aktiver Chats, löscht seine Agent-Konfiguration und die heruntergeladenen ausführbaren Dateien und löst seine Laufzeit bei Bedarf mit dem nächsten Neustart ab. Bisherige Chats, Nachrichten, Karten-Snapshots, Anrufzusammenfassungen und abgeschlossene Spielstände bleiben lesbar – das Entfernen eines Pakets kann deine Arbeit also nicht zerstören. Fachdaten aus der Historie endgültig zu löschen, ist ein separater, ausdrücklicher Schritt.

Jede Deinstallation muss bestätigt werden. Betroffene Chats fallen auf ihre gewöhnlichen Basis-Oberflächen zurück, ohne dass der Verlauf Schaden nimmt.

## Katalog-Oberfläche

Im **Agents**-Panel gibt es die Schaltfläche `Agent organizer`. Sie entspricht der Schaltfläche `Download` in den Panels Characters und Personas, die den **Card browser** (Kartenbrowser) öffnet, und öffnet selbst eine bildschirmfüllende, responsive Bibliothek mit Suche, Paketarten, Kompatibilitätsangaben, Installations- und Update-Status, Berechtigungen, Speicherbedarf, Dokumentation und Schaltflächen zum Deinstallieren.

Am Desktop stehen Suche, Modusfilter und Bereiche in einer Seitenleiste neben den Store-Seiten. Auf dem Handy stehen Suche, Modusfilter und Bereichs-Chips oberhalb der Seite; eine Agentenseite ersetzt die Liste und bietet eine ausdrückliche Zurück-Navigation und fingerfreundliche Aktionen. Leere, offline, inkompatibel, beschädigter Download, abgebrochene Installation, Update, Rollback und „Neustart nötig“ sind vollwertige Zustände der Oberfläche.

## Kriterium für eine abgeschlossene Auslagerung

Eine Auslagerung gilt erst dann als abgeschlossen, wenn die produktiven Basis-Bundles von Client und Server die Paket-Implementierung nicht mehr enthalten, eine frische Installation sie ohne Download des Pakets nicht aktivieren kann, eine aktualisierte Installation sie behält und Installation, Update und Deinstallation des Pakets am Desktop, auf dem Handy und auf Termux-kompatiblen Dateisystemen durchlaufen.

### Capability API 1.30: Wundleisten, Ausgaben für Proben und Kämpfe mit Wundleisten

Ein Eintrag in `live.tracks` kann `levels` und `kinds` deklarieren. Damit wird aus einer begrenzten Ganzzahl eine WUNDLEISTE: eine Spalte aus Kästchen mit jeweils eigener Beschriftung und eigenem Abzug, in der die aktuelle Verwundung des Charakters markiert wird. `levels` enthält 1 bis 16 Stufen, beste zuerst und schlechteste zuletzt, jeweils mit `label` und ganzzahligem `penalty`. `kinds` enthält 1 bis 6 Schadensarten mit `id`, kurzem `label` und unterschiedlicher `severity`. Beide gehören zusammen: `kinds` ohne `levels` wird abgelehnt, weil die Markierungsfelder fehlen. `resolution.penaltyFrom` benennt die Leiste, deren Abzug jeden Wurf beeinflusst: Bei `dice-pool` werden entsprechend viele Würfel entfernt, nie unter `pool.min`; bei `dice-sum` gilt ein fester Modifikator.

Version 1.30 hat außerdem die folgenden Funktionen hinzugefügt. Ein Paket mit auch nur EINER davon deklariert 1.30:

- `combat.health` darf eine Wundleiste statt eines Pools benennen. Dann bestimmt `combat.damageKinds` die Markierung je Schadenstyp: `default`, optional `byType` und `marks`. `per-blow` markiert bei einem Treffer ein Kästchen, `per-point` zählt Schadenspunkte als Gesundheitsstufen. `damageKinds` ist bei Wundleisten erforderlich und bei Pools verboten.
- `resolution.spend`, nur für `dice-pool`: der Pool, aus dem ein Spieler für eine Probe bezahlen darf, die Kosten je Zahlung, ob sie `successes` oder `dice` gewährt, sowie `perCheck` als Grenze pro Wurf.
- `mechanics.check` an einem Katalogeintrag: Wirkung einer vom Charakter GEWÄHLTEN Fähigkeit auf eine Probe, als `reroll` mit `upTo` und `once` oder `until`, `dice`, `successes` oder `threshold`. Ebenfalls nur für Pools.

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Die Länge der Wundleiste folgt ihren Stufen: `min` ist 0 und `max` gleich `levels.length`. Abweichende Dateien werden abgelehnt, nicht still korrigiert. Eine mit `resolution.penaltyFrom` benannte Leiste muss eine Wundleiste sein; gewöhnliche Leisten haben keinen Abzug.

Die Versionsdeklaration ist aus demselben Grund wie bei 1.20 bis 1.28 erforderlich: Eine Engine ohne Unterstützung für `levels`, `kinds`, `penaltyFrom`, `damageKinds`, `resolution.spend` oder `mechanics.check` lehnt die ganze Regelsatzdatei ab. Die Installation liest deshalb die verifizierten Bytes von `ruleset.json` und verweigert das Paket bei älterer Deklaration. Unverändert bleiben Regelsätze mit Zahlenleisten, Gesundheitspool und ohne Ausgaben für Proben.

### Capability API 1.29: Möglichkeiten eines Kampfzuges im Regelsatz

Fünf optionale Ergänzungen für `combat` und die im Kampf gelesenen Katalogeinträge:

- Ein Treffer kann bis zu drei WEITERE Schadensanteile tragen. `mechanics.plus` am Katalogeintrag und `damage.plus` an einer Kreaturenaktion verwenden jeweils `{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }`. Jeder Anteil wird separat gewürfelt und typisiert, bei kritischen Treffern separat verdoppelt und durch einen eigenen Rettungswurf geprüft. Für den gesamten Treffer gibt es trotzdem nur eine Konzentrationsprüfung und eine Prüfung auf Kampfunfähigkeit.
- `combat.attacks[].strikes` ist eine Wertreferenz, die angibt, wie viele Angriffe ein Charakter erhält, wenn er das Budget dieser Liste einmal ausgibt. Übrige Angriffe bleiben bis zum Zugende verfügbar; solange welche übrig sind, kostet jede Zeile dieser Liste kein Budget.
- `mechanics.free` kostet kein Budget, `mechanics.gives` gibt nur für diesen Zug Budget zurück, höchstens bis zum Maximum des jeweiligen Budgets, und `mechanics.standard` erlaubt benannte Standardaktionen mit einem anderen Budget. Ein `utility`-Eintrag mit `gives` oder `standard` wird angeboten statt ausgelassen.
- Die neue Eintragsart `rider` und die eigenen `riders` einer Kreatur fügen beim ersten passenden Treffer eines Zuges oder einer Runde zusätzlichen Schaden hinzu. Sie wirken automatisch und erscheinen nie im Menü.
- Die geschlossene Liste der Zustandseffekte erhält `own-saves-advantage`, `own-saves-disadvantage`, `resist-all`, `cannot-target-source` und `cannot-approach-source`. Ein Zustand kann seine Rettungswürfe mit `saves` einschränken, nur bei Sichtkontakt zur Quelle gelten (`whileSourceInSight`) oder bei deren Ausfall enden (`endsWhenSourceDown`).

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Die Versionsdeklaration ist aus demselben Grund wie bei 1.20 bis 1.28 erforderlich: Unbekannte Schlüssel lassen die ganze Regelsatz- oder Katalogdatei scheitern. Die Installation prüft deshalb die verifizierten Bytes von `ruleset.json` und jeder deklarierten Datei `catalogs/<id>.json` und lehnt sie unter älterer Deklaration ab. Keine Berechtigung und keine Änderung für Regelsätze ohne diese Felder.

### Capability API 1.28: Regelsatzkampf auf einem Spielfeld

Der `combat`-Block kann über `distance: { label, perCell }` den Wert eines Feldes in seiner eigenen Entfernungseinheit festlegen. Erst dadurch wird ein Kampf räumlich positionierbar. Dazu bestimmt `ranged` die Nachteile eines Schusses über normale Entfernung oder mit Gegner im Nachbarfeld. `cover` ergänzt die Verteidigung hinter Deckung. `opportunity` nennt das Budget für einen Angriff auf jemanden, der sich entfernt. Eine Angriffsliste kann `reach` und `range` je Zeile aus einer Spalte oder gemeinsam für alle Zeilen vorgeben. Die `range` einer Kreaturenaktion darf statt einer Zahl auch `{ "normal": 30, "long": 120 }` sein.

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

`ranged`, `cover`, `opportunity` oder Waffenreichweiten OHNE `distance` werden beim Import abgelehnt; ohne Maßeinheit je Feld wären sie bedeutungslos. Das Brett verwendet Generator, Gelände und Aufstellung des vorhandenen Tactical-Stils. Diese Version ergänzt weder ein zweites Spielfeldmodell noch eine Berechtigung.

Die Versionsdeklaration ist aus demselben Grund wie bei 1.20 bis 1.27 erforderlich: Unbekannte Schlüssel lassen die ganze Regelsatzdatei oder den Katalog mit einer Kreatur und zweiteiliger Reichweite scheitern. Die Installation prüft die verifizierten Bytes von `ruleset.json` und jeder deklarierten Datei `catalogs/<id>.json` und lehnt sie unter älterer Deklaration ab. Ohne Entfernungsangaben ändert sich nichts.

### Capability API 1.27: Bestiarien für Regelsätze

Ein Regelsatzkatalog kann `"holds": "creatures"` deklarieren und statt Bogenzeilen Werteblöcke von Kreaturen enthalten. Eine Kreatur wird mit den Zahlen beschrieben, die der Block `combat` bereits deklariert: Gesundheit, die eine Zahl oder zu Kampfbeginn geworfene Würfel sein kann, eine Verteidigung, ein Initiativemodifikator, Attributswerte und Rettungswurfmodifikatoren unter den eigenen IDs des Bogens, Schadenstypen, denen sie widersteht, die ihr stärker schaden oder die sie ignoriert, die Zustände, gegen die sie immun ist, ihre Gefahrenstufe, Merkmale, die der Game Master sieht, und Aktionen, die treffen, einen Rettungswurf erzwingen, einen Zustand anwenden, auf eine bestimmte Zahl von Anwendungen begrenzt sein, sich durch einen Aufladewurf erneuern, für ein Budget eine Folge anderer Aktionen des Blocks auflösen oder mit den eigenen Signaturpunkten der Kreatur bezahlt werden können.

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

Ein Katalog mit Kreaturen deklariert kein `feeds` und wird in der Auswahl des Bogeneditors nie angeboten: Er wird im Kampf gelesen, nicht von Charakterbögen. Der Kampf, der ihn liest, ist der Stil `ruleset` des Kampfdirektors, der keine eigene Capability-API-Stufe braucht: Er verwendet den `combat`-Block und das Bestiarium, die ein installierter Regelsatz bereits mitbringt.

Die Versionsdeklaration ist erforderlich, aus demselben Grund wie bei 1.20 bis 1.26: Eine Engine, die `holds` oder das `creature` eines Eintrags nicht lesen kann, lehnt die ganze Regelsatzdatei oder die Katalogdatei, die es enthält, ab. Deshalb liest die Installation die verifizierten Bytes von `ruleset.json` und von jedem deklarierten `catalogs/<id>.json` und lehnt beide unter einer älteren Deklaration ab. Keine Berechtigung, und keine Änderung für einen Regelsatz ohne Bestiarium.

<a id="capability-api-126-ruleset-combat"></a>

### Capability API 1.26: Regelsatzkampf

Ein Regelsatz kann einen optionalen Block `combat` auf oberster Ebene mitbringen, der festlegt, wie ein Kampf mit seinen eigenen Zahlen AUFGELÖST wird: was gegen was gewürfelt wird, das Aktionsbudget, welche Bogenlisten Angriffe und welche Fähigkeiten sind, was seine Zustände bewirken, Konzentration, was mit einem Charakter bei null geschieht, welche Schadenstypen es gibt und aus welcher Skala ein Gegner gewählt wird. Mit derselben Version kann `mechanics` eines Katalogeintrags angeben, wie viele Ziele er nimmt, dass er immer trifft, welche Zustände er anwendet, welche temporären Punkte er gewährt, wie er mit dem Bogen wächst und welches Budget er verbraucht.

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Ein Spiel mit einem Regelsatz, der `combat` deklariert, trägt seine Kämpfe bei eingeschaltetem Kampfdirektor nach diesem Block auf dem Kampfbildschirm aus. Ein Regelsatz ohne ihn kämpft wie bisher, über seinen `battle`-Block oder die Wahl des Spielers zwischen Classic und Tactical.

Die Versionsdeklaration ist erforderlich, aus demselben Grund wie bei 1.20 bis 1.25: Eine Engine, die `combat` oder die neuen `mechanics`-Schlüssel nicht lesen kann, lehnt die ganze Regelsatzdatei oder die Katalogdatei, die sie enthält, ab. Deshalb liest die Installation die verifizierten Bytes von `ruleset.json` und von jedem deklarierten `catalogs/<id>.json` und lehnt beide unter einer älteren Deklaration ab. Keine Berechtigung, und keine Änderung für einen Regelsatz ohne beides.

### Capability API 1.25: Ebenen eines Regelsatzes und Welthinweise

Ein Regelsatz kann ein optionales Array `layers` auf oberster Ebene deklarieren: benannte Varianten seiner selbst (Low magic, Hard winter), die ein Spieler beim Anlegen eines Spiels einschaltet und die für dessen gesamte Lebensdauer in der Bindung dieses Spiels festgeschrieben werden. Mit derselben Version erhält der Basisblock `gm` eine optionale Zeichenfolge `worldGuidance`, die die Weltgenerierung einmal bei der Einrichtung liest, damit das Setting zu den Regeln passt, nach denen die Gruppe spielt.

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Für eine Ebene sind nur bestimmte Effekte erlaubt. Jeder davon entfernt Optionen oder ergänzt Text: Hinweise nach den eigenen Hinweisen des Regelsatzes, aus einem Enum-Feld entfernte Werte, eine Schwierigkeitsskala, die durch eine desselben Auflösungstyps ersetzt wird, und Katalogeinträge, die in der Auswahl des Bogeneditors ausgeblendet werden. Ab 1.64 kann eine Ebene auch Münzen aus den Währungen des Regelsatzes entfernen, ab 1.813 außerdem Verkäufer und Waren vom Markt nehmen und Beutetabellen ersetzen. Hinzugefügt wird nichts, sodass ein Charakterbogen lesbar bleibt, welche Ebenen ein Spiel auch gewählt hat, und eine Ebene bringt weder Paketcode noch einen zusätzlichen Modellaufruf mit. Nur die eigene Datei des Regelsatzes kann Ebenen deklarieren.

Die Versionsdeklaration ist erforderlich, aus demselben Grund wie bei 1.20 bis 1.24: Eine Engine, die `layers` oder `gm.worldGuidance` nicht kennt, lehnt die ganze Regelsatzdatei ab. Deshalb liest die Installation die verifizierten Bytes von `ruleset.json` und lehnt beides unter einer älteren Deklaration ab. Keine Berechtigung, und keine Änderung für einen Regelsatz ohne beides.

### Capability API 1.24: der Auflösungstyp Würfelpool

Die `resolution` eines Regelsatzes kann `"kind": "dice-pool"` statt `"dice-sum"` deklarieren. Die Probe wirft dann die eigene Würfelanzahl des Charakterbogens und zählt die Würfel, die eine Schwelle erreichen, optional mit doppelt zählenden, explodierenden und aufhebenden Seiten, Patzern, außergewöhnlichen Erfolgen und einem Bereich situativer Würfel, die der Game Master für eine Probe hinzufügen oder wegnehmen darf.

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Das Bogenformat bleibt unverändert: Was `dice-sum` zum Wurf addiert, ist hier die Zahl der Würfel. Der Typ bringt also kein neues Bogenvokabular, keinen Editor-Slot und keinen Paketcode mit.

Die Versionsdeklaration ist erforderlich, aus demselben Grund wie bei 1.20 bis 1.23: Eine Engine, die nur `dice-sum` kennt, lehnt die ganze Regelsatzdatei ab. Deshalb liest die Installation die verifizierten Bytes von `ruleset.json` und lehnt eine `dice-pool`-Auflösung unter einer älteren Deklaration ab. Keine Berechtigung, und keine Änderung für einen Regelsatz, der seine Würfel summiert.

### Capability API 1.23: skalierte Katalogwerte

Die Zeile eines Katalogeintrags kann eine optionale Map `scaled` tragen: bis zu vier der eigenen Zahlenspalten dieser Zeile, deren Wert der Regelsatz berechnet, statt dass der Spieler ihn eingibt. Jede davon ist eine gewöhnliche Wertreferenz mit optionaler Stufentabelle, sodass eine Klassenressource einer Stufe und die Anwendungen eines Merkmals einem Attributswert folgen können, ohne dass das Format um neue Rechenarten erweitert werden muss.

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

Der Wert wird beim Bearbeiten des Bogens berechnet und nie beim Lesen, sodass der Live-Zustand, der Prompt-Block des Game Masters und die Kampfbrücke weiterhin die gespeicherte Zahl lesen.

Eine skalierte Zeile kann inline in `ruleset.json` oder in einem Asset `catalogs/<id>.json` stehen. Das Manifest deklariert beide Dateien als Assets, kann aber die Schlüssel darin nicht zeigen. Deshalb liest die Installation die verifizierten Bytes beider Dateien und lehnt einen Schlüssel `scaled` unter einer Deklaration älter als 1.23 ab, genau wie `catalogs` unter 1.21 und `battle` unter 1.22. Das strenge Schema einer älteren Engine würde die Datei, die ihn enthält, ohnehin ablehnen. Keine Berechtigung, und keine Änderung für einen Regelsatz, dessen Kataloge keine `scaled`-Werte enthalten.

Mit derselben Version kommt der Befehl `[sheet: op="use" name="..."]`, der die `mechanics.cost` eines Katalogeintrags bezahlt und dazu eine Anwendung jedes Zeilenpools, den dieser Eintrag angelegt hat. Er braucht keine Deklaration: Er liest Kataloge, die die Engine bereits bereitstellt.

### Capability API 1.22: der battle-Block

Ein Regelsatz kann einen optionalen Block `battle` mitbringen, mit dem ein Kampf die Zahlen des Charakterbogens nutzen kann: den laufenden Pool, der die Trefferpunkte bildet, einen optionalen Pool, der zu MP wird, die Pools, die zu Zauberplätzen werden, und die Bogenlisten, deren im Katalog markierte Zeilen zu den eigenen `CombatSkill`s der Engine werden. Endet der Kampf, werden die verbrauchten Trefferpunkte, Energie und Plätze über dieselben Bogenoperationen zurückgeschrieben, die auch die Schaltflächen des Spielers nutzen.

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Das ist kein Kampfadapter. Die Schadensberechnung bleibt die der Engine, und `attackRoll`, `save`, `concentration` und `perCostStep` an einem Katalogeintrag werden von diesem Block nicht verwendet: Eine regelgetreue Auflösung ist Aufgabe des Blocks `combat` im Regelsatz ([Capability API 1.26](#capability-api-126-ruleset-combat)). `coverage.combat` behält seine eigene Bedeutung, und die Brücke liest es nie.

Der Block steht in `ruleset.json`, das das Manifest nicht zeigen kann. Deshalb liest die Installation die verifizierten Bytes und lehnt einen Schlüssel `battle` unter einer Deklaration älter als 1.22 ab, genau wie `catalogs` unter 1.21. Das strenge Schema einer älteren Engine würde die ganze Regelsatzdatei ohnehin ablehnen. Keine Berechtigung, und keine Änderung für einen Regelsatz ohne `battle`-Block.

### Capability API 1.21: Regelsatzkataloge

Ein Regelsatz kann **Kataloge** mitliefern: benannte Sammlungen fertiger Einträge (Zauber, Klassenmerkmale, Ausrüstung), die der Bogeneditor in einer Auswahl anbietet, damit ein Spieler eine Liste nicht Zeile für Zeile abtippen muss. Der Kopf steht in `ruleset.json` unter `catalogs`; die Einträge stehen entweder inline in diesem Kopf oder in einem eigenen reservierten Asset, eine Datei pro Katalog:

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json` ist eine reservierte Asset-Familie: Der Dateiname ist die eigene ID des Katalogs, sodass die Engine die Datei allein anhand des Regelsatzes findet und kein Katalog die Datei eines anderen benennen kann. Ein Katalog-Asset wird wie jedes andere deklarierte Asset in `files[]` per Hash festgeschrieben, wird immer nur neben dem `ruleset.json` ausgeliefert, das es deklariert, und wird bei einer deklarierten Größe über 2 MB abgelehnt, bevor es gelesen wird (1 MB vor Capability API 1.340; ein Paket mit einer Katalogdatei über 1 MB deklariert 1.340). Sein Inhalt durchläuft dieselben Prüfungen wie die Inline-Einträge, gegen denselben Bogen, sodass ein Katalog nie eine Zeile schreiben kann, die der Bogen nicht aufnehmen könnte. Bis zu 12 Kataloge pro Regelsatz und 2.000 Einträge pro Katalog.

Der Client lädt einen Katalog erst, wenn sich eine Auswahl öffnet, über `GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`. Die Liste der installierten Regelsätze enthält nie Inline-Einträge, nur eine Anzahl, weil sie bei jedem Öffnen eines Bogeneditors gelesen wird. Katalogtext erreicht nie einen Prompt: Der Game Master sieht weiterhin nur, was `gm.sheetSummary` nennt, Kataloge kosten also keine Tokens.

Wie bei 1.20 ist die Versionsdeklaration erforderlich. Die Installationsprüfung hat zwei Teile, weil Kataloge in der Regelsatzdatei liegen statt im Manifest. Die Deklaration eines Assets `catalogs/<id>.json` verlangt 1.21, und ein `ruleset.json` mit einem Schlüssel `catalogs` wird bei der Installation abgelehnt, wenn das Manifest weniger deklariert, weil das strenge Schema einer älteren Engine die ganze Regelsatzdatei ohnehin ablehnen würde. Wie zuvor keine Berechtigung.

### Capability API 1.20: Game-Mode-Regelsätze

Ein Regelsatz sind die Regeln eines Spiels als validierte Daten: ein Auflösungstyp, den die Engine bereits umsetzt, ein Charakterbogen, der aus einer geschlossenen Menge von Grundbausteinen deklariert wird, Rasten und Hinweise für den Prompt des Game Masters. Ein Paket liefert ihn als Asset mit dem reservierten Dateinamen `ruleset.json` aus, das genau wie `gm-verbs.json` per Konvention erkannt wird: aufgeführt in `contributions.assets.paths` und per Hash in `files[]` festgeschrieben.

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

Das Beispiel zeigt nur die Schlüssel, die für einen Regelsatz wichtig sind; die üblichen Manifestfelder (`name`, `version`, `description`, `engine`, `builtAgainst`) sind weiterhin Pflicht.

Ein Regelsatz-Paket braucht keine Berechtigung, keinen Server- oder Client-Einstiegspunkt und keinen Agenten. Typ und Asset gehören zusammen: Ein Paket vom Typ `ruleset` muss `ruleset.json` aufführen, und ein Paket, das `ruleset.json` aufführt, muss den Typ deklarieren, damit ein Regelsatz nicht unter einem anderen Typ hineingelangt. Nichts in der Datei wird ausgeführt: Es gibt keine Ausdruckszeichenfolgen, und eine Mechanik, die kein Auflösungstyp ausdrückt, ist eine Engine-Änderung, die einen Typ hinzufügt, nichts, was ein Regelsatz tun kann. Das Format ist in der Anleitung für Autoren dokumentiert, [`writing-rulesets.md`](../extending/writing-rulesets.md), und der Code, der es liest, unter [Architektur von Game mode](game-mode-architecture.md).

Die Versionsdeklaration ist erforderlich. Ein Regelsatz-Paket bewirkt auf einer Engine, die es nicht lesen kann, nichts. Deshalb muss ein Manifest, das `ruleset.json` aufführt, Capability API 1.20 deklarieren, und eine ältere Engine verweigert die Installation sauber.

Die Engine lehnt das Asset bei einer deklarierten Größe über 512 KB ab, bevor sie es liest (256 KB vor Capability API 1.340; ein Paket, dessen Regelsatz größer als 256 KB ist, deklariert 1.340), prüft es erneut gegen den Hash der Installation und validiert es mit dem strengen gemeinsamen Schema (`packages/shared/src/schemas/ruleset.schema.ts`). Eine Datei, die sie nicht nutzen kann, wird mit einer Log-Zeile verworfen, die das Paket und die ersten `path: message`-Probleme nennt. Deklarieren zwei Pakete dieselbe Regelsatz-ID, gilt das erste in der Reihenfolge der Paket-IDs, und das andere wird mit einer Log-Zeile verworfen. `engine-legacy` und `traditional` sind IDs der Engine, die keine Datei beanspruchen darf.

Ein Spiel bindet seinen Regelsatz einmal, beim Anlegen, als `chat.metadata.gameRuleset`. Ohne Bindung gelten wie bisher die eigenen Regeln der Engine. Eine Bindung, die die Installation nicht einhalten kann (das Paket ist weg, oder die installierte Definition ist älter als die gebundene Version), wird als nicht verfügbar gemeldet und nie als anderer Regelsatz umgedeutet. Die Bindung wird über die Regelsatz-ID und das Paket abgeglichen, das sie geliefert hat, sodass ein anderes Paket, das dieselbe ID beansprucht, kein bestehendes Spiel übernimmt.

### Capability API 1.73: die Avatar-Agenten

Die Engine hostet die beiden Avatar-Agenten `2d-avatars` (PNGTuber-Sprites und Mesh-Avatare) und `3d-avatars` (VRM-Modelle). Ihre Pakete bleiben schlank: je eine Agent-Definition, Standard-Prompts, Sprachdateien und der Katalogeintrag. Alles andere gehört der Engine: der Speicher pro Besitzer unter `DATA_DIR/avatar-models/`, der Import, die verzögert geladenen Renderer, die Einrichtung auf der Agent-Editor-Seite jedes Agenten, der Stream-Director, der Ausdrucks-Klassifikator und die Generierungsrouten. Der gemeinsame Vertrag ist `packages/shared/src/types/avatars.ts` (seine Schemas liegen in `schemas/avatars.schema.ts`), die Client-Hälfte ist `packages/client/src/features/avatars/contract.ts`. Die Nutzeranleitung ist [`docs/agents/avatars.md`](../agents/avatars.md).

Es gibt kein neues Manifestfeld. Ein Avatar-Paket deklariert Schemaversion 2 und Capability API 1.73. Eine Engine ohne diese Oberflächen verweigert deshalb die Installation, statt einen Agenten aufzulisten, der nichts anzeigt. Beide Pakete sind im offiziellen Katalog. Die Generierungs-Prompts des 2D-Agenten werden als Prompt-Vorlagensammlung `avatarGenerationTemplates` in seinen `defaultSettings` ausgeliefert, mit den IDs in `AVATAR_PROMPT_TEMPLATE_IDS`; der Agent-Editor führt sie zusammen und setzt sie zurück wie jede andere eingebaute Vorlagensammlung.

### Capability API 1.72: das Kartenpaket einer Experience

Ein `game-surface`-Paket, das über den Game-Assistenten eingerichtet wird (`gameSurface.setup`, 1.18), kann mit Schemaversion 2 und Capability API 1.72 ein Kartenpaket mitliefern: ein eigenes Setting-Kit, fertige Welten, die mit diesem Kit gebaut sind, und ein eigenes Tile-Pack. Jedes davon ist die Austauschdatei, die Game mode und Pixelforge bereits lesen und schreiben (eine `.worldkit.json`, `.world.json`-Dateien und eine `.tilepack.json`), und jedes ist zugleich ein deklariertes Asset, das per Hash festgeschrieben ist.

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds` (höchstens 32) und `tiles` sind optional. Eine Weltdatei kann das Story-Skript ihrer Welt enthalten, das als Teil der Karte mitgeliefert wird. Eine Weltdatei der Version 2 enthält außerdem den `snapshot` der Welt, also die Welt, wie sie erstellt wurde: Eine Engine, deren Weltgenerator sich seitdem geändert hat, liest die Welt daraus, genau so, wie sie erstellt wurde. So funktioniert ein Paket auch über Engine-Updates hinweg. Schreib die Dateien über **Herunterladen** eines Spiels oder einer Welt aus der Weltbibliothek (oder über `GET /api/game/:chatId/world/file`); diese Dateien enthalten den Snapshot. Eine Paketdatei darf höchstens 8 MB groß sein, die größte Austauschdatei, die die Engine liest (ein Tile-Pack behält seine eigenen, kleineren Grenzen). Eine Welt mit größerer Datei (etwa durch den Snapshot einer sehr großen Welt) lässt sich daher nicht in einem Paket ausliefern. Eine Welt, deren Story ein `intro` festlegt, braucht Capability API 1.339 (siehe [Die Intro-Nachricht](writing-story-scripts.md#the-intro-message)). `tiles` kann ein Bild-Tile-Pack sein (Tile-Pack-Version 2: PNG-Sheets auf einem Raster aus Zellen, mit Sprites über mehrere Zellen), das Capability API 1.80 braucht; die Engine dekodiert und prüft seine Sheets einmal pro Paketversion. Ist die Experience eingeschaltet, ist ein neues Spiel fest an das Kit des Pakets gebunden; liefert das Paket Welten mit, wählt der Spieler eine davon (samt Story-Skript) und erstellt keine andere. Wird die Experience ausgeschaltet, gelten wieder die eigenen Entscheidungen des Spielers. `POST /api/game/create` setzt dieselbe Bindung für ein Spiel durch. Das Spiel behält wie jedes Spiel sein Kit und seine Welt. Es läuft also weiter, wenn das Paket entfernt wird, und zeichnet seine Oberwelt und Städte mit den Tiles des Pakets, solange das Paket installiert ist.

Die Engine liest die Dateien über den verifizierten Asset-Weg (deklarierte Größe jeweils höchstens 8 MB, Hash erneut geprüft) und prüft sie so, wie sie Austauschdateien prüft. Ein Paket wird als Ganzes abgelehnt, mit Angabe des Grunds, wenn sich eine Datei nicht lesen lässt, wenn eine Welt mit einem anderen Kit erstellt wurde oder nicht dazu passt oder wenn ihre Bytes nicht die installierten sind; die Experience kann dann kein Spiel starten. Ein Regelsatz ist nie Teil eines Kartenpakets: Eine Experience, die eigene Regeln braucht, liefert ein separates Regelsatz-Paket mit.

#### Capability API 1.344: Kreaturenpakete

`mapPack.creatures` listet bis zu 8 `.creaturepack.json`-Dateien auf (jeweils ein deklariertes Asset, gelesen und geprüft wie ein Kreaturenpaket in der Bibliothek). In einem Spiel der Experience verwendet jeder Kampf die Grafik einer Kreatur zuerst aus diesen Paketen in ihrer Reihenfolge und danach aus dem in der Bibliothek ausgewählten Kreaturenpaket.

#### Capability API 1.345: Musik

Die Assets eines Pakets dürfen ab 1.345 Audiodateien sein: `.ogg`, `.mp3` oder `.wav`, jeweils höchstens 16 MB. `mapPack.music` benennt die Titel der Experience und wann sie abgespielt werden:

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

Jeder Titel ist zugleich ein deklariertes Asset, und jede genannte Titel-ID gehört zu `tracks`. Ein Ort in `places` ist über seine ID ein Ort einer der Welten des Pakets. Außerhalb eines Kampfes spielt das Spiel den Titel des Ortes, andernfalls den des nächstgelegenen übergeordneten Ortes mit eigenem Titel, andernfalls `default`; in einem Kampf `combat`. Die `music`-Aktion einer Story (siehe [Story-Skripte für Game mode schreiben](writing-story-scripts.md)) spielt einen Titel mit Vorrang vor allen diesen ab, bis sie die Wiedergabe wieder freigibt. Ohne eine dieser Vorgaben spielt die eigene Musik der Engine. Ein Spieler, der eine eigene Musikquelle gewählt hat (Music DJ, Spotify), hört stattdessen diese: Seine Wahl hat immer Vorrang.

#### Capability API 1.346: Personen

`mapPack.people` ist eine `.people.json`-Datei (ein deklariertes Asset), die den benannten Personen der Welten des Pakets Bilder und Details hinzufügt. Die Personen stammen aus der Welt selbst, generiert und benannt oder von Hand über ihre Änderungen hinzugefügt (Pixelforge oder der Tab **Welt**). Sie stehen also wie alle anderen an ihren Orten; die Datei sagt, wer sie sind:

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person` ist die Personen-ID einer der Welten des Pakets (`<place id>-<n>` oder `-e<n>` für eine von Hand hinzugefügte Person), und diese Person muss dort einen Namen haben.
- `portrait` und `expressions` (`neutral`, `happy`, `sad` und die anderen Gesichtsausdrücke der Erzählung) sind Bilder aus den Assets des Pakets. Das Porträt erscheint im Journal, sobald die Person im Spiel angetroffen wird; ihre Ausdrücke werden für ihre gesprochenen Zeilen verwendet.
- `sprite` ist ein Charakter aus den eigenen (Bild-)Tiles des Pakets, den die Person beim Gehen auf Stadt- und Ortskarten anstelle eines automatisch ausgewählten Sprites verwendet.
- `description`, `voice` und `lore` werden zu einem Lorebook, das mit jedem neuen Spiel der Experience angelegt wird (mit dem Titel „_Name der Experience_: people“) und ab dem ersten Zug aktiv ist: ein Eintrag pro Person, durch ihren Namen eingebracht, einer pro `lore`-Eintrag über dessen eigene Schlüsselwörter und einer pro Eintrag der eigenen `lore` der Datei.

#### Capability API 1.347: Begleiter

Eine Person kann ein Begleiter sein: jemand, den die Gruppe aufnehmen kann, damit eine Gruppe auch ohne Heilung, Aufklärung oder Licht im Dunkeln das tun kann, was die Story verlangt.

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets` enthält für jeden Regelsatz, in dessen Spiel der Begleiter eintreten kann, einen Bogen unter der Regelsatz-ID. `v` ist die Bogenversion des Regelsatzes, für die die Aufbauten geschrieben wurden (ältere werden wie gespeicherte Bögen migriert).
- `level` benennt die Bogenfelder, die zusammengezählt die Charakterstufe in diesem Regelsatz ergeben (ein Mehrklassenbogen hat eines pro Klasse). Die Stufenfelder jedes Aufbaus müssen zusammen sein `at` ergeben, und die Aufbauten müssen in aufsteigender Reihenfolge stehen.
- Ein Begleiter tritt mit dem Aufbau für die höchste erreichte Gruppenstufe bei (mit dem niedrigsten, solange die Gruppe unter allen liegt). Nach jedem Zug steigt er zu einem höheren Aufbau auf, sobald die Gruppe ihn erreicht. Ein Bogen, den der Spieler über seinen Aufbau hinaus angehoben hat, bleibt unverändert, und eine Stufe wird nie gesenkt. Gesundheit, Pools und Zustände bleiben vom Aufbau getrennt und werden deshalb bei einem Aufstieg bewahrt. Liefere einen Aufbau für jede Stufe mit, auf der der Begleiter spielbar sein soll.
- Die Story nimmt sie mit den Aktionen `recruit` und `dismiss` auf und entlässt sie. Der Game Master erfährt, wer die Begleiter sind, wo sie sind und was sie mitbringen. Er darf nur sie aufnehmen (ein `[party_change]`, das jemand anderen nennt, wird abgelehnt); eigene Bibliothekscharaktere des Spielers dürfen weiterhin beitreten.
- Ein Begleiter tritt wie jeder Rekrut bei: Er steht in der Gruppenliste, bringt seine Karte und seinen Bogen mit und kämpft im taktischen Kampf. In einem Spiel mit einem Regelsatz, für den er keinen Bogen hat, tritt er mit einem leeren bei.

Eine Personendatei mit Begleitern braucht 1.347; ohne Begleiter 1.346. Eine Story, die jemanden rekrutiert oder entlässt, braucht 1.347, und jede darin genannte Person muss ein Begleiter in der Personendatei des Pakets sein.

#### Capability API 1.350: ein Paket vor dem Export prüfen

Eine Autoren-App (Pixelforge) kann die Engine ein ganzes Kartenpaket vor dem Paketexport genau so prüfen lassen, wie ein installiertes gelesen wird, ohne es zu installieren:

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files` enthält jede vom Block benannte JSON-Datei (Kit, Welten, Tiles, Kreaturenpakete, Personen) in geparster Form; `assets` listet die übrigen Assets des Pakets (Bilder, Audio) nach Pfad und Größe auf. Die Antwort ist `{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }`: `minor` ist die Minor-Version der Capability API (1.`minor`), die das Paket braucht. `issues` benennt jedes Problem über den Schlüssel des Blocks (`mapPack.music.default`) oder die Datei, in der es liegt. Alle eigenen Regeln des Manifests (deklarierte Assets, Titel-IDs, Audiogrößen) werden gemeldet; die Dateiprüfungen stoppen wie bei einer Installation beim ersten Problem.

#### Capability API 1.351: festgehaltene Jahreszeiten

Die Story einer Welt kann Orte unabhängig vom Datum in einer Jahreszeit festhalten (`seasons` und die Aktion `season`: siehe [Story-Skripte schreiben](writing-story-scripts.md#seasons)), und die Schlachtfelder einer Welt können mit Jahreszeiten bemalt werden (`seasons`-Zeilen und `seasonKeys`). Ein Kartenpaket mit einem von beiden braucht 1.351. Die Oberwelt gibt diese festgelegten Jahreszeiten als `seasons` (Orts-ID zu Jahreszeit, `*` für die ganze Welt) über `GET /api/game/:chatId/overworld` zurück; ein erstelltes Schlachtfeld führt die Anfangsjahreszeiten seiner Tiles als `seasons`, mit Schlüsseln im Format `"x,y"`.

<a id="capability-api-1355-ruleset-overlays"></a>

#### Capability API 1.355: Regelsatz-Overlays

Das Kartenpaket einer Experience darf die Regelsätze ihrer Spiele ergänzen, solange die Experience eingeschaltet ist: mit eigenen Kreaturen, Zuständen und Gegenständen, die nicht zum Lieferumfang des Regelsatz-Pakets gehören.

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

Jede `.overlay.json` (wie die anderen Dateien des Pakets als Asset deklariert) gilt über dessen ID für einen Regelsatz. Ein aus einer Datei (`local/<id>`) oder einem Repository (`<owner>/<id>`) importierter Regelsatz spielt das Overlay für seine reine ID, sofern das Paket nicht auch seine genaue ID nennt:

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags` ergänzen `combat.creatureTypes.tags` des Regelsatzes, `conditions` sein `combat.conditions`, `sheetConditions` sein `sheet.live.conditions`, `creatures` seinen Katalog `creatures` und jede Liste aus `catalogs` den Katalog dieser ID. Ein Spiel dieses Regelsatzes mit eingeschalteter Experience spielt mit dem vollständig zusammengeführten Regelsatz (Story-Kämpfe, `give`, eigene Verwendungen des Game Master), und der zusammengeführte Regelsatz wird noch einmal als Ganzes validiert: Ein Overlay, dessen Einträge nicht hineinpassen oder das eine vorhandene ID wiederverwendet, wird vollständig weggelassen, und das Spiel spielt den unveränderten Regelsatz. `POST /api/game/experience/check` führt jedes Overlay mit seinem installierten Regelsatz zusammen und meldet, was nicht passt.

Ab Capability API 1.367 darf ein Overlay auch Bogenleisten ergänzen: `"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`, im Format von `sheet.live.tracks` des Regelsatzes und als Ergänzung dazu. Eine vom Overlay deklarierte Leiste erscheint auf dem Bogen, wird durch Bogenbefehle geändert und kann durch Held Ground einer Story oder die Lichtregel eines Spielfelds markiert werden. Ein Paket mit einem Overlay, das Leisten ergänzt, braucht 1.367.

#### Capability API 1.357: Dungeon-Grafiken und Beschreibungen handgefertigter Karten für den Game Master

Von Hand erstellte Karten einer Experience können deren eigene Dungeon-Grafiken nutzen, nicht nur die Höhlen-, Krypten-, Tempel- und Stations-Sets der Bibliothek. Die Experience kann sie dem Game Master außerdem mit eigenen Formulierungen beschreiben.

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

Jedes ist ein Bild-Tile-Pack (`tilePackVersion` 2), angeordnet als Dungeon-Set: `dn_floor`, `dn_wall`, `dn_liquid`, `dn_prop0` bis `dn_prop7` (`dn_liquid` darf wie bei einem Bibliotheks-Set Randstücke haben). Mindestens `dn_floor` und `dn_wall` müssen gezeichnet werden; der Rest fällt auf einfache Farben zurück. Eine handgefertigte Karte (`edits.maps`), deren `pack` eine ihrer IDs ist, wird damit gezeichnet, mit Vorrang vor jedem Bibliothekspaket dieser ID. Keine zwei dürfen dieselbe ID haben.

Eine handgefertigte Karte darf auch eigene Worte für den Game Master enthalten:

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props` enthält einen Eintrag pro Requisitenplatz, 0 bis 7 (`null` für einen Platz ohne Beschreibung). Der Game Master erhält dann folgende Beschreibung der Karte: „Ein von Hand erstellter Ort (stoppelige Erde, Wände aus stehendem Mais), mit einem Regenwassergraben darin; darin: eine Vogelscheuche (2), ein Schrein aus Maispuppen“, statt nur zu erfahren, dass sie von Hand erstellt wurde. Beides braucht eine Experience, die 1.357 deklariert.

<a id="capability-api-1359-items-that-cost-a-story-number"></a>

#### Capability API 1.359: Gegenstände, die eine Story-Zahl kosten

Ein Overlay darf Gegenstände benennen, deren Benutzung Punkte von einem der Story-Zahlen-Flags der Experience abzieht (oder dazuaddiert):

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item` ist ein einmal benanntes `catalog/entry` des zusammengeführten Regelsatzes (eigene Gegenstände des Overlays zählen mit). In einem Kampf wird die Benutzung dieses Gegenstands (des Bogengegenstands des handelnden Kämpfers) abgelehnt, solange das Flag einschließlich noch nicht aufgezeichneter Ausgaben unter `atLeast` liegt: „Jar of Someone Else's Death braucht 2 Debts Settled; die Gruppe hat 1.“ Eine vom Kampf angenommene Benutzung wird mit dem Spiel aufbewahrt. Der nächste Story-Zug zeichnet sie einmal auf (`spend="<id>"`, durch die Engine), innerhalb von `min` und `max` des Flags, und teilt dem Game Master die Kosten mit. Jedes Flag muss ein Zahlen-Flag einer der Storys des Pakets sein. Ein Kartenpaket mit `storyUses` braucht 1.359.

#### Capability API 1.360: Gruppen über sechs und Begleiter, die nie kämpfen

Die Varianten eines Story-Kampfes dürfen für Gruppen über sechs oder ohne Obergrenze gelten (`"party": { "min": 7 }`), und eine Story-Bedingung darf nach der Gruppengröße fragen (`{ "partySize": { "is": ">=", "value": 7 } }`; siehe [Story-Skripte schreiben](writing-story-scripts.md#conditions)).

Ein Begleiter der Personendatei darf niemals kämpfen:

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

Er reist mit der Gruppe und wird dem Game Master als niemals kämpfend mitgeteilt, zählt aber nicht zur Gruppengröße (für Kampfvarianten und `partySize`-Bedingungen) und wird nicht in ihre Kämpfe aufgenommen. Eine Personendatei mit einem solchen Begleiter braucht 1.360.

### Capability API 1.372: GM-Einrichtungswerte

`contributions.gameSurface.setup.defaults` legt fest, was die Auswahl der Experience im Game-Assistenten ausfüllt. Der Tab **Experience** von Pixelforge schreibt diese Werte. Jeder Schlüssel ist optional, und der Spieler darf weiterhin jeden Wert ändern:

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name`: höchstens 100 Zeichen.
- `genre` und `tone`: jeweils 1 bis 12 Namen, höchstens 60 Zeichen, keine Kommas. Zusammengefügt bleibt jede Liste innerhalb von 200 Zeichen.
- `difficulty`: `Casual`, `Normal`, `Hard` oder `Brutal`.
- `rating`: `sfw` oder `nsfw`.
- `combatStyle`: `classic`, `tactical` oder `narrated` (1.878).
- Textgrenzen: `setting` 4.000 Zeichen, `language` 100, `playerGoals` und `preferences` 2.000, `gameSpecialInstructions` 2.000, `artStylePrompt` 500.

`intro` ist die Intro-Nachricht des Game Master (1.339), mit denselben Regeln wie das `intro` eines Story-Skripts (siehe [Story-Skripte schreiben](writing-story-scripts.md#the-intro-message)). Es ist der einzige Wert, der gesperrt wird. Ein gesperrtes Intro wird im Assistenten schreibgeschützt angezeigt, und das Spiel beginnt damit, unabhängig davon, was die Einrichtung sendet. Das Spiel behält das Intro so, wie es bei Spielbeginn war (`chat.metadata.gameExperienceIntro`). Es hat Vorrang vor dem eigenen `intro` der Story. Ein Import einer Einrichtungsdatei behält seine eigenen Werte, und das Ausschalten der Experience lässt die ausgefüllten Werte unverändert.

### Capability API 1.373: Experience-Dateien

Eine Experience, die nur Bilder, Musik und Daten enthält, kann als einzelne `<id>.experience.json`-Datei statt als Paket-ZIP weitergegeben werden. Spieler importieren sie im Bereich Experiences des Game-Assistenten über **Experience-Datei importieren**; sie braucht keinen Agenten-Katalog.

Ihr Manifest hat `"kind": ["experience"]` und sonst nichts in `kind`, braucht `capabilityApi` 1.373 oder neuer und enthält keinen Code: `entrypoints` ist `{}`, `permissions` ist leer, es gibt weder `restartRequired` noch `prepareBeforeStart`, und `contributions.slots` ist genau `["game-surface"]`. Jede Datei in `files` ist `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.ogg`, `.mp3`, `.wav` oder `.json`. Das Paket zeichnet keine eigene Game-Oberfläche; die Experience wirkt über ihre `gameSurface`-Beiträge (Einrichtung, Karten, Welten, Kreaturenpakete, Musik).

Die Datei ist JSON mit ihren Schlüsseln in dieser Reihenfolge:

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest` ist das Paketmanifest wie oben, höchstens 1 MB groß, und steht vor jeder Datei.
- `files` ordnet jedem Pfad in `files` des Manifests seine Bytes in Standard-Base64 zu (Füllzeichen nur am Ende, keine Leerzeichen oder Zeilenumbrüche darin). Jede aufgeführte Datei erscheint genau einmal und nichts anderes.
- Pfade werden ohne Escape-Sequenzen geschrieben. Ein Pfad mit Anführungszeichen, Rückwärtsschrägstrich, Steuerzeichen oder einzelnem Surrogat wird deshalb abgelehnt.

Bevor etwas gesendet wird, liest der Assistent nur den Anfang der Datei bis zum Ende ihres Manifests und zeigt eine Prüfung an: Name, Version und Beschreibung, Importgröße, wie viel davon Bilder, Musik und Daten sind sowie **Importieren** und **Nicht importieren**. Der Import sendet die Datei an `POST /api/capability-packages/experience-file` (Inhaltstyp `application/vnd.marinara.experience+json`). Der Server liest sie während des Empfangs, schreibt jede Datei in einen temporären Ordner und prüft ihre Größe und `sha256` gegen das Manifest. Eine nicht passende, fehlende, zusätzliche oder abgeschnittene Datei oder eine ältere Version als die installierte wird abgelehnt, und nichts Geschriebenes wird behalten.

Der Inhalt jeder Datei muss dann zu ihrer Dateiendung passen. Bilder durchlaufen die Signaturprüfung für Charakterkartenimporte (`isAllowedImageBuffer`) und müssen den durch ihre Erweiterung benannten Typ haben; eine als `.png` benannte Seite oder SVG-Datei wird deshalb abgelehnt. Sie werden ohne Metadaten gespeichert: PNG behält nur die zum Zeichnen nötigen Chunks (kein `tEXt`, `zTXt`, `iTXt`, `eXIf` oder `iCCP`), JPEG entfernt seine APP-Segmente außer JFIF und Adobe sowie seine Kommentare (die EXIF-Ausrichtung bleibt also nicht erhalten), GIF entfernt Kommentare, Klartext- und Anwendungserweiterungen außer dem Wiederholungszähler, und WebP entfernt seine EXIF-, XMP- und ICC-Chunks. Musik muss wohlgeformtes Ogg Vorbis oder Opus sein (Prüfsumme jeder Seite geprüft; Kommentare und Coverbilder werden an Ort und Stelle geleert), MP3 (ID3- und APE-Tags entfernt) oder WAV (nur die Chunks `fmt `, `fact` und `data` behalten). Datendateien müssen UTF-8-JSON sein. Alles nach dem Ende eines Bildes oder Tons wird entfernt. Das installierte Manifest zeichnet Größen und Hashes der gespeicherten Dateien auf. Eine neuere Version ersetzt wie ein Katalog-Update die installierte. Eine Experience-Datei kann kein Paket anderer Art mit derselben ID ersetzen.

Eine Experience wird nie als Paket-ZIP angenommen. Ein Agenten-Katalog listet sie nur mit einer Artefakt-URL, die auf `.experience.json` endet. Die Engine installiert diese Datei über denselben Leser mit denselben Prüfungen und Bereinigungen und lehnt sie ab, sofern ihr Manifest nicht dem im Katalog aufgeführten entspricht. Ein Katalogeintrag, der eine Experience ist (`kind` `experience` oder der Slot `game-surface`) und ein anderes Artefakt hat, wird vor jedem Download abgelehnt. Die Kataloginstallation beim ersten Start überspringt Experiences. Bereits installierte Experiences funktionieren weiter.

Pixelforge 0.45.0 exportiert eine Experience als diese Datei und öffnet ausschließlich Experience-Dateien.

### Capability API 1.18: Experience-Einrichtung im Game-Assistenten

Ein `game-surface`-Paket kann mit Schemaversion 2 und Capability API 1.18 `contributions.gameSurface.setup` deklarieren. Die Engine behält ihre üblichen sieben Einrichtungsschritte bei, einschließlich **Party** (Gruppe), Zielen, Modellen und Lorebooks. Experiences werden nur für neue Spiele angeboten; beim erneuten Öffnen der Einrichtung eines bestehenden Spiels bleiben dessen Experience und Paketkonfiguration erhalten. Pakete ohne diese Deklaration behalten ihren bisherigen Einrichtungsdialog.

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

Alle drei Felder sind optional. Der deklarierte Seed erscheint unter der gewählten Experience mit der Schaltfläche **Randomize** (Zufällig wählen). Der Seed ist eine vorzeichenlose ganze Zahl von 0 bis 4.294.967.295; eine leere, gebrochene, negative, in Exponentialschreibweise oder hexadezimal geschriebene Eingabe blockiert **Start** (Starten). Der Host schreibt den numerischen Seed und die deklarierten Konstanten in `experienceConfig`; `config` darf den Seed-Schlüssel nicht enthalten. Die Konstanten dürfen serialisiert höchstens 8.000 Zeichen umfassen. Eine Seed-Beschriftung ist vom Paket verfasster Anzeigetext; lass sie weg, um die lokalisierte Engine-Beschriftung zu verwenden.

Eine deklarierte Widget-Anforderung wird durchgesetzt, solange die Experience aktiv ist. Der Host setzt das Steuerelement auf den deklarierten Wert, sperrt es und erklärt, welche Experience ihn festgelegt hat. Ein Import einer Einrichtungsdatei kann den deklarierten Wert nicht überschreiben. Die frühere Auswahl des Spielers bleibt gespeichert und wird wiederhergestellt, sobald die Experience ausgeschaltet wird. Die Einrichtungselemente für räumliche Karten sind für diese Experiences ausgeblendet, sodass kein separater Kartenentwurf, keine Vorlage und kein Kartenersteller gestartet wird.

Im Schritt **Lorebooks** (Lorebooks) lassen sich bis zu 100 einzelne aktivierte Einträge auswählen, auch aus nicht angehängten Büchern. Deaktivierte Bücher, Einträge und Chat-Ausschlüsse werden berücksichtigt. Diese IDs werden in `GameSetupConfig.activeLorebookEntryIds` übergeben. Bei `/game/setup` sind sie zusätzliche erzwungene Einträge: Sie überspringen Wahrscheinlichkeitswürfe, behalten aber die üblichen Token-Limits. Globale, charaktergebundene und angehängte Lore nimmt weiterhin am gewöhnlichen Scan teil. Pakete können dieselben ausgewählten IDs aus der Einrichtungskonfiguration für ihre eigene Weltgenerierungsanfrage lesen.

Der Import einer Einrichtungsdatei stellt eine installierte kompatible Experience und ihren gültigen numerischen Seed wieder her, verwirft aber beliebige Paketkonfiguration. Das aktuelle Manifest liefert die Konstanten erneut. Hat eine Datei keinen nutzbaren Experience-Seed, bleibt der vorab eingetragene zufällige Seed erhalten. Bestehende Spiele überspringen Experience-Importe mit einer Erklärung. Erstellungssnapshots behalten Experience-Name und Seed für die Einrichtungsübersicht.

Nutze die bestehende Startbereitschaftsdeklaration unabhängig davon, wenn die Welt vor dem ersten Zug vorbereitet werden muss. Deklariere API 1.18 als Mindestversion des Pakets; ältere Hosts können diese Einrichtungsdeklaration nicht interpretieren.

### Capability API 1.71: Nachrichten so lesen, wie Agenten sie lesen

Im Roleplay kann eine Nachricht Flüsternachrichten enthalten, die nicht zu ihrem `content` gehören. Jeder Agent, den die Engine ausführt, liest sie mit, und ein Paket, das den Chat selbst liest, kann jetzt denselben Text lesen. Jeder Datensatz aus `persistence.listMessages(chatId)` erhält `agentContent`: die Nachricht so, wie die Agenten der Engine sie lesen. Jede Flüsternachricht steht an ihrer Stelle, markiert als `[Private whisper to <name>: …]`, und eine Nachricht, die nur aus einer Flüsternachricht besteht, liest sich als ihre Flüsternachrichten. Eine maskierte Formulierung erscheint als `[mask: show="…" truth="…"]`; der Spieler liest nur `show`. Ein Dokument, das ein Charakter übergibt, etwa ein Brief, folgt auf die Nachricht. Die privaten Notizen des Spielers bleiben außen vor.

`agentContent` gibt es nur in Roleplay-Chats. In anderen Modi fehlt das Feld, ebenso in einem gehosteten Raum im Mehrspielermodus, in dem alle sehen, was Agenten schreiben. `content` ändert sich nie: Es ist weiterhin der öffentliche Text. Auch `extra` ändert sich nicht: Es enthält die gespeicherten Daten der Nachricht, darin jede Flüsternachricht, in jedem Modus. Zeig Text, der daraus gebaut wird, nie Spielern oder Charakteren, für die eine Flüsternachricht nicht bestimmt war, und zeig nie die Wahrheit hinter einer Maske.

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

Ältere Engines lassen das Feld weg, daher muss ein Paket, das `agentContent ?? content` liest, 1.71 nicht deklarieren. Es braucht wie `listMessages` die Berechtigung `chat-read`. Flüsternachrichten sind privat: Alles, was ein Paket daraus schreibt, etwa eine Notiz oder eine Erinnerung, kann Charaktere erreichen, für die die Flüsternachricht nicht bestimmt war.

### Capability API 1.68: Suchanfragen als Anfragen einbetten

`embeddings.embed(texts, signal?, inputType?)` nimmt ein drittes Argument an: Für Suchtext, etwa eine Recall-Anfrage, übergibst du `"query"`. Standardmäßig gelten Texte als `"document"`. Manche Embedding-Modelle erwarten bei Anfragen ein Präfix, manche auch bei Dokumenten: e5 und nomic-embed-text verwenden für beides je eines, Snowflake Arctic Embed v2 nur für Anfragen. Die Engine setzt jeweils das richtige. Wird eine Anfrage als Dokument eingebettet, fällt der Recall schwächer aus. Andere Modelle, darunter der eingebaute MiniLM-Embedder, erhalten in keinem Fall ein Präfix. Der Eingabetyp ändert `spaceId` nicht. Gespeicherte Vektoren bleiben also vergleichbar, und nichts muss neu eingebettet werden.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

Eine ältere Engine ignoriert das dritte Argument. Ein Paket kann es daher immer übergeben und muss 1.68 nicht deklarieren. Übergib den Eingabetyp als drittes Argument, nie in einem Optionsobjekt: Eine ältere Engine reicht das zweite Argument unverändert als Abbruchsignal an den Anbieter weiter.

### Capability API 1.67: einen Charakter im Editor öffnen

Die Browseransicht erhält `openCharacter(characterId, { tab })`. Sie öffnet den Charakter-Editor, falls angegeben auf dem passenden Tab, sodass ein Paket den Nutzer zu einem Kartenfeld führen kann, das es liest. Ältere Engines haben diese Funktion nicht: Prüfe, ob `openCharacter` existiert, bevor du den Link anzeigst.

Seit #9191 akzeptiert `tab` auch einen Abschnitt innerhalb eines Tabs: `character-sheet`, `image-instructions`, `sprites` oder
`gallery`, alle im Tab **Images** (Bilder). `sprites` und `gallery` waren früher Tabs, daher funktionieren alte Links weiterhin.
Die Selfie-Anweisungen des Charakters (`conversationImageInstructions`) sind von `convo` zu `image-instructions` umgezogen.
Eine Engine von vor #9191 kennt diese ID nicht und öffnet den Editor am Anfang.

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66: Szenen aus Paket-Threads

Eine Roleplay-Szene verzweigt normalerweise aus einer Conversation (`/scene`). Ein Paket mit der neuen Berechtigung `scenes` kann stattdessen seine eigenen Threads, etwa einen Thread mit Direktnachrichten, zum Ursprung machen. Die Szene ist ein gewöhnlicher Szenen-Chat: derselbe Planer, derselbe Dialog für Prompt-Vorlieben, dieselben Szenenanweisungen, dieselben Bedienelemente End scene, Discard und Convert und dasselbe Charaktergedächtnis, wenn sie abgeschlossen wird. Das Paket kümmert sich um den Thread: was der Planer liest, die Sperre, solange die Szene läuft, und was mit der Zusammenfassung geschieht.

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

Die Browser-Ansicht (`home-browser-tab`) bekommt diese Props:

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })` öffnet den Dialog für die Prompt-Vorlieben der Szene, plant und erstellt die Szene und öffnet ihren Chat. Übergib `plan` (einen `SceneFullPlan`: Name, Beschreibung, verborgenes Szenario, erste Nachricht, System-Prompt der Szene, Einstufung, Beziehungsgeschichte, Leitfaden zur Beteiligung, Hintergrund, Besetzung), um die Szene selbst zu schreiben; Dialog und Planer der Engine werden dann übersprungen, und die Szene entsteht genau wie geplant. Das Ergebnis ist `{ chatId }` oder `null`, wenn der Nutzer abbricht oder das Erstellen scheitert (der Nutzer sieht, warum). Der Helfer verwendet immer die eigene ID des Pakets. Er erleichtert den Aufruf, stellt aber keine Sicherheitsgrenze dar: Die Szenenrouten akzeptieren jede Paket-ID, also darf `getContext` nur zurückgeben, was der Spieler in diesem Thread ohnehin sehen darf.
- `openChat(chatId)` wechselt zu einem Chat, etwa für eine Schaltfläche „Go to scene“ an einem gesperrten Thread.
- `focusSceneOriginId` ist der Thread, der angezeigt werden soll, wenn der Nutzer aus einer Szene zurückkommt (Back, End scene, Discard). Ruf `onFocusSceneOriginHandled()` auf, sobald du ihn angezeigt hast.

Wissenswerte Regeln:

- `data` sind die eigenen Einstellungen dieser Szene, ein einfaches JSON-Objekt mit höchstens 4.000 Zeichen. Die Engine speichert es mit der Szene und übergibt es an `claim(originId, { sceneChatId, characterIds, data })` und an `release` als `end.data`, sodass jede Szene selbst entscheiden kann: `claim` kann eine Szene ohne Sperre zulassen (`true` zurückgeben und nichts speichern), und `release` kann entsperren, ohne die Zusammenfassung zu übernehmen, oder sie in dem Umfang übernehmen, den die Szene verlangt hat.
- Nur `getContext` ist erforderlich. Ein Paket, das nur Szenen starten will, lässt `claim` und `release` weg: Dann wird nichts gesperrt, aus demselben Ursprung können beliebig viele Szenen laufen, und an ihrem Ende wird nichts übergeben (**Zurück** führt trotzdem zum Paket zurück). Lass nur `release` weg, um zu sperren, ohne das Ergebnis zu erfahren, oder nur `claim`, um Ergebnisse ohne Sperre zu erfahren.
- Ein Anbieter pro Paket; eine erneute Registrierung ersetzt ihn, und das Deaktivieren entfernt ihn.
- `characterIds` müssen Engine-Charaktere sein; unbekannte IDs werden verworfen, und ein Kontext ohne einen bekannten Charakter wird abgelehnt. Eine unbekannte `personaId` gilt als keine. `notes` geht an den Planer sowie, zusammen mit dem Transkript, als verborgener Kontext an den Szenenautor. Eine feste Längengrenze gibt es nicht; gekürzt wird nur, wenn es nicht ins Kontextfenster des Modells passt.
- `claim` läuft, nachdem der Szenen-Chat existiert. `false` verwirft ihn mit einem 409, ein Fehler verwirft ihn mit einem 503. `getContext`, `claim` und `release` haben jeweils 8 Sekunden: Ein verspätetes `getContext` oder `claim` gilt als Fehlschlag (503, der Szenen-Chat wird entfernt), ein verspätetes `release` wird protokolliert und verworfen.
- `release` bekommt `concluded` (mit `summary`, `description`, `scenario`, `rating` und der Besetzung), `abandoned`, `deleted` oder `converted`. Es muss idempotent sein und eine Szene ignorieren, die die Sperre nicht hält. Ein Release-Aufruf, der einen Fehler wirft oder eintrifft, während das Paket inaktiv ist, wird protokolliert und verworfen: Der Szenen-Chat bleibt so oder so beendet, also gleiche eine veraltete Sperre ab, indem du den Szenen-Chat mit `chat-read` liest. Seine Metadaten enthalten `sceneStatus`, und eine abgeschlossene Szene hat außerdem `sceneSummary`.
- Die Engine schreibt bei einem Paket-Ursprung nichts in eine Conversation. Das Charaktergedächtnis wird beim Abschluss genau wie bei einer Szene aus einer Conversation gespeichert.

`scenes` wird in einem Manifest abgelehnt, das eine `capabilityApi` älter als 1.66 deklariert.

<a id="capability-api-1376-home-browser-fullscreen"></a>

### Capability API 1.376: Vollbild im Home-Browser

Eine Ansicht vom Typ `home-browser-tab` erhält `capabilityProps.browserFullscreen`:

- `active`: ob dieses Paket gerade den Inhaltsbereich des Home-Browsers ausfüllt.
- `setActive(boolean)`: Vollbild für dieses aktive Paket ein- oder ausschalten.
- `enterLabel` und `exitLabel`: lokalisierte barrierefreie Beschriftungen für den Schalter.

Das ist Vollbild innerhalb der App: Tabs, Adressleiste und Lesezeichen von Home werden ausgeblendet, während die Engine-Topbar verfügbar bleibt. Die Browser-Fullscreen-API wird nicht aufgerufen; eine Vollbildunterstützung des Browsers ist nicht nötig. Der Zustand ist vorübergehend und wird zurückgesetzt, sobald du das Paket oder Home verlässt. Halte auf jedem Paketbildschirm eine Schaltfläche zum Verlassen bereit und bilde `active` über `aria-pressed` ab. Prop-Änderungen müssen die Schaltfläche aktualisieren, ohne unfertige Formulare zu ersetzen. Pakete, die diese Steuerung brauchen, deklarieren Capability API 1.376 oder neuer; ältere Pakete können ihre vorhandenen Layouts behalten.

<a id="capability-api-1814-cache-the-stable-part-of-a-package-prompt"></a>

### Capability API 1.814: den stabilen Teil eines Paket-Prompts zwischenspeichern

Ein Paket, das mit `api.runtime.languageModels` schreibt, kann markieren, wo der Teil seines Prompts endet, der bei jedem Aufruf gleich ist: Setz `cacheBreakpoint: true` an einer Nachricht, die an `chatComplete` übergeben wird. Der Prompt bis einschließlich dieser Nachricht wird zwischengespeichert, sodass spätere Aufrufe, die mit demselben Text beginnen, weniger dafür bezahlen. Stell die Anweisungen, Charakterbögen und die bisherige Geschichte an den Anfang, halte sie von Aufruf zu Aufruf Byte für Byte gleich und setz alles, was sich ändert, hinter die markierte Nachricht.

Der Aufruf richtet sich wie jeder andere Aufruf über seine Verbindung nach deren Schalter **Prompt-Caching aktivieren**, siehe 1.840. Ist er aus, fordert die Engine kein Caching an und ignoriert die Markierung; Anbieter, die von selbst zwischenspeichern, Claude (Subscription) eingeschlossen, tun es trotzdem. Ist er eingeschaltet:

- Anthropic: Die Engine setzt an jede markierte Nachricht einen Cache-Breakpoint, Systemnachrichten eingeschlossen, und fügt selbst keinen hinzu. Ein Aufruf ohne markierte Nachricht wird dort zwischengespeichert, wo die Verbindung zwischenspeichert: an der letzten Systemnachricht und an der Nachricht, die **Cache-Tiefe** bestimmt. Der Cache hält 5 Minuten oder 1 Stunde (siehe 1.815). Das Schreiben in den Cache kostet einmalig mehr als der Eingabepreis, das Lesen nur einen Bruchteil davon; die genauen Preise hängen vom Modell ab, siehe dazu die Modellpreise von Anthropic. Anthropic nimmt höchstens vier Breakpoints an: Bei mehr markierten Nachrichten zählen die letzten vier. Eine markierte Nachricht ohne Text markiert stattdessen die Nachricht davor. Ein Präfix, das kürzer ist als das Minimum des Modells, wird nicht zwischengespeichert und kostet wie üblich.
- OpenAI, Gemini, xAI und DeepSeek speichern identische Präfixe von selbst zwischen: Die Markierung ändert nichts.
- OpenRouter nimmt die Markierung nicht an: Der Aufruf wird dort zwischengespeichert, wo die Verbindung zwischenspeichert. Eigene OpenAI-kompatible Endpunkte ignorieren sie.
- Claude (Subscription): Das Agent SDK speichert von selbst zwischen, und die Markierung wird nicht gesendet.

`usage` meldet `cachedPromptTokens` (aus dem Cache gelesen) und `cacheWritePromptTokens` (in den Cache geschrieben), wenn der Anbieter diese Werte meldet. `promptTokens` wird weiterhin so gezählt, wie der Anbieter zählt. Bei Anthropic und Claude (Subscription) ist das nur die Eingabe, die weder aus dem Cache gelesen noch in ihn geschrieben wurde. Der ganze Prompt ist dort also `promptTokens + cachedPromptTokens + cacheWritePromptTokens`, und `promptTokens` sinkt auf den nicht zwischengespeicherten Rest am Ende, sobald ein Aufruf zwischengespeichert wird. OpenAI-kompatible Routen (OpenRouter eingeschlossen) und Gemini zählen die zwischengespeicherten Tokens bereits in `promptTokens` mit; addierst du sie noch einmal, zählst du sie doppelt.

Ältere Engines ignorieren das Feld, ein Paket kann es also immer setzen. Deklariere 1.814, wenn das Paket auf das Caching oder auf die Cache-Nutzung angewiesen ist.

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

<a id="capability-api-1815-choose-how-long-a-package-prompt-stays-cached"></a>

### Capability API 1.815: festlegen, wie lange ein Paket-Prompt zwischengespeichert bleibt

`chatComplete` nimmt `cacheTtl: "5m" | "1h"` an: wie lange der Prompt des Aufrufs bei Anthropic und bei Claude über OpenRouter zwischengespeichert bleibt. Ist die Einstellung **Erweitertes Token-Caching (1 Stunde)** der Verbindung eingeschaltet, hält der Cache eine Stunde, ganz gleich, was der Aufruf anfordert (1.840). Ist sie aus, fordert `"1h"` eine Stunde an; mit `"5m"` oder ohne die Option sind es 5 Minuten. Fordere `"1h"` an, wenn dasselbe Präfix in Abständen von mehr als fünf Minuten wiederkommt, etwa der Kontext einer Geschichte, den jede Szene wiederverwendet, während der Spieler liest. Das Schreiben in den 1-Stunden-Cache kostet mehr als in den 5-Minuten-Cache; es lohnt sich also nur, wenn das Präfix innerhalb dieser Stunde erneut gelesen wird.

Auf einer Verbindung, bei der **Enable prompt caching** aus ist, ändert die Option nichts, da nichts zwischengespeichert wird. Anbieter, die von selbst zwischenspeichern (OpenAI, Gemini, xAI, DeepSeek), ignorieren sie. Claude (Subscription) speichert so oder so zwischen: `"1h"` oder der 1-Stunden-Cache der Verbindung fordert beim Agent SDK eine Stunde an, `"5m"` fordert 5 Minuten an, und ohne `cacheTtl` gilt wie in seinen Chats Claudes Standard für das Konto.

Ältere Engines ignorieren die Option, ein Paket kann sie also immer übergeben. Deklariere 1.815, wenn das Paket darauf angewiesen ist.

<a id="capability-api-1851-help-icon"></a>

### Capability API 1.851: Hilfesymbol

`__MARINARA_HOST__.components.HelpTooltip` ist das gemeinsame `?`-Hilfesymbol der Engine: Übergib `text` (und optional `label`, `ariaLabel`, `side`, `wide` oder `icon: "info"`). Es erscheint beim Draufzeigen oder Antippen, und das Öffnen eines Symbols schließt jedes andere. Prüfe es per Feature-Detection; eine Berechtigung ist nicht nötig.

### Capability API 1.859: Rechtsklick-Kontextmenü

`__MARINARA_HOST__.components.ContextMenu` ist das gemeinsame, an einem Punkt verankerte Rechtsklick-Menü der Engine: Übergib `x`, `y`, `items` (jeweils `{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`) und `onClose`. Optional sind `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside` oder `targetDocument` für herausgelöste Fenster. Prüfe vor der Nutzung, ob es vorhanden ist; eine Berechtigung ist nicht erforderlich.

<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>

### Capability API 1.850: Lorebook-Platzierung und Gruppierung zur Laufzeit

`api.registerLorebookProvider(handler, { timeoutMs })` lässt ein Paket Lorebook-Einträge zur Platzierung durch die Engine zurückgeben. Das Optionsargument ist optional. Die Methode verlangt die Berechtigungen `prompt-context` und `chat-read` (der Handler erhält Nachrichtentext in `scanMessages`) sowie einen `registerLorebookClaims`-Anspruch für den aktuellen Chat. Prüfe die optionale Methode per Feature-Detection, oder deklariere Capability API 1.850, wenn das Paket sie benötigt. Die Registrierung liefert eine Aufräumfunktion zurück; beim Deaktivieren wird der Anbieter entfernt und jede Registrierung aus der beendeten Aktivierung abgelehnt.

Der Handler erhält `(request, context)` und gibt `{ entries, handledLorebookIds?, diagnostics? }` zurück. `request` enthält `chatId`, `chatMeta`, `characterIds`, `personaId`, `activeLorebookIds`, `excludedLorebookIds`, `scanMessages`, `presetOutletNames`, `previewOnly` und `generationTriggers`. Ausschlüsse enthalten hier Nutzer- und Host-Ausschlüsse, ohne Paketansprüche. `presetOutletNames` listet eindeutige, getrimmte Namen aus `{{outlet::name}}`-Makros in aktivierten Preset-Abschnitten auf; deaktivierte Abschnitte und Gruppen werden weggelassen. Namen unterscheiden weiterhin Groß- und Kleinschreibung. `context` identifiziert Paket und Version und trägt den Capability-Kontext des Aufrufers. Jeder Anbieter bekommt eine eigene Kopie von `request`, einschließlich Arrays und `chatMeta`, sodass Änderungen daran weder den Scan der Engine noch einen anderen Anbieter beeinflussen; die Anspruchslisten und anderer Host-Scanzustand sind nicht Teil davon. `request.mode` ist der maßgebliche Chat-Modus, vor `chatMeta.chatMode` und `chatMeta.mode`. `regenerateMessageId` bezeichnet die Nachricht, die ein Swipe ersetzt, und ist immer `null` (nie `undefined`), wenn es keine gibt: bei einer neuen Antwort oder einem Scan ganz ohne Antwort, etwa der Vorschau des Preset-Editors. `currentLocation` ist null ohne eine Karte, die zum aktuellen Modus gehört; andernfalls enthält es `{ locationId, path, lorebookEntryIds }` vom aufgelösten World-Maps-Ort. Vorschauen rufen denselben Anbieter mit `previewOnly: true` auf; der Handler sollte seine Auswahl zurückgeben, ohne Zustand zu speichern. Anbieter laufen weder in gehosteten Räumen im Mehrspielermodus noch für exakt vom Spieler gewählte Eintragslisten. Peek prompt eines Conversation-Chats führt keine Lorebook-Anbieter aus (es übergibt keinen Anbieter-Scan), sodass Anbieter-Lore in der Generierung erscheint, dort aber nicht.

Jeder Beitrag verlangt `lorebookId`, das vom zurückgebenden Paket beansprucht sein muss. Die Engine warnt und verwirft nicht beanspruchte Beiträge. Mit `entryId` löst die Engine den aktivierten gespeicherten Eintrag auf und prüft, dass er zu diesem Lorebook gehört. Deaktivierte Bücher, Einträge und übergeordnete Ordner, ausgeschlossene Quellagenten und Nutzerausschlüsse haben weiterhin Vorrang. Ohne `entryId` gibst du `content` an; `id` und `name` sind optional, und die Engine setzt die Paket-ID als Namensraum vor die Inline-ID. Inline-Beiträge verlangen ebenfalls ein vorhandenes, aktiviertes, beanspruchtes Buch und beachten Nutzer- und Quellausschlüsse. Alle Beiträge beachten den Chat-Geltungsbereich des Buchs. Gespeicherte Einträge mit fehlenden oder inaktiven Quellnachrichten-Swipes werden ausgeschlossen.

| Eintragsfeld | Verhalten |
| --- | --- |
| `content` | Überschreibt die Rohvorlage eines Inline- oder gespeicherten Eintrags. Wird es weggelassen, gilt der gespeicherte Inhalt. Die Engine expandiert Includes und löst Makros vor der Platzierung auf. |
| `position` | `before`, `after`, `depth` oder `outlet`. Standard ist die gespeicherte Position oder `before` bei Inline-Einträgen. |
| `depth`, `role` | Standard sind die gespeicherten Werte oder Tiefe `4` und Rolle `system`. Rollen sind `system`, `user` und `assistant`. |
| `outletName` | Benanntes Outlet-Ziel. Standard ist der gespeicherte Name. Ein unbenanntes Outlet hat kein Einfügeziel. |
| `order` | Reihung gemeinsam mit nativen Einträgen an derselben Position; Standard ist die gespeicherte Reihenfolge oder `100`. |
| `groupTag` | Benachbarte sichtbare Einträge mit demselben getrimmten, nicht leeren Tag erhalten eine gemeinsame Hülle im `xml`-, `markdown`- oder `none`-Format des Presets. Die Bereiche Before, After und jedes benannte Outlet gruppieren getrennt; Depth-Gruppen verlangen zusätzlich gleiche Tiefe und Rolle. Leerer Inhalt wird nach Makros verworfen, sodass leere Gruppen nichts ausgeben. |
| `score`, `source` | Optionale Aktivierungs-Metadaten, die in Scan-Ergebnissen erhalten bleiben. |

Anbieter-Einträge werden nach Eintrags-ID dedupliziert, wobei die Anbieter-Platzierung Vorrang hat, und behalten gespeicherte Bilder. Reine Bild-Einträge aus dem Speicher bleiben aktiv, wenn der aufgelöste Text leer ist. Gespeicherte Anbieter-Einträge verwenden Ephemeral-Überschreibungen pro Chat und verbrauchen beim Einfügen in einen Live-Zug einen Zähler; Vorschauen lassen Zähler unverändert. Inline-Einträge haben keinen gespeicherten Countdown. Anbieter schreiten nativen Sticky-, Cooldown- oder Delay-Zustand nicht weiter und behalten den bestehenden Zustand der Einträge ihrer abgedeckten Bücher bei. Anbieter-Einträge zählen nicht gegen das Lorebook-Token-Budget der Engine: Das Paket hat sie ausgewählt und budgetiert seinen Abruf selbst.

Anbieter teilen sich die Standardfrist von 2 s für Prompt-Kontext. Das `timeoutMs` der Registrierung kann sie auf bis zu 5 s verlängern; ein explizites Timeout des Aufrufers hat Vorrang, mit denselben Grenzen. Ein Fehler, ein Timeout, ein fehlerhaftes `entries`, das kein Array ist, oder ein Anbieter, der vor seinem Zug oder während sein Handler lief freigegeben oder ersetzt wurde (ein veraltetes Ergebnis wird verworfen), gibt nur die beanspruchten Bücher dieses Pakets wieder an den nativen Scan zurück. Anbieter bearbeiten die Ansprüche, die der Scan selbst ausgeschlossen hat; der Resolver für Ansprüche wird nicht erneut aufgerufen. Die eine Ausnahme bei der Rückgabe an den nativen Scan: Ein Buch, das ein Paket ohne Anbieter ebenfalls beansprucht, bleibt beim Prompt-Kontext-Beitrag dieses Pakets (und dessen Fallback für beanspruchte Bücher, falls es scheitert), damit ein fehlgeschlagener Anbieter es nicht ein zweites Mal in den Prompt setzt. Die Preset-Vorschau führt weder Beiträge noch Fallbacks aus, wählt also die Ansprüche von Paketen mit Anbieter einmal aus, sowohl für den Ausschluss als auch für den Aufruf: Bücher, die ein Paket ohne Anbieter beansprucht, bleiben in ihrem nativen Scan, ein nach dieser Auswahl registrierter Anbieter läuft für diesen Scan nicht, und ein danach freigegebener gibt seine Bücher zurück. Nutzer- und Host-Ausschlüsse bleiben in Kraft. Ein erfolgreiches `{ entries: [] }` deckt die beanspruchten Bücher ohne Fallback-Scan ab. `handledLorebookIds` umfasst standardmäßig alle Ansprüche des Pakets; eine explizite Teilmenge überlässt die übrigen beanspruchten Bücher dem nativen Scan. Prompt-Kontext-Beiträge nach API 1.849 behalten ihren bisherigen erneuten Scan beanspruchter Bücher.

<a id="capability-api-1849-lorebook-management-for-packages"></a>

### Capability API 1.849: Lorebook-Verwaltung für Pakete

Für Pakete, die Lorebooks selbst verwalten, etwa den Lorebook Manager: seinen Graphen, seinen Abruf und seinen Nachbearbeitungs-Updater nach jedem Zug.

**Einträge lesen und schreiben** über `api.runtime.resources` (alle optional, also per Feature-Detection prüfen):

- `listLorebookSummaries(lorebookIds?)` liefert Lorebooks mit ihren Einträgen als Zusammenfassungen: `name`, `description`, `tag`, `keys`, `secondaryKeys`, `enabled`, `constant`, `locked`, `relationships` und `updatedAt`, ohne Inhalt. Nutze es für Routing, Graphen und einen günstigen Modelldurchlauf über viele Einträge.
- `createLorebookEntry(lorebookId, entry)` legt einen Eintrag an und gibt ihn samt ID zurück.
- `updateLorebookEntry(entryId, patch)` ändert nur die im Patch genannten Felder und gibt den Eintrag zurück, oder `null` bei einer unbekannten ID. Ein gesperrter Eintrag wird abgelehnt, außer der Patch entsperrt ihn nur.
- Beide Schreibvorgänge werden vom Schema des Lorebook-Editors validiert (ein fehlerhaftes Feld wirft einen Fehler, ein unbekanntes wird verworfen) und halten das eingebettete Buch eines Charakters synchron, genau wie eigene Speicherungen des Editors.

**Lorebook-Ansprüche.** `api.registerLorebookClaims(resolver)` braucht die Berechtigung `prompt-context`. Bei jedem Scan ruft die Engine `resolver({ chatId, chatMode, chatMeta })` auf, und die zurückgegebenen Lorebook-IDs werden vom eigenen Scan der Engine in diesem Chat übersprungen. Ein beanspruchtes Buch entfällt unabhängig davon, wie es angehängt ist (Chat, Charakter, Persona oder Global), ebenso seine `current_location`-Einträge aus World Maps. Nutze es, wenn das Paket diese Bücher über seinen Prompt-Kontext-Beitrag selbst einfügt, damit sie nicht doppelt eingefügt werden.

- Der Resolver muss synchron und leichtgewichtig sein; antworte also aus dem Zustand, den das Paket im Arbeitsspeicher hält (etwa seinen Chat-Bindungen). Ein Resolver, der einen Fehler wirft oder ein Promise zurückgibt, beansprucht nichts.
- In den Chat wird nichts geschrieben. Ansprüche enden, wenn das Paket deaktiviert oder deinstalliert wird, und gelten nicht in gehosteten Räumen im Mehrspielermodus, in denen kein Paketkontext läuft.
- Ansprüche gelten für die Scans, die den Prompt bauen (Generierung, Peek prompt eines Chats, Wiederholungen, der Lorebook-Testscan), und für den Lorebook-Kontext, den Agenten dort lesen. Die eigene Vorschau des Preset-Editors baut den Prompt direkt und führt keinen Paketkontext aus, behält beanspruchte Bücher also in ihrem nativen Scan. Ein Roleplay-Chat mit eingeschaltetem Advanced memory ist die Ausnahme: Seine Vorschau geht durch den Trockenlauf, der Paketkontext ausführt und Ansprüche anwendet. Sie verbergen ein Buch nicht vor Zugehörigkeitsprüfungen, `{{include::}}`, Agenten-Lorebook-Triggern oder Einträgen, die der Nutzer ausdrücklich wählt (Game-Einrichtung, Game-Lore-Auswahl).
- Der Scan läuft vor den Beiträgen, sodass ein beanspruchtes Buch nur vom Paket eingefügt wird. Wirft sein Beitrag einen Fehler, läuft in ein Timeout oder ist beim Zug nicht registriert, scannt die Engine die beanspruchten Bücher dieses Pakets erneut, so wie sie es ohne den Anspruch getan hätte (Schlüsselwörter, Konstanten, Einträge des aktuellen Orts; keine Embeddings und keine Decision-Aussagen), im Rahmen dessen, was der Scan des Zugs vom Lorebook-Token-Budget übrig gelassen hat, und setzt das Ergebnis an die Stelle, an die der Text des Pakets gekommen wäre, damit kein Lore verloren geht. Ein Buch, das ein anderer Anspruchsinhaber in diesem Zug geliefert hat, wird nicht erneut gescannt, ebenso wenig eines, das ein Lorebook-Anbieter ab 1.850 im Scan abgedeckt hat (platziert oder an den nativen Scan zurückgegeben). Die wiederhergestellten Einträge zählen als eigene des Zugs: Ein Individual-Gruppenzug lässt weiterhin solche weg, die auf einen anderen Charakter beschränkt sind, und ihre Bilder kommen mit hinein. Eine Ausnahme: Eine Individual-Gruppen-Conversation, die Lorebooks pro Antwortendem scannt, erhält in diesem Zug keinen erneuten Scan. Gib bei fehlgeschlagenem optionalem Modellaufruf trotzdem dein lokales Ergebnis zurück: Der Fallback ist nur eine Absicherung.
- Der Lorebooks-Abschnitt des Chats zeigt „Handled by <package name>“ an einem beanspruchten Buch. `GET /api/chats/:id/lorebook-claims` liefert `{ claims: [{ packageId, packageName, lorebookIds }] }`.

**Längere Frist für Beiträge.** `api.registerPromptContext(contributor, { timeoutMs })` darf für einen Beitrag, der einen Modellaufruf über seine Kandidaten macht, eine Frist zwischen den standardmäßigen 2 s und 5 s anfordern. Jede Sekunde verzögert die Antwort; gib also einen lokalen Fallback zurück, wenn der Aufruf lange dauert, und fordere nur an, was er braucht.

**EntityRef.** Schlüssel in `LorebookEntry.relationships` sind bloße Eintrags-IDs oder typisierte `<kind>:<id>`-Verweise auf andere Dinge: `char:`, `persona:`, `book:`, `loc:`, `npc:`, `item:`, `itemdef:`, `lore:`. `@marinara-engine/shared` exportiert `parseEntityRef`, `formatEntityRef`, `toRelationshipKey` (Einträge bloß speichern, alles andere typisiert; eine Eintrags-ID, die sich als etwas anderes lesen würde, etwa `loc:5` oder `lore:abc`, behält das explizite Präfix `lore:`) und `remapEntryRelationships`. Beim Duplizieren eines Lorebooks werden Verknüpfungen zwischen seinen eigenen Einträgen neu zugeordnet und alle übrigen Verknüpfungen behalten. Vor 1.849 gingen Karten-, Persona- und buchübergreifende Verknüpfungen verloren.

<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>

### Capability API 1.848: Host-Auswahlen, schwebendes Fenster und Editor-Deeplinks

`__MARINARA_HOST__.components` ergänzt die gemeinsamen durchsuchbaren Auswahlen (`CharacterSelect`, `LorebookPickerField`, `LorebookListField`, `LorebookPickerWindow`, `PickerField`, `PickerListField`, `PickerListWindow`) und `FloatingWindow`. Pakete, die in einer Agenten-Detailansicht gerendert werden, erhalten außerdem `onOpenCharacter(characterId)` und `onOpenPersona(personaId)` neben `onOpenLorebook(lorebookId, entryId?)`, wobei ein übergebenes `entryId` direkt zu diesem Lorebook-Eintrag springt und ihn aufklappt. Keine Berechtigung erforderlich.

<a id="capability-api-1847-switched-off-lorebook-folders"></a>

### Capability API 1.847: ausgeschaltete Lorebook-Ordner

Jeder Datensatz von `runtime.resources.listLorebooks()` enthält `disabledFolderIds`: die IDs der ausgeschalteten Ordner sowie aller darin liegenden Unterordner. Im Spiel wird jeder Eintrag übersprungen, dessen `folderId` in dieser Liste steht, unabhängig vom eigenen `enabled`-Wert des Eintrags; ein Paket, das Prompts aus Lorebook-Einträgen baut, sollte ihn daher ebenfalls überspringen. Ältere Engines lassen das Feld weg: Behandle eine fehlende Liste so, als wäre kein Ordner ausgeschaltet, oder deklariere 1.847.

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

<a id="capability-api-1853-add-and-change-wardrobe-items"></a>
### Capability API 1.853: Garderobeneinträge hinzufügen und ändern

Pakete können einer Charakter- oder Persona-Karte ein Outfit oder eine Gestalt hinzufügen und einen vorhandenen Eintrag ändern. Beides erfordert `character-write`. Die Vorgänge werden nacheinander mit den Speichervorgängen des Editors für dieselbe Karte ausgeführt. Keiner der beiden Aufrufe benötigt eine Kartenversion. Ältere Engines stellen die Methoden nicht bereit. Prüf daher, ob sie vorhanden sind. Einträge lassen sich nicht löschen, da Chats ihre IDs speichern.

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })` hängt den Eintrag an und gibt ihn in der Form zurück, die `list` anzeigt, einschließlich der neuen ID. `kind` ist `"outfit"` oder `"form"`.
- `wardrobe.updateItem(ownerId, itemId, changes)` ändert die angegebenen Felder und gibt den Eintrag zurück. `null` leert `summary`, `description`, `tags` oder `triggerTags`. Die ID bleibt gleich. `itemId` muss eine ID sein, kein Name.
- `summary` ist jetzt auch in `list` neu. Es ist die einzeilige Beschreibung, die Character Tracker und Persona Stats bei der Outfit-Wahl sehen. Ist sie leer, lesen sie stattdessen den Anfang von `description`. Die Kurzbeschreibung wird auf 120 Zeichen gekürzt.
- `default: true` macht ein Outfit zum Standard-Outfit und ersetzt ein anderes. `false` hebt den Standard für dieses Outfit auf. Wie bei `setTags` entfallen Einträge in `triggerTags`, die nicht in `tags` stehen.
- Pakete können Bilder und Sprite-Ordner nicht schreiben. Felder, die Pakete nicht sehen können, bleiben wie gespeichert. Dasselbe gilt für Einträge, die der Aufruf nicht ändert.
- Beide Methoden lösen einen Fehler aus, wenn der Besitzer oder der Eintrag unbekannt ist, ein Feld unbekannt oder fehlerhaft ist, der Name oder die Art fehlt (`addItem`), eine Gestalt als Standard markiert ist oder die Garderobe voll ist. Dann wird nichts gespeichert.

### Capability API 1.846: Paketanleitungen von einer Agentenseite öffnen

Jede Detailansicht eines installierten Pakets (`view="detail"`) erhält `onOpenDocs?: (guideId?: string) => void` in `capabilityProps`. Rufe `onOpenDocs()` auf, um den Dokumentationsdialog des Pakets mit seiner Übersicht zu öffnen, oder übergib eine registrierte Themen-ID (etwa `onOpenDocs("setup")`), um direkt dieses Thema zu öffnen. Fehlende oder ungültige Slugs führen zu `"overview"`. Ältere Engines lassen `onOpenDocs` undefiniert. Prüfe deshalb vor dem Aufruf `props.onOpenDocs?.(...)` oder deklariere `1.846`.

Pakete mit `"header": "engine"` zeigen im Kopfbereich automatisch auch die Buch-Schaltfläche **Lies, wie dieser Agent funktioniert** der Engine neben **Paket verwalten** an.

### Capability API 1.845: Forms und das Standard-Outfit, Schlüsselwörter für Forms

- Wenn ein Charakter eine Form trägt, deren Beschreibung das Aussehen ersetzt, wird das Standard-Outfit der Karte abgelegt. `wardrobe.active(ownerId, { chatId })` liefert dann `outfit: null` ohne `outfitIsDefault`, sofern der Chat kein Outfit ausgewählt hat, das über der Form getragen wird. Eine Form ohne Beschreibung lässt das Standard-Outfit an. Wird das Standard-Outfit dort ausgewählt, wo es ohnehin getragen würde, wird `outfitIsDefault: true` gemeldet.
- Auch Forms nehmen Schlüsselwort-Tags an: `wardrobe.list` liefert ihre `triggerTags`, und `wardrobe.setTags` behält sie. Ältere Engines verwerfen Schlüsselwörter bei Forms.

### Capability API 1.844: der Spieler eines Chats

Der Spieler eines Chats kann eine Karte aus Personas oder eine aus Characters gespielte Karte sein. Eine Karte kann zwischen beiden Bibliotheken wechseln, ohne ihre Chats zu verlassen. `getChat` und `listChats` liefern für jeden Chat jetzt `player`: die `id` der Karte und die `library`, in der sie jetzt liegt, oder `null`, wenn der Chat keinen Spieler hat oder seine Karte nicht mehr existiert.

`personaId` bleibt das gespeicherte Personas-Feld. Es ist leer, wenn der Nutzer eine Karte aus Characters spielt, und enthält weiterhin die ID einer Persona, nachdem diese Karte zu Characters verschoben wurde. Lies deshalb `player`, um zu wissen, wen der Nutzer spielt. Ältere Engines lassen `player` weg; greif dort auf `personaId` zurück.

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843: Schlüsselwort-Tags

Die Tags eines Outfits können als Schlüsselwörter dienen (seit 1.845 auch die einer Form). Nennt eine der letzten beiden Nachrichten ein Schlüsselwort (als ganzes Wort, unabhängig von Groß- und Kleinschreibung), erinnert `<current_wardrobe>` den Erzähler daran, dass der Besitzer dieses Outfit oder diese Form hat, höchstens drei pro Person und Zug. Die Tags selbst werden nie an das Modell gesendet.

- `wardrobe.list(ownerId)` liefert für jeden Eintrag `triggerTags`: die Tags, die Schlüsselwörter sind, als Teilmenge von `tags`, leer, wenn es keine gibt (und bei Forms vor 1.845). Ältere Engines lassen das Feld weg.
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })` legt fest, welche Tags Schlüsselwörter sind. Einträge, die nicht in `tags` stehen, werden verworfen. Forms nehmen sie seit 1.845 an. Ohne `triggerTags` bleiben die gespeicherten Schlüsselwörter erhalten, solange ihr Tag noch vorhanden ist. Entfernst du ein Tag, entfernst du also auch sein Schlüsselwort. Der Aufruf liefert weiterhin die Tags in ihrer gespeicherten Form. Die Schlüsselwörter liest du über `list`. Ältere Engines ignorieren die Optionen.

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842: das Standard-Outfit

Eine Karte kann ein Outfit als Standard markieren: Es wird in einem Chat getragen, solange dieser kein Outfit auswählt. Im Prompt sowie bei Bildern und Sprites wirkt es wie ein gewähltes Outfit, ergänzt aber keine Erinnerung nach dem Verlauf.

- `wardrobe.list(ownerId)` kennzeichnet diesen Eintrag mit `default: true`. Andere Einträge und ältere Engines lassen das Feld weg.
- `wardrobe.active(ownerId, { chatId })` liefert den Standard als `outfit` mit `outfitIsDefault: true`, wenn der Chat keines ausgewählt hat. Hat der Chat das Outfit einschließlich des Standards abgelegt, ist `outfit` gleich `null` und `outfitOff: true`.
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })` hebt die Auswahl auf, wodurch das Standard-Outfit wieder angelegt wird. `setActive(ownerId, { chatId, outfitOff: true })` legt das Outfit einschließlich des Standards ab. Werden sowohl `outfitOff` als auch eine `outfitId` übergeben, wirft der Aufruf einen Fehler. Ältere Engines ignorieren `outfitOff`. Prüf deshalb zuerst `capabilityApi`, wenn es darauf ankommt.

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841: Garderoben-Tags

Garderobeneinträge können Tags wie `date`, `formal` oder `sportswear` tragen. Nutzer ergänzen sie im Karteneditor, um Outfits zu kennzeichnen. Sie werden nie an ein Modell gesendet. Ein Paket kann Outfits also ohne Modellaufruf nach Tag auswählen oder sortieren.

- Die Einträge von `wardrobe.list(ownerId)` haben `tags`: ein Array aus Strings, leer, wenn der Eintrag keine Tags hat. Ältere Engines lassen das Feld weg.
- `wardrobe.setTags(ownerId, itemId, tags)` ersetzt die Tags eines Eintrags und lässt den Rest der Karte unverändert. Der Aufruf liefert die Tags in ihrer gespeicherten Form: ohne Leerzeichen am Anfang und Ende, höchstens 40 Zeichen pro Tag und 20 Tags pro Eintrag, ohne Duplikate unabhängig von Groß- und Kleinschreibung (die erste Schreibweise bleibt). `[]` leert sie. Der Aufruf wird mit den Speichervorgängen des Editors für diese Karte eingereiht und benötigt keine Kartenversion. Er braucht `character-write` und wirft bei einem unbekannten Besitzer oder Eintrag einen Fehler. Ältere Engines bieten ihn nicht an, prüf also, ob er vorhanden ist.

Wie jede Kartenänderung durch ein Paket kann eine Tag-Änderung überschrieben werden, wenn der Nutzer einen schon davor geöffneten Editorentwurf dieser Karte speichert: Der Editor sendet seine gesamte Garderobe. Nutz für Tags `setTags` statt `resources.updateCharacterExtensions`. Letzteres ersetzt den gesamten Wert von `wardrobe`, sodass jeder Eintrag verloren geht, den das Paket nicht zurückgesendet hat.

Zum Beispiel kleidet ein App-Agent zwei Dorfbewohner für ein Date in eines ihrer `date`-Outfits ein, und ein Verwaltungspaket versieht eine Garderobe ohne Tags einmalig damit:

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

<a id="capability-api-1840-package-calls-follow-the-connections-prompt-caching"></a>

### Capability API 1.840: Paketaufrufe folgen dem Prompt-Caching der Verbindung

Ein `chatComplete`-Aufruf über `api.runtime.languageModels` richtet sich wie jeder andere Aufruf über seine Verbindung nach deren Einstellungen **Enable prompt caching**, **Cache depth** und **Extended token caching (1 hour)**. Die Abschnitte 1.814 und 1.815 beschreiben, was jede dieser Einstellungen bei einem Paketaufruf bewirkt.

Vor 1.840 speicherte Anthropic einen markierten Aufruf auch bei ausgeschaltetem Caching der Verbindung zwischen, einen unmarkierten aber nie; OpenRouter bekam bei einem Paketaufruf kein `cache_control`; Claude (Subscription) übernahm den 1-Stunden-Cache der Verbindung nur bei markierten Aufrufen und `"5m"` nie; und `cacheTtl` hatte Vorrang vor dem 1-Stunden-Cache der Verbindung. Ein Paket muss nichts ändern. Deklariere 1.840 nur, wenn es auf dieses Verhalten angewiesen ist.

### Capability API 1.839: Garderobe

`api.runtime.wardrobe` liest die vom Autor angelegte Garderobe eines Charakters oder einer Persona. Fehlt `wardrobe`, ist die Engine älter. Ein App-Agent kann seine Kleiderauswahl im eigenen Spielstand behalten, ohne die Auswahl eines Chats zu ändern.

- `list(ownerId)` liefert Einträge mit `{ id, name, kind, description, spriteFolder, pictures }`. `kind` ist `"outfit"` oder `"form"`, `description` ist die Prosa des Eintrags und `spriteFolder` der Name des verknüpften Ordners oder null, wenn keiner verknüpft oder der Ordner gelöscht ist. Bilder enthalten einen `index` und ein optionales `label` aus der gespeicherten Bildunterschrift, nie einen Speicherpfad. Unbekannte Besitzer liefern eine leere Liste.
- `readPicture(ownerId, itemId, index)` liefert `{ base64, mimeType }` oder null, wenn das Bild nicht mehr vorhanden ist. Diese Lesezugriffe brauchen keine Berechtigung.
- `active(ownerId, { chatId })` liest `{ outfit, form }` des Chats mit `chat-read`. Bei fehlenden Chats und veralteten Eintrags-IDs sind die jeweiligen Werte null.
- `setActive(ownerId, { chatId, outfitId?, formId? })` ändert die Auswahl des Chats mit `chat-write`. Nicht angegebene Werte bleiben unverändert; null hebt eine Auswahl auf. Jede ID muss einen vorhandenen Eintrag der passenden Art benennen. Erzähler, Illustrator und Sprites folgen der neuen Auswahl ab der nächsten Antwort. Ein geöffneter Chat zeigt sie, sobald er den Chat neu lädt. Das tut er nach jeder Antwort, sodass eine Änderung während eines Zugs (durch einen Tracker-Agenten) mit dieser Antwort erscheint; eine Änderung bei ruhendem Chat erscheint mit der nächsten.

`sprites.resolve` nimmt außerdem `wardrobeItem` an, die ID des Eintrags. Sein vorhandener Ordner hat Vorrang vor `outfit`. Bei einem unbekannten Eintrag oder gelöschten Ordner bleibt der übliche Outfit-Abgleich erhalten. Es gilt dieselbe Ordnerregel wie im Chat: Outfits erlauben Ersatz für fehlende Gesichtsausdrücke, während eine Form bei einer Sprite-Art, die ihr Ordner enthält, innerhalb dieses Ordners bleibt. Die Client-Route `/api/sprites/:ownerId/match` nimmt denselben Parameter an.

Zum Beispiel kleidet ein App-Agent einen Dorfbewohner in seinem eigenen Spielstand in „Rain gear“ und zeigt das fröhliche Sprite dieses Outfits. Passt kein gespeichertes Sprite, liest er die Garderobenbilder als Referenzen für die Bildgenerierung:

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

<a id="capability-api-1838-persona-records-carry-the-card"></a>

### Capability API 1.838: Persona-Datensätze enthalten die Karte

`runtime.resources.listPersonas()` und `createPersona()` liefern eine Persona so, wie `listCharacters()` einen Charakter liefert:

- `data` ist die selbst verfasste Karte der Persona (ein CharacterData-Objekt). Name, Beschreibung, Persönlichkeit, Szenario, Beispieldialog und Tags liegen auf der obersten Ebene; Hintergrundgeschichte, Aussehen, About me, Farben, Bildaussehen und die Statusleisten (`personaStats`) liegen in `data.extensions`.
- `comment`, `avatarPath`, `isActive` (der gespeicherte Text `"true"` / `"false"`), `createdAt` und `updatedAt` liegen im Datensatz.
- `data.avatarPath` wiederholt den `avatarPath` des Datensatzes, sodass ein Paket, das noch die flache Zeile liest, den echten Porträtpfad behält. Es ist eine Kompatibilitätskopie und kein Teil der Karte: Lies `avatarPath` aus dem Datensatz.

Vor 1.838 war `data` die flache Persona-Zeile (`data.appearance`, `data.tags` als JSON-Text). Lies beide Formen und bevorzuge die Datensatzfelder und `data.extensions.<key>`, damit eine Paketversion auf älteren und neueren Engines funktioniert. Die Schreibaufrufe (`createPersona`, `updatePersona`) nehmen dieselben Felder wie zuvor.

<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>

### Capability API 1.858: Sprechtext so bereinigen wie Speak

`services.tts.ttsService.cleanSpeechText(text)` liefert den Text einer Zeile so, wie er gesprochen werden soll: bereinigt nach den gespeicherten Text-to-Speech-Einstellungen des Nutzers. Speak und die automatische Wiedergabe schicken jede Zeile durch dieselbe Bereinigung. Ein Paket, das seine eigenen Zeilen mit `speak` oder `speakSequence` vertont, überspringt damit alles, was der Nutzer dort ausgeschlossen hat, etwa Text in eckigen Klammern, Tag-Inhalte und Codeblöcke, und lässt Markdown und Szenen-Tags weg. Bleibt nichts zu sagen, liefert die Methode `""`; überspring diese Zeile dann.

- Die Methode ist synchron. Sie liest die Einstellungen, die Speak schon geladen hat, und ruft nie den Server auf. Bis diese geladen sind, gelten die Standardeinstellungen.
- Das Ergebnis ist reiner Text in einer einzigen Zeile, für die Synthese bestimmt. Zeig weiterhin den Originaltext an.
- Sie bereinigt nur Text. Sie sucht keine Dialoge für **Only read dialogues** (nur Dialoge vorlesen) heraus, teilt eine Antwort nicht nach Sprechern auf und wählt keine Stimmen; das erledigt Speak getrennt. Ist **Only read dialogues** eingeschaltet, liefert `cleanSpeechText('She walks. "Hello."')` trotzdem die Erzählung. Ein Paket, das Erzählung vertont, entscheidet also selbst, ob es sie überspringt.
- Übergib den bereinigten Text sowohl an `prepareAudio` als auch an das spätere `speak` oder `speakSequence`. Der Cache findet einen Clip allein über seinen `cacheKey`, ein aus dem Rohtext vorbereiteter Clip würde also anstelle der bereinigten Zeile abgespielt.

Dafür ist keine Berechtigung nötig. Ältere Engines haben die Methode nicht, prüfe also `typeof ttsService.cleanSpeechText === "function"` und behalte deine eigene Bereinigung als Fallback. Deklariere 1.858 nur, wenn das Paket ohne sie nicht funktioniert.

<a id="capability-api-1835-prepare-voice-clips-ahead"></a>

### Capability API 1.835: Sprachclips vorab erstellen

`services.tts.ttsService.prepareAudio(text, options?)` erstellt den Clip einer Zeile im gemeinsamen Audio-Cache, ohne ihn abzuspielen. Rufe es mit demselben Text und denselben Optionen auf, die ein späteres `speak` oder `speakSequence` verwendet: `cacheKey`, `cacheAliases`, `voice`, `speaker`, `tone` und `audioConnectionId`. Dieser Aufruf spielt dann sofort ab, ohne zweite Synthese.

- Ein Clip, der schon im Cache liegt oder gerade von einem anderen Aufruf erstellt wird, wird nicht noch einmal erstellt.
- Die Wiedergabe wird nie gestoppt oder verändert, ein Paket kann also die nächsten Zeilen vorbereiten, während eine läuft.
- Eine Zeile ohne Text oder ohne `cacheKey` wird übersprungen, denn nichts könnte ihren Clip finden.
- `options.signal` beendet nur das Warten. Die bereits gesendete Synthese läuft weiter und wird zwischengespeichert, außer `abortCacheGenerationOnAbort` ist gesetzt.

Dafür ist keine Berechtigung nötig. Ältere Engines haben die Methode nicht, prüfe also `typeof ttsService.prepareAudio === "function"` und vertone Zeilen weiterhin, sobald sie erscheinen. Deklariere 1.835 nur, wenn das Paket ohne sie nicht funktioniert.

### Capability API 1.834: gespeicherte Sprites und die Regel zur Bildauswahl

`api.runtime.sprites` liest die gespeicherten Sprites eines Charakters oder einer Persona, damit ein Paket vorhandene Bilder des Nutzers verwendet, bevor es neue zeichnet. Dafür ist keine Berechtigung nötig. Ältere Engines bieten die API nicht an; prüfe deshalb, ob sie vorhanden ist.

- `list(ownerId)`: jedes gespeicherte Sprite als `{ handle, kind, name, label, folder, url, mimeType }`. `kind` ist `"expression"` (ein Gesicht) oder `"full-body"`. `folder` ist der Sprite-Ordner, in dem es abgelegt ist; Nutzer benennen ihn oft nach einem Outfit. SVG-Sprites werden ausgelassen, da kein Bildmodell sie lesen kann.
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })`: wendet die Regel zur Bildauswahl an und prüft dabei in dieser Reihenfolge.
  1. `selected`: das Handle eines gespeicherten Sprites, das der Nutzer ausgewählt hat, etwa das Bild eines angelegten Outfits. Solange es existiert, hat es Vorrang: `{ source: "selected", sprite }`.
  2. Ein gespeichertes Sprite, das bereits das Gewünschte zeigt: `{ source: "library", sprite, match }`. Der Gesichtsausdruck (bei Ganzkörperbildern die Pose) muss über den Namen übereinstimmen, das Outfit über den Ordnernamen oder einen Namensbestandteil (`happy_winter_coat`, siehe [Namensvarianten](../characters/sprites.md#name-variants)). Ohne Gesichtsausdruck passt das Standardbild des Outfits (neutral, idle, default). Der richtige Gesichtsausdruck in einem anderen Outfit gilt nicht als Treffer.
  3. Gespeicherte Sprites als Vorlage zum Zeichnen: `{ source: "reference", references }`, bis zu `maxReferences` (1 bis 4, standardmäßig 4), die besten zuerst: die Bilder des Outfits, der Gesichtsausdruck in einem anderen Outfit, dann das Standardgesicht und das Standard-Ganzkörperbild. Lies sie mit `read` und übergib sie als `referenceImages` an `integrations.images.generate`.
  4. `{ source: "none" }`: anhand der Charakterbeschreibung zeichnen.
- `read(ownerId, handle)`: `{ base64, mimeType, transparent }`, oder null, wenn das Sprite nicht mehr vorhanden ist. `transparent` gibt an, dass das Bild bereits einen transparenten Hintergrund hat. Lass es deshalb unverändert und schicke es nicht durch die Hintergrundentfernung.

Bilder, die das Paket selbst für eine ausdrückliche Auswahl vorhält, etwa Outfits in Otome Hearth oder saisonale Kleidung in Life Sim, haben vor all dem Vorrang und brauchen keinen Aufruf. Eine Client-Ansicht erhält dieselbe Antwort über `GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat`.

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

<a id="capability-api-1816-animated-gif-images"></a>

### Capability API 1.816: animierte GIF-Bilder

`images.generate` nimmt in der Anfrage `animation: { frameCount?, frameDurationMs? }` an und liefert dann ein einzelnes GIF in Endlosschleife: `mimeType: "image/gif"`, `ext: "gif"`, das `images.save` als `.gif`-Datei speichert. `{}` nutzt die Standardwerte der Engine, 9 Frames zu je 200 ms. Die Engine begrenzt `frameCount` auf 2 bis 12 und `frameDurationMs` auf 20 bis 2.000 in Schritten von 10 und wählt die Frame-Größe selbst: den kleinsten gültigen Frame im Format, das `width` und `height` vorgeben, etwa 816x816 für ein Quadrat oder 608x1088 für 9:16. Zwölf Frames dieser Größe bleiben unter den von OpenAI dokumentierten 8.294.400 Pixeln.

GIFs erzeugt nur GPT Image 2.6 Flare oder Sunburst (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`) über eine OpenAI-Verbindung. Ein GIF entsteht allein aus dem Prompt: OpenAI erzeugt GIFs nur über `/v1/images/generations`, und dieser Endpunkt nimmt kein Bild an. Die Engine lehnt die folgenden Anfragen ab, noch bevor ein Platz in der Warteschlange belegt oder ein kostenpflichtiger Aufruf gesendet wird. Der Fehler hat den `code` `"animation-unsupported"`:

- Eine Verbindung, die keine GIFs erzeugen kann (ChatGPT (Codex login), OpenRouter, NanoGPT, ToAPIs oder jeder andere Dienst und jedes andere Modell): „This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection.“
- Ein Bild, also ein nicht leeres `referenceImage` oder ein nicht leerer Eintrag in `referenceImages`, oder `referenceIsCanvas: true`: „A GIF is drawn from the prompt alone, so it can't start from a picture.“

Ein leeres Array `referenceImages` oder ein leerer String zählt nicht als Bild. `POST /api/characters/avatar-generation` nimmt im Body dasselbe Feld `animation` an und beantwortet diese Ablehnungen mit 400 `{ error, code: "animation-unsupported" }`. Andernfalls ist das `image` der Antwort eine `data:image/gif;base64,…`-URL.

Antwortet ein Dienst auf eine GIF-Anfrage mit einem Standbild, schlägt die Anfrage mit „The image service sent back a still picture instead of a GIF.“ fehl. Diese Antwort wurde bereits bezahlt, deshalb zählt sie als fehlgeschlagener Versuch, und die Ausweichverbindung der Anfrage wird einmal versucht, wenn sie GIFs erzeugen kann. Eine Ausweichverbindung, die keine GIFs erzeugen kann, wird übersprungen. Die eigenen Parameter der Verbindung können Optionen wie `complexity` ergänzen und `quality` setzen, so wie bei Standbildern. Modell, Größe oder Frames können sie aber nicht ändern, und `background`, `output_compression`, `stream`, `partial_images`, `response_format` oder `prompt_rewriter` können sie nicht hinzufügen. Eine GIF-Anfrage sendet `quality` nur, wenn der Wert `low`, `medium`, `high`, `xhigh` oder `max` ist; beim Standard (Auto) lässt sie das Feld weg, sodass der Standard von OpenAI gilt.

Eine ältere Engine ignoriert `animation` und erzeugt ein Standbild, für das du trotzdem bezahlst. Prüfe die Engine, bevor du ein GIF anforderst, damit du nicht für ein unerwünschtes Standbild bezahlst:

- Ein Client-Bundle liest `__MARINARA_HOST__.capabilityApi`.
- Ein Serverpaket liest `api.runtime.capabilityApi`, neu in 1.816. Ältere Engines lassen es weg, ein fehlender Wert bedeutet also eine ältere Engine.

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

Fang auf einer Engine mit 1.816 `code === "animation-unsupported"` ab, um stattdessen ein Standbild zu zeichnen. Deklariere 1.816 nur, wenn das Paket ohne GIFs nicht funktioniert. Eine Berechtigung ist nicht nötig.

<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>

### Capability API 1.817: einem Paket mitteilen, dass ein Chat verzweigt wurde

Der Dienst `long-term-memory:runtime` kann eine optionale Methode `chatBranched({ chatId, parentChatId })` hinzufügen.
Die Engine ruft sie einmal auf und wartet auf sie, wenn ein Chat verzweigt wird: nachdem die Verzweigungsroute fertig kopiert hat (Nachrichten,
Metadaten und Snapshots) und bevor sie den neuen Chat zurückgibt. Die Nachrichten der Verzweigung und die Metadaten `branchParentChatId`
sind innerhalb des Aufrufs also schon lesbar. Ein Paket kann damit die Kopie korrigieren, bevor jemand sie liest.

Fehler und Aufrufe, die länger als einige Sekunden dauern, werden protokolliert und verworfen; die Verzweigung wird so oder so zurückgegeben. Ohne
die Methode ändert sich nichts. Ältere Engines rufen sie nie auf, das Paket muss also auch ohne den Aufruf
auskommen. Eine Berechtigung ist nicht nötig.

### Capability API 1.818: Embeddings aus einer vom Paket gewählten Verbindung

`api.runtime.embeddingsFor(connectionId)` liefert Embeddings aus einer Quelle, die eine eigene Einstellung des Pakets nennt, statt aus der Agentenverbindung, der `resolveEmbeddings()` folgt. Anders als `resolveEmbeddings()` greift es nie auf den appweiten Standard **Embeddings** zurück.

| `connectionId` | Liefert |
| --- | --- |
| `null` | Den eingebauten lokalen MiniLM-Embedder. |
| Eine Verbindungs-ID | Die eigene Embedding-Quelle dieser Verbindung: ihren **Embedding provider**, ihre **URL des Embedding-Endpunkts** und ihr Embedding-Modell, wie **Embedding testen** sie ermittelt. |
| Eine ID ohne zugehörige Verbindung oder eine Verbindung ohne nutzbare Embedding-Quelle | `null`. Der Fall wird protokolliert und der Aufruf abgeschlossen; es wird kein Fehler geworfen. |

Der zurückgegebene Host hat dieselbe Form wie bei `resolveEmbeddings()`: `spaceId`, `label` und `embed(texts, signal?, inputType?)`, mit denselben Grenzen (128 Texte, zusammen 200.000 Zeichen) und dem Eingabetyp aus 1.68. Bei einem fehlgeschlagenen Aufruf liefert `embed` den Wert `null`. Jede Quelle hat ihre eigene `spaceId`. Erzeuge deshalb die Embeddings gespeicherter Vektoren neu, wenn sich die Einstellung ändert.

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

Ältere Engines lassen die Methode weg. Prüfe deshalb vor dem Aufruf, ob sie existiert, und nutze eine Ausweichlösung wie im Beispiel. Deklariere 1.818 nur, wenn das Paket ohne sie nicht funktioniert. Eine Berechtigung ist nicht nötig.

<a id="capability-api-1820-showing-a-package-in-agent-activity"></a>

### Capability API 1.820: ein Paket in der Agentenaktivität anzeigen

Der Slot `chat-activity` fügt eine eigene Karte in das Panel Agentenaktivität eines Chats ein, das über das Symbol für Agentenaktivität
geöffnet wird, in der Chat-Seitenleiste und im Tracker-Panel. Deklariere ihn in `contributions.slots` und registriere eine Ansicht `activity`;
die Engine hängt für jedes aktive Paket ein Element ein, sofern es einen Client-Einstiegspunkt hat und im Chat läuft
(die Paket-ID steht unter den aktivierten Agenten des Chats). Es erscheint nach Status und Ausgaben der Agenten und vor
den gespeicherten Ausgaben eigener Agenten.

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

Das Element erhält `chatId` und `onOpenAgentSettings()`, das die eigene Agentenseite des Pakets öffnet, sowie die üblichen
Props für Capability-Identität und Lokalisierung. Die Engine fügt keinen Rahmen um das Element hinzu: Zeichne deine eigene Karte und zeige nichts an,
wenn es nichts zu zeigen gibt. Sobald dein Client-Code geladen ist, braucht ein leeres Element keinen Platz. Solange eine Paketkarte
eingehängt ist, zeigt das Panel „No agent activity yet“ nicht an. Zeichne bei Bedarf eine eigene Zeile für den Leerlauf.

Die Versionsdeklaration ist erforderlich: Eine Engine vor 1.820 lehnt das Manifest ab. Ein Paket, das `chat-activity` deklariert, deklariert deshalb
1.820.

#### Anzeigen, dass ein Paket arbeitet oder Aufmerksamkeit braucht

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })` aktiviert das Symbol für Agentenaktivität
dieses Chats (`packageId` ist die `id` deines Manifests), wo immer es steht (in der Chat-Seitenleiste, ihrem ausgelagerten Fenster und im Tracker-Panel). Solange ein
Paket `busy: true` meldet, dreht sich das Symbol wie bei den eigenen Agenten des Chats; `alert: true` zeigt seinen Punkt an. Ein
weggelassenes Feld behält seinen Wert, und ein Eintrag mit zweimal false wird entfernt. Signale werden je Chat gespeichert, sodass beim Chatwechsel
nur die Signale dieses Chats erscheinen.

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

Die Engine löscht ein Signal nie von selbst, auch nicht, wenn dein Element `activity` ausgehängt wird (das Symbol ist am wichtigsten,
während das Panel geschlossen ist): Du musst es selbst löschen. Ein Neuladen oder `reset()` löscht alles. Ein Chatwechsel lässt es bestehen. Ein arbeitendes oder Aufmerksamkeit meldendes
Paket zählt ebenfalls als Aktivität, sodass das Panel „No agent activity yet“ nicht anzeigt. Kombiniere das Signal mit einer Karte `activity`,
damit das Panel etwas anzeigen kann. Ältere Engines
lassen die Methode weg. Prüfe deshalb wie oben, ob sie existiert. Deklariere 1.820 nur, wenn das Paket ohne sie nicht funktioniert.
Eine Berechtigung ist nicht nötig.

### Capability API 1.833: World-State-Snapshots eines Chats auflisten

`persistence.getGameState(chatId)` liefert nur den neuesten festgeschriebenen World State. `persistence.listGameStates(chatId)`
liefert den festgeschriebenen Snapshot des aktiven Swipes jeder Nachricht in Nachrichtenreihenfolge, jeweils im selben Record-Format wie
`getGameState`. Ein Paket kann so für jede Nachricht das Datum innerhalb der Geschichte lesen, das der Tracker gespeichert hat,
statt ein Modell danach im Text suchen zu lassen.

Ausgelassen werden Nachrichten ohne festgeschriebenen Snapshot, Snapshots eines Swipes, den der Nutzer nicht behalten hat,
Snapshots gelöschter Nachrichten und Snapshots ohne Nachrichtenzuordnung. Deshalb kann der letzte Eintrag von `getGameState` abweichen.
Wie `getGameState` braucht die Methode die Berechtigung `chat-read` und liest nur Daten. Ältere Engines bieten die Methode
nicht an; prüfe deshalb wie oben, ob sie vorhanden ist. Deklariere 1.833 nur, wenn das Paket ohne sie nicht funktioniert.

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

<a id="capability-api-1391-advanced-memory-scene-summaries-and-the-memory-block"></a>

### Capability API 1.391: Szenenzusammenfassungen von Advanced memory und der Erinnerungsblock

`persistence.listChatSummaries(chatId)` gibt außerdem `advancedMemory` zurück: die aktivierten, fertiggestellten
Szenenzusammenfassungen von Advanced memory für den Chat, in der Reihenfolge, in der sie geschrieben wurden; eine erneut zusammengefasste Szene rückt ans Ende.
Verwende deshalb `startMessageId` für die Reihenfolge der Handlung. Jede Zusammenfassung hat die Felder `id`, `sceneId`, `kind` (`"scene"`), `title`,
`content`, `timeline`, `startMessageId`, `endMessageId`, `audienceCharacterIds`, `sourceFingerprint`,
`updatedAt` und `memory`. Ältere Chats können mehrere Kopien einer Szene mit derselben `sceneId` enthalten.
Datensätze für konstante und temporäre Zusammenfassungen, Auszüge und Charaktererinnerungen werden nicht aufgelistet.

Der Dienst `long-term-memory:runtime` kann eine optionale Methode `summaryMemoryInstruction()` hinzufügen, die
einen Absatz oder `null` zurückgibt. Wenn der Chat Long-Term Memory als aktiven Agenten aufführt, hängt die Engine
diesen Absatz an jede Anfrage für eine Szenenzusammenfassung im ersten Durchlauf an (bei einer in mehrere Teile aufgeteilten Szene für jeden Teil)
und fordert einen `"memory"`-String in derselben JSON-Antwort an. Sie speichert diesen String unverändert und gibt ihn als `memory` zurück; die Engine parst
ihn nie, sein Format liegt also in der Verantwortung des Pakets. Eine in mehreren Teilen zusammengefasste Szene erhält die Blöcke aller Teile,
getrennt durch eine Leerzeile; die Anfragen zum Zusammenführen bekommen die Blöcke nie zu sehen. Der Absatz ist auf 4,000
Zeichen begrenzt.

`memory` ist `null`, wenn die Antwort keinen Block enthielt, nachdem der Nutzer die Zusammenfassung von Hand bearbeitet hat und bei Datensätzen,
die vor 1.391 geschrieben wurden. Ohne die Methode oder in einem Chat, der Long-Term Memory nicht aufführt, bleibt die Anfrage
für die Zusammenfassung unverändert.

Der Block ist ein einzelner, flacher String, der auf Grundlage der gesamten Szene geschrieben wird, einschließlich Nachrichten, die manche Teilnehmer nie
gesehen haben; anders als der Rückblick hat er keine Abschnitte für einzelne Leser. Ein Paket, das einem Charakter Erinnerungen zeigt, muss
die Datensätze selbst anhand von `audienceCharacterIds` filtern.

Ältere Engines geben `advancedMemory` nicht zurück: Prüfe, ob es vorhanden ist, oder deklariere 1.391.

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390: Die Engine zeichnet den Kopfbereich einer Agentenseite

Ein Paket mit `contributions.agentDetail` kann `"header": "engine"` festlegen. Die Engine zeichnet dann denselben Kopfbereich wie auf allen anderen Agentenseiten: Zurück, das Store-Banner und Logo, den Namen, den Aktiv-Schalter für den geöffneten Chat, die Buch-Schaltfläche **Lies, wie dieser Agent funktioniert** (seit 1.846) und „Paket verwalten“. Die `detail`-Ansicht erhält zwei zusätzliche Props: `engineHeader: true` und `headerSlot`, ein Element im Aktionsbereich des Kopfbereichs. Blende deinen eigenen Kopfbereich aus, wenn `engineHeader` gesetzt ist, und rendere zusätzliche Schaltflächen im Kopfbereich (zum Beispiel „Erinnerungen hinzufügen“ oder Hilfe) mit einem React-Portal oder `appendChild` in `headerSlot`. `headerSlot` ist beim ersten Rendern `null`; warte daher auf die nächste Aktualisierung der Props. Ohne das Flag behält das Paket wie bisher die ganze Seite. Deklariere Capability API 1.390, wenn du es festlegst.

<a id="capability-api-1389-hide-or-show-messages-from-the-ai"></a>

### Capability API 1.389: Nachrichten vor der KI verbergen oder wieder einblenden

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)` verbirgt Nachrichten eines Chats vor der KI
oder macht sie wieder sichtbar, so wie die Zusammenfassung der Engine mit **Hide summarised messages** (zusammengefasste Nachrichten ausblenden).
Die Methode braucht die Berechtigung `chat-write` und ändert die Nachricht und jeden Swipe. Wird der Chat nicht gefunden, wird der Aufruf abgelehnt.

- IDs, die nicht zu Nachrichten dieses Chats gehören, werden ignoriert.
- Eine Nachricht, deren Sichtbarkeit der Nutzer von Hand gesetzt hat, wird nie geändert.
- Die Methode liefert die IDs zurück, deren Markierung dieser Aufruf geändert hat. Eine bereits verborgene Nachricht (etwa durch die Zusammenfassung)
  wird nicht zurückgegeben. Speichere deshalb die zurückgegebenen IDs und blende später nur diese wieder ein.

Ältere Engines haben diese Methode nicht: Prüfe, ob sie existiert, oder deklariere 1.389.

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

<a id="capability-api-1388-a-service-only-the-engine-can-read"></a>

### Capability API 1.388: Ein Dienst, den nur die Engine lesen kann

Jeder Dienst, den ein Paket registriert, kann von jedem anderen Paket über `runtime.services.get(key)` gelesen werden.
Ein Dienst, der nur für die Engine gedacht ist, etwa eine Laufzeit, die die Engine während der Generierung aufruft, erhält ein drittes Argument:

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

Die eigene Dienstabfrage der Engine gibt ihn weiterhin zurück. `runtime.services.get` liefert dafür jedem Paket `null`, auch dem Besitzer.
Beim Freigeben des Dienstes wird das Flag gelöscht, sodass der Schlüssel ohne dieses Flag erneut registriert werden kann. Eine Engine älter als
1.388 ignoriert das Argument, der Dienst bleibt dort also lesbar. Verlass dich bei älteren Engines nicht auf `hostOnly`, um Daten geheim zu halten.

<a id="capability-api-1387-read-a-chats-summaries"></a>

### Capability API 1.387: Zusammenfassungen eines Chats lesen

`persistence.listChatSummaries(chatId)` liefert die Zusammenfassungen, die die Engine für einen Chat aufbewahrt. Ein Paket muss sie dadurch nicht aus den Metadaten des Chats auslesen. Die Methode braucht wie `listMessages` die Berechtigung `chat-read` und liefert Kopien:

- `day` und `week`: Conversation-Zusammenfassungen nach Datum (`"DD.MM.YYYY"`, eine Woche nach ihrem Montag), jeweils als `{ summary, keyDetails }`.
- `rolling`: die Einträge der fortlaufenden Zusammenfassung in der Reihenfolge des Chats, einschließlich deaktivierter Einträge (prüfe `enabled`). Hat ein Chat nur die ältere einzelne Zusammenfassung, wird sie als ein Eintrag mit `origin: "legacy"` gelesen, datiert auf den Zeitpunkt der letzten Aktualisierung des Chats.
- `gameSessions`: die Zusammenfassung jeder bisherigen Sitzung eines Spiels. Jeder Eintrag ist vollständig: Ein fehlendes Textfeld wird als `""` gelesen, eine fehlende Liste als `[]`, eine ältere Liste `revelations` wird mit `keyDiscoveries` zusammengeführt, und ein fehlendes `sessionNumber` entspricht der Position des Eintrags (ab 1). Ein Eintrag ohne Datum erhält den Zeitpunkt der letzten Aktualisierung des Chats.

Für einen Chat ohne Zusammenfassungen oder einen nicht gefundenen Chat werden leere Werte zurückgegeben. Ältere Engines haben diese Methode nicht: Prüfe, ob sie existiert, oder deklariere 1.387.

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

<a id="capability-api-1386-open-a-connection-and-raw-generation-for-packages"></a>

### Capability API 1.386: Verbindungen öffnen und direkte Textgenerierung für Pakete

Die Browseransicht erhält `openConnection(connectionId)`. Damit öffnet sie den Verbindungseditor für diese gespeicherte Verbindung. Ein Paket mit Verbindungsauswahl kann so **Edit connection** (Verbindung bearbeiten) anbieten, statt eigene Anbietereinstellungen zu bauen. Beim Schließen des Editors kehrt Home zur Registerkarte des Pakets zurück; beim Verlassen auf anderem Weg, etwa durch Öffnen eines Chats, nicht. Im Desktop-Layout werden Home und die Paketansicht währenddessen ausgehängt: Speichere vorher die Eingaben. Prüfe vor dem Anzeigen der Schaltfläche, ob `openConnection` vorhanden ist; ältere Engines bieten die Funktion nicht.

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

Ein Browserpaket kann auch ohne eigenen Serverteil mit einer gespeicherten Verbindung Text erzeugen: über `POST /api/generate/raw` im API-Client des Hosts, der die CSRF- und Admin-Header ergänzt.

- `connectionId`: die gespeicherte Verbindung. Ihre Parameter gelten; `parameters` (`temperature`, `maxTokens`, `maxContext`, `topP`, `topK`, `minP`, `frequencyPenalty`, `presencePenalty`, `reasoningEffort`, `verbosity`, `serviceTier`, `customParameters`, `enabledParameters`) überschreibt sie feldweise.
- `messages`: 1 bis 200 Nachrichten der Form `{ role: "system" | "user" | "assistant", content }`. Aufeinanderfolgende Nachrichten derselben Rolle werden zusammengeführt; der Prompt wird wie bei Engine-eigenen Generierungen an den Modellkontext angepasst.
- `streaming`: `true` liefert Server-Sent Events; andernfalls lautet die Antwort `{ content, runId }` oder `{ aborted: true, runId }`.
- `runId`: deine Kennung für den Lauf. `POST /api/generate/raw/abort` mit `{ runId }` beendet ihn, ebenso das Schließen der Anfrage.
- `debugMode` (1.386): Übergib `debugMode` aus der Browseransicht. Ist es true oder läuft der Server mit `DEBUG_AGENTS`, protokolliert er die endgültigen Nachrichten an den Anbieter und die Antwort. Der Anfrageinhalt wird strikt geprüft; ältere Engines lehnen das Feld ab. Sende es daher nur bei true aus einem Paket, das 1.386 deklariert.

Die Ereignisse sind `raw_started` (`{ runId }`), `token` (das nächste Textstück), `result` (`{ content }`, der vollständige Text), `aborted`, `error` (die Meldung), `fallback_used`, wenn stattdessen die Ausweichverbindung der Engine geantwortet hat, und `done`, immer zuletzt.

<a id="capability-api-150-professor-mari-actions"></a>

### Capability API 1.50: Aktionen für Professor Mari

Ein Paket mit der neuen Berechtigung `mari-actions` kann Professor Mari benannte Aktionen anbieten. Es registriert einen Dienst unter seiner eigenen ID. Maris Tool `package_service` listet die angebotenen Aktionen auf und führt eine aus, wenn der Nutzer darum bittet.

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

Wichtige Regeln:

- Der Schlüssel muss `mari-actions:<package-id>` des registrierenden Pakets sein. Ohne Berechtigung oder unter einer fremden Paket-ID schlägt die Registrierung mit einem Fehler fehl. Eine von Mari ausgeführte Aktion gehört damit immer zum genannten Paket.
- `list()` liefert Einträge `{ name, summary?, inputs? }`. Namen bestehen aus 1 bis 80 Buchstaben, Ziffern, `.`, `_` oder `-`; andere Einträge werden nicht angezeigt. Mari liest `summary` und `inputs`, also formuliere sie verständlich. Nur die ersten 50 Aktionen sind sichtbar und ausführbar. Mari sieht höchstens 40 Eingaben pro Aktion; Eingabenamen werden bei 80 und Texte bei 300 Zeichen gekürzt. `list()` muss innerhalb von 5 Sekunden antworten, sonst werden die Aktionen des Pakets ausgelassen.
- `run(name, input, { signal })` wird nur mit einem gelisteten Namen und einem einfachen JSON-Objekt mit höchstens 64.000 Zeichen aufgerufen. Die Eingabe stammt von einem Modell: Prüfe sie vor jeder Aktion gegen dein eigenes Schema. Antworte mit `{ ok: true, value }` oder `{ ok: false, status?, error }`; Mari sieht die ersten 2.000 Zeichen des Fehlertexts. `signal` bricht ab, wenn der Nutzer Mari stoppt oder 5 Minuten vergehen. Dann wartet die Engine nicht länger; beende auch deine Arbeit.
- Die Engine entfernt Daten-URLs aus `value`, bevor Mari es liest, und kürzt lange Antworten. Gib IDs und kurzen Text zurück, keine Dateien.
- Auflisten ist schreibgeschützt. Jede Ausführung gilt in Maris Permissions mode als Änderung: Plan lehnt sie ab, Manual wartet auf Accept des Nutzers. Die Engine kann Paketaktionen weder vorschauen noch zurücknehmen, deshalb erscheint keine Änderungskarte mit der Schaltfläche **Undo** (Rückgängig). Biete bei schwer umkehrbaren Änderungen eine eigene Rückgängig-Aktion an. Deshalb lehnt Plan auch rein lesende Aktionen ab.
- Deaktivieren oder Entfernen des Pakets entfernt seine Aktionen.

`mari-actions` wird abgelehnt, wenn das Manifest eine `capabilityApi` vor 1.50 deklariert.

### Capability API 1.36: Errungenschaften aus Paketen

Ein Paket mit der neuen Berechtigung `achievements` kann dem Panel **Achievements** (Errungenschaften) auf dem Home-Bildschirm Abzeichen hinzufügen, ihren Freischaltstatus lesen und sie freischalten. Das Panel zeigt sie nach den Engine-eigenen Abzeichen in einem Abschnitt mit dem Paketnamen als Überschrift.

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

Diese Regeln solltest du kennen:

- IDs erhalten den Namensraum `<packageId>.<id>`. Eine mitgelieferte ID enthält keinen Punkt, sodass die beiden nicht kollidieren können. Der Host akzeptiert die lokale ID oder die ID mit Namensraum und lehnt jede ID ab, die das Paket nicht selbst registriert hat.
- `unlock(id)` liefert nur bei dem Aufruf `true`, der das Abzeichen freigeschaltet hat. `isUnlocked(id)` und `list()` lesen den Zustand; `list()` liefert die eigenen Abzeichen des Pakets samt Fortschritt.
- Den Zähler verwaltet das Paket. Ein Abzeichen mit Zielwert deklariert `target` und einen Callback `readProgress` – entweder beide Angaben oder keine von beiden. Sobald der Zähler den Zielwert erreicht, schaltet die Engine das Abzeichen im selben Durchlauf wie ihre eigenen gestuften Abzeichen frei. Bewahre den Zähler im Persistenz-Host auf. Ein Callback, der einen Fehler auslöst oder nicht innerhalb von **2 Sekunden** abschließt, meldet null und wird protokolliert. Wie bei Tools begrenzt das nur asynchrones Warten: Synchrone Arbeit, die die Ereignisschleife blockiert, lässt sich nicht unterbrechen.
- `iconPath` ist ein Pfad innerhalb des Asset-Stammverzeichnisses des Pakets und wird über die Route für Paket-Assets ausgeliefert. Eine gesperrte Karte zeigt weiterhin das Schloss. Lädt das Bild nicht, verwendet die Karte stattdessen `icon` (Standard: `trophy`).
- `title` und `description` sind die Anzeigetexte. Ein Sprachpaket kann sie über `capabilityAchievements.<packageId>.<id>.title` und `.description` überschreiben.
- Höchstens **32 Abzeichen pro Paket**. Enthält eine Registrierungsgruppe auch nur einen ungültigen Eintrag, wird keiner ihrer Einträge registriert.
- Deaktivieren oder Entfernen des Pakets blendet seine Abzeichen aus. Freischaltungen bleiben wie bei den Engine-eigenen Abzeichen erhalten und erscheinen wieder, wenn das Paket zurückkehrt.

`api.registerAchievements` und `api.runtime.achievements` gibt es erst ab dieser Engine-Version. Ein Paket, das sie nutzt, deklariert daher `capabilityApi` 1.36.

<a id="capability-api-135-agent-home-widgets"></a>

### Capability API 1.35: Home-Widgets für Agenten

Ein Agentenpaket kann bis zu drei Karten für das Home-Widget-Raster anbieten. Die Engine platziert sie nie selbst: Nutzer fügen sie im Fenster **Home widgets** (Startseiten-Widgets) hinzu, blenden sie aus und stellen sie wieder her. Dort sind sie unter dem Agenten gruppiert; sortiert werden sie durch Ziehen auf der Startseite. Raster, Rahmen und Layout gehören der Engine; den Karteninhalt bestimmt das Paket.

Deklariere den Slot `home-widget` zusammen mit den Widget-Definitionen:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id` ist kleingeschriebener Kebab-Case mit höchstens 64 Zeichen und innerhalb des Pakets eindeutig.
- `label` (1–80 Zeichen) ist der Text im Fenster **Home widgets**, und `description` (höchstens 200) wird an die Karte übergeben. Ein Sprachpaket kann sie über `localizations.<locale>.homeWidgets.<id>.label` und `.description` überschreiben.
- `size` ist `compact` oder `large`. Große Widgets belegen mehr Rasterfläche.
- `icon` ist einer der Engine-Icon-Namen (`activity`, `bell`, `calendar`, `chart`, `circle`, `clock`, `file`, `flame`, `heart`, `image`, `list`, `message`, `sparkles`, `star`, `zap`). `iconPath` ist eine Paketgrafik (`gif`, `jpg`, `jpeg`, `png`, `webp`) und muss in `files[]` stehen.
- `accent`, `surface` und `header` wählen Darstellungsvorlagen der Engine.

Die Installation wird abgelehnt, wenn das Paket kein `agent` mit `ui`-Berechtigung und Client-Einstiegspunkt ist, Slot und `homeWidgets` nicht gemeinsam deklariert sind, zwei Widgets dieselbe ID haben oder `capabilityApi` älter als 1.35 ist.

Die Engine bindet das Client-Element des Pakets mit `view="widget"` ein. Neben `packageId`, `packageVersion` und `localization` enthält `capabilityProps`:

- `widgetId`, `widgetLabel`, `widgetDescription`, `widgetIcon`, `widgetIconPath`, `widgetAccent`, `widgetSurface` und `widgetHeader`: die Definition der angezeigten Karte, damit ein Bundle alle seine Widgets darstellen kann.
- `active`: nur `true`, solange Home angezeigt wird und die Karte sichtbar ist. Bei `false` Polling und Animation pausieren.
- `onOpenNoodle()`: öffnet den eigenen Home-Browser-Tab des Pakets. Trotz des Namens funktioniert es für jedes Paket mit dem Slot `home-browser-tab`. Ohne diesen Tab tun diese Funktion und `onOpenPost` nichts.
- `onOpenPost(id)`: öffnet den eigenen Home-Browser-Tab bei einem Eintrag. `id` ist ein String mit höchstens 128 Zeichen; alles andere wird ignoriert. Das Element mit `view="browser"` erhält dann `focusPostId: id`. Nach dem Anzeigen soll es `onFocusPostHandled()` aufrufen, damit der Tab den Eintrag nicht erneut fokussiert. Wechsel auf einen anderen Tab verwerfen ausstehenden Fokus.

Ein Widget ist eine kleine Ansicht des Agenten, keine zweite Kopie. Halte es klein und leite den Nutzer für alles Größere in den Browser-Tab weiter.

### Capability API 1.34: Kreaturen mit eigenem Charakterbogen

Eine Bestiariumskreatur darf einen `sheet` enthalten: einen auch unvollständigen Charakterbogen mit den Feldern des Regelsatzes. Der Kampf baut die Kreatur genauso auf wie ein Gruppenmitglied. Gesundheit, Verteidigung, Rettungswürfe, Initiative, Geschwindigkeit und die Fähigkeiten auf ihren Listen stammen aus den Deklarationen des Regelsatzes. Die Kreatur bezahlt Fähigkeiten aus ihren eigenen Pools. Neben dem Bogen darf sie weder `health`, `defense`, `initiativeModifier`, `speed`, `abilities` noch `saves` angeben; eigene Blockaktionen darf sie nicht haben:

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

Wie bei 1.27 liest die Installationsprüfung die Bytes des Regelsatzes und jeder enthaltenen Katalogdatei. Eine Bogenzeile der Kreatur kann über `_catalog: "<catalog>/<entry>"` einen Eintrag eines Katalogs referenzieren, der diese Liste befüllt. Die Engine lädt diese Kataloge zusammen mit dem Bestiarium für den Kampf. Die Versionsdeklaration ist aus demselben Grund wie bei 1.20 bis 1.33 erforderlich: Eine Engine ohne Unterstützung für den Schlüssel lehnt den ganzen strengen Katalog ab. Ein entsprechendes Paket deklariert daher 1.34. Keine Berechtigung.

### Capability API 1.33: Auslöser für Reaktionen

`mechanics.reaction` eines Katalogeintrags darf ein Objekt statt `true` sein. `on` benennt das Ereignis, das die Reaktion auslöst, `at` ihr Ziel, und `cancels` verhindert, dass die ausstehende Aktion überhaupt stattfindet:

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on` ist `aimed`, bevor etwas den Träger des Eintrags trifft, oder `harmed`, nachdem es ihn verletzt hat. Erst die Angabe von `on` fügt den Eintrag dem Reaktionsmenü für dieses Ereignis hinzu. `at` ist `source` für den Verursacher oder `chosen`, um die eigenen Ziele des Eintrags beizubehalten. Nur ein `aimed`-Eintrag darf `cancel`: Ein bereits eingetretenes Ereignis lässt sich nicht mehr abbrechen. Die Kosten einer abgebrochenen Aktion bleiben verbraucht, weil sie bezahlt wurden, bevor jemand nach einer Reaktion gefragt wurde.

`"reaction": true` sagt weiterhin nur, dass die Fähigkeit nicht im eigenen Zug genutzt wird. Das reicht nicht aus, um sie anzubieten; sie erscheint daher in keinem Menü und benötigt keine neuere Version. Die Objektform erfordert aus demselben Grund wie bei 1.20 bis 1.32 die Versionsdeklaration: Eine Engine, die sie nicht versteht, lehnt die ganze strenge Katalogdatei ab. Ein entsprechendes Paket deklariert 1.33. Keine Berechtigung.

### Capability API 1.32: Waffen, die ihre eigenen Angriffe begrenzen

Eine Angriffsquelle darf `strikesCappedBy` deklarieren, eine boolesche Spalte ihrer eigenen Liste. Ist sie in einer Zeile gesetzt, erhält diese nur einen Angriff, unabhängig von `strikes` der Liste. Eine nur einmal pro Zug feuernde Waffe bleibt damit bei einem Schuss, während die übrigen Zeilen so oft angreifen, wie der Bogen erlaubt. Dafür steht die Loading-Eigenschaft aus SRD 5.1: Beim Feuern mit Aktion, Bonusaktion oder Reaktion wird unabhängig von der gewöhnlichen Angriffszahl nur ein Geschoss abgefeuert.

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

Daneben ist `strikes` erforderlich. Ohne dieses Feld wird die Deklaration abgelehnt, weil eine Liste mit einem Angriff je Ausgabe ohnehin jede Zeile auf einen begrenzt. Die Versionsdeklaration ist aus demselben Grund wie bei 1.20 bis 1.31 erforderlich: Eine Engine ohne Unterstützung für den Schlüssel lehnt die ganze Regelsatzdatei ab. Ein entsprechendes Paket deklariert 1.32. Keine Berechtigung.

### Capability API 1.31: Generierungsdienste des Hosts

Serverpakete können über `api.runtime.integrations` die LLM-, Bild- und Videodienste der aktuellen Engine verwenden. Deklariere Capability API 1.31 im Paketmanifest und prüfe bei Aktivierung, ob der Integrationshost verfügbar ist. Ältere Engines lehnen die neuere API-Anforderung vor der Aktivierung ab. Anbieteroperationen brauchen `network`; Speichern, Vormerken und Entfernen von Medien brauchen `storage`.

- `llm.createProvider(...)` akzeptiert dieselben Verbindungseinstellungen wie die Anbieterfabrik der Engine, einschließlich eigener Anfrageparameter und Header. Der Anbieter unterstützt `chat`, `chatComplete`, `embed`, `maxContextValue` und `maxTokensOverrideValue`, gibt aber keine Zugangsdaten-Eigenschaften frei.
- `llm.localSidecar()` liefert den lokalen Sidecar-Anbieter des Hosts über dieselbe Fassade.
- `llm.withFallback(...)` umschließt einen vom selben Pakethost erzeugten Anbieter und erhält die Zugangsprüfung, Ersatzanbieter-Hinweise und Anbieterauswahl der Engine.
- `images.generate(...)` und `videos.generate(...)` verwenden die laufenden Engine-Implementierungen einschließlich Abbruch, Anfrage-Logging, Netzwerkprüfungen und Medienwarteschlangen. Reiche `signal` des Aufrufers und UI-`debugMode` weiter, falls vorhanden. Ab 1.816 fordert `animation` in einer Bildanfrage ein GIF in Endlosschleife an (siehe [Capability API 1.816](#capability-api-1816-animated-gif-images)).
- `images.save`, `images.remove`, `images.stage` und `images.sweepStaged` nutzen die sicheren Schreibvorgänge und den Lebenszyklus vorgemerkter Galeriedateien. `videos.save` und `videos.remove` verwenden den Videospeicherpfad. `images.resolveNovelAiRequestSize` nutzt die Größenanpassung des Hosts für NovelAI. Für Videodauer und öffentliche Referenz-Uploads stehen `videos.resolveDuration` und `videos.resolveReferenceUpload` bereit.
- `speech.transcribe(audio, { filename, mimeType, signal })` schickt aufgenommenes Audio an den Speech-to-Text-Server, den der Nutzer unter **Connections** in den Einstellungen der Aufgabe **Diktat (Dictation)** eingerichtet hat, und liefert das Transkript – oder `null`, solange dieser Server ausgeschaltet ist, damit das Paket bei seiner eigenen Transkription bleibt. Dabei gelten die URL-Richtlinie des Hosts (`STT_LOCAL_URLS_ENABLED`) sowie seine Größen- und Zeitlimits, und der gespeicherte Key wird nie preisgegeben. `speech` ist optional und braucht keine neuere Capability API: Prüfe `typeof api.runtime.integrations?.speech?.transcribe === "function"` und greife bei älteren Engines auf die eigene Lösung zurück.

Gemeinsame Anfrage- und Ergebnistypen exportiert `@marinara-engine/shared`. Paketabhängiger Prompt-Aufbau und Ablaufsteuerung bleiben im Paket. Rufe diese Host-Schnittstellen für Anbieterzugriffe auf, statt Engine-Dienste zu kopieren. Reine Helfer und Typen dürfen weiterhin gebündelt werden.

<a id="capability-api-1881-what-a-video-connection-makes"></a>

### Capability API 1.881: was eine Videoverbindung erzeugt

Ein Paket, das ein gespeichertes Bild aus der Global gallery mit `api.runtime.integrations.videos.animateGalleryImage` animiert, schreibt den Prompt selbst. `api.runtime.integrations.videos.describe(connectionId)` teilt ihm mit, wofür es ihn schreibt. Die Methode nimmt die ID einer gespeicherten Videoverbindung entgegen und liefert ein Promise auf ein Objekt mit diesen Feldern:

- `minSeconds` und `maxSeconds`: die kürzeste und die längste Cliplänge in ganzen Sekunden. Das sind die Längen, die `animateGalleryImage` bekommt, wenn es 1 Sekunde und wenn es 60 Sekunden anfordert. Eine Länge dazwischen kann sich noch auf die nächstgelegene ändern, die das Modell anbietet. Beide Werte sind gleich, wenn der Dienst aus einem Bild nur Clips einer einzigen Länge erzeugt.
- `promptMaxLength`: die Höchstzahl an Zeichen eines Prompts, die beim Dienst ankommen. Einen längeren Prompt kürzt die Engine, und `animateGalleryImage` lehnt einen Prompt mit mehr als 20.000 Zeichen ab.
- `startsFromPicture`: `false`, wenn der Clip nicht mit dem Bild beginnt. Möglicherweise nimmt das Modell kein Bild an oder nutzt es nur als Referenz, oder der ComfyUI- oder SwarmUI-Workflow hat keinen Platz dafür. Beschreibe dann im Prompt die ganze Szene.
- `instructions`: die **Video prompting instructions** (Anweisungen für Video-Prompts), die der Nutzer bei dieser Verbindung eingetragen hat, oder `""`. Sie sind für das Modell gedacht, das den Prompt schreibt. Gib sie also an dieses Modell weiter und kopiere sie nicht in den Prompt.

Die Methode braucht nur die Berechtigung `network`: Sie öffnet kein Bild, fragt aber möglicherweise bei OpenRouter oder Atlas Cloud nach, was das Modell annimmt. Eine Verbindung, die fehlt oder nicht für Videos gedacht ist, lehnt sie ab, genau wie `animateGalleryImage`. Der Key, die Adresse und das Modell bleiben in der Engine.

Manche Dienste, etwa NanoGPT, teilen der Engine nicht mit, wie lang ihre Clips sein können. `maxSeconds` ist dann 60, die größte Länge, die die Engine anfordert, und der Clip kann kürzer ausfallen.

Rufe die Methode vor jedem Prompt auf, den du schreibst, denn der Nutzer kann die Verbindung jederzeit ändern. Älteren Engines fehlt sie. Prüfe deshalb `typeof api.runtime.integrations?.videos.describe === "function"` und wähle dort selbst eine Länge. Ein Paket muss 1.881 nicht deklarieren.

<a id="package-audio"></a>

### Audio in Paketen

Ab Capability API **1.381** stellt `__MARINARA_HOST__.services.audio` die Wiedergabe und
Asset-Auswahl der Engine bereit. Deklariere diese Minor-Version im Paketmanifest und aktualisiere die Engine zusammen mit dem Paket.
Sprachausgabe bleibt in `services.tts`; Musik und Soundeffekte verwenden `services.audio`.
`services.tts.ttsService.speakSequence(requests, id?, options?)` akzeptiert ab 1.381 `options.audioConnectionId`.
Damit gilt die gewählte Verbindung für Sprachausgabe für jeden Abschnitt, während jede Anfrage ihre
Stimme behält. Lass den Wert für den normalen Standard undefiniert oder übergib `""`, um ausdrücklich die bisherigen TTS-Einstellungen zu verwenden.
Eine unbekannte, gelöschte, unter Quarantäne stehende oder nicht für Sprachausgabe geeignete `audioConnectionId` wird ignoriert. Dann greift die normale Auflösung:
zuerst die gespeicherte Auswahl für Sprachausgabe, dann die Standard-/Ersatzverbindung, dann die bisherigen Einstellungen.
Ist die gespeicherte Auswahl selbst nicht verfügbar, startet die Wiedergabe nicht und weicht nicht auf eine andere Verbindung aus.
Pakete, die eine bestimmte Verbindung brauchen, sollten die gespeicherte ID vor der Wiedergabe prüfen.

Wie du Sprachclips erstellst, bevor ihre Zeilen abgespielt werden, steht unter [Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead).

Wie du den Text einer Zeile vor dem Vertonen so bereinigst wie Speak, steht unter [Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does).

- `createPlayer()` liefert einen unabhängigen Player mit `unlock()`, `playMusic(tag, assets?)`,
  `stopMusic(immediate?)`, `playSfx(tag, assets?, loopCount?)`, `setVolumes({ music, sfx })`,
  `setMuted(boolean)` und `dispose()`. Lautstärken reichen von 0 bis 1. `assets` ist eine nach Tag indizierte Zuordnung,
  deren Einträge `{ path: string, url?: string }` enthalten; Pfade verwenden den vorhandenen Game-Asset-Server, während
  `url` auf ein paketeigenes Asset zeigen kann. Die Wiedergabe verwendet die Überblendung, die erneuten Autoplay-Versuche und
  den Soundeffekt-Pool der Engine. Rufe `unlock()` beim Starten von Audio direkt innerhalb einer Nutzeraktion auf; die Autoplay-Regeln des Browsers gelten weiterhin.
- Halte einen Player für die gemountete Paketansicht und rufe beim Unmounten `dispose()` auf. Dadurch
  stoppt das Audio dieses Players dauerhaft, sein Kontext und seine Listener für Nutzeraktionen werden freigegeben, und spätere Aufrufe bleiben wirkungslos.
  Der Player von Game oder einem anderen Paket wird nicht gestoppt. Erstelle einen neuen Player, wenn die Ansicht erneut mountet.
- `getAssetManifest()` ruft `/api/game-assets/manifest` über den API-Client der Engine ab und liefert
  `{ scannedAt, count, assets, byCategory }`. Jedes Asset hat `tag`, `category`, `subcategory`, `name`,
  `path` und `ext`. Übergib `manifest.assets` an die Wiedergabe; rufe das Manifest nach dem Hinzufügen generierter Assets bei Bedarf erneut ab.
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)` liefert einen vorhandenen Musik-Tag oder `null`.
  Die Stimmungen sind `home`, `combat`, `boss`, `happy`, `tense`, `sad` und `bond`. Der Helfer verwendet die Musikbewertung von Game
  und nur die zustandsbasierte Bibliothek; Gebiets-/Stufentitel eines anderen Games und generierte Paket-Kontexttitel
  sind ausgeschlossen. Übergib den aktuellen Tag, damit passende Musik stabil bleibt. Wähle erneut, wenn sich die Stimmung
  ändert, statt bei Lautstärkeänderungen. Eingebaute Stimmungen können denselben Titel verwenden: Dieser Helfer erzeugt
  keine Musik und verspricht keine eigene Komposition für jede Stimmung.

Ab Capability API **1.857** kann ein Paket mit `registerMusicSource(packageId, source)` selbst der Musikplayer
sein, statt nur Clips abzuspielen. Die Engine führt die Quelle in der Auswahl der Musikquellen als
`package:<id>` auf; `<id>` bezeichnet zugleich die Prompt-Vorlage des Pakets für Music DJ in den Einstellungen des Agenten Music DJ.
Music DJ läuft dann ohne Spotify- oder YouTube-Tools und übergibt jede `local_music_control`-Absicht
an `source.play(intent)`; im Game mode ruft die Engine bei jedem Szenenwechsel `source.setScene({ state, tier })`
auf. Die Quelle ist `{ id, label, play(intent), stop() }`, dazu optional
`setVolume(v)`, `setMuted(m)`, `setActive(active, chatId?)` und `setScene(scene)`. Das Paket verwaltet Audio und Zustand des Players; die Engine zeigt nur den gemeinsamen Miniplayer an und leitet weiter, was der Nutzer
gewählt hat. `registerMusicSource` liefert eine Funktion zum Abmelden zurück. Registriert dasselbe Paket dieselbe ID
erneut, ersetzt das die bisherige Quelle; die Registrierung derselben ID durch ein anderes Paket wird abgelehnt. Schaltet der Nutzer
den Player aus oder wählt eine andere Quelle, ruft die Engine `setActive(false)` und danach `stop()` auf. Wirft eine Methode
der Quelle einen Fehler, wird er protokolliert statt weitergegeben. Ältere Engines haben diese Funktion nicht: Prüfe sie per Feature-Detection.

Ein generiertes `{ tag, path }`, das die Engine zurückgibt, spielst du mit
`player.playMusic(tag, { [tag]: { path } })` ab. Generierung und Anbieterauswahl bleiben auf dem Server; Pakete
dürfen keine Anbieteranfragen duplizieren oder auf gespeicherte Zugangsdaten zugreifen. Verwende den Generierungsendpunkt der Engine
für ausdrücklich aktivierte Musik- und Soundeffektgenerierung und halte generierte Kontextschlüssel für jede Paketwelt
und Stimmung getrennt. Ein fehlgeschlagener oder unverfügbarer generierter Titel kann auf `selectDefaultMusic` zurückfallen.

### Capability API 1.341: Laufzeitdienste des Hosts und gemeinsame Server-Bibliotheken

Bündelt ein Paketserver seine eigene Kopie eines Engine-Dienstes, läuft eine zweite Instanz davon mit eigenem Zustand:
einer eigenen Intiface-Verbindung, eigenen Zugangsprüfung für Verbindungen, eigenen Warteschlange für Chat-Metadaten und eigenen Dienstregistrierung.
Capability API 1.341 ergänzt `api.runtime` um Mitglieder, die stattdessen auf die laufenden Instanzen der Engine zugreifen, und lässt
Paketserver einige Bibliotheken aus der Engine verwenden, statt sie selbst zu bündeln. Jedes neue Mitglied ist in
`CapabilityRuntimeHost` optional. Prüfe deshalb vor der Verwendung, ob es vorhanden ist.

- `runtime.services.get(key)` liefert einen Dienst, den ein Paket mit `api.registerService` registriert hat, oder `null`, solange er
  fehlt oder während einer Generierung in einem gemeinsamen Raum. Die Methode liest die Dienstregistrierung der Engine, auf die jedes Paket zugreift.
  Schlüssel mit `agent-runtime:` und `mari-actions:` liefern immer `null`; nur die Engine liest diese. Auch für einen mit
  `hostOnly` registrierten Dienst liefert die Methode `null` (Capability API 1.388), für jedes Paket einschließlich seines Besitzers.
- `runtime.commands.parse(content)`, `strip(content)` und `instructions()` lesen Conversation-Befehle mit der
  Grammatik der Engine und den registrierten Tags aller Pakete.
- `runtime.logger.isLevelEnabled(level)` gibt an, ob der Logger der Engine diese Stufe gerade schreibt.
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })` ist die Metadatenänderung der Engine über ihre Warteschlange:
  eine Warteschlange pro Chat, gemeinsam mit den eigenen Schreibvorgängen der Engine, der Schutzprüfung für gemeinsame Räume und den Reihenfolgenummern der Schreibvorgänge. Schlüssel im
  Patch ersetzen diese Schlüssel; alle anderen bleiben erhalten. `patch` darf eine Funktion der aktuellen Metadaten sein. Innerhalb von
  `withChatLock` für denselben Chat läuft die Änderung unter dieser Sperre: Dort gestartete Patches laufen nacheinander und lesen jeweils das Ergebnis des vorherigen. Die Sperre endet, sobald alle abgeschlossen sind. Ein Patch, auf den die Funktion eines laufenden Patches wartet (zum Beispiel `await wardrobe.setActive(...)`), wird vor dem eigenen Schreibvorgang dieser Funktion geschrieben. Gib deshalb nur die Schlüssel zurück, die du geändert hast. Ein dort ohne `await` gestarteter Patch hat keine garantierte Reihenfolge gegenüber diesem Schreibvorgang; warte also auf ihn. Wie `updateChatMetadata` lehnt sie einen neuen Verweis auf
  ein nicht mehr vorhandenes Bild aus Global gallery ab.
- `runtime.persistence.appendMessages(chatId, messages)` fügt Nachrichten mit jeweils ihrem ersten Swipe in einem Schritt hinzu und
  liefert sie zurück. `createChatNote` und `createChatInfluence` fügen aus einer Conversation eine Notiz oder einen einmaligen Einfluss
  zum damit verbundenen Roleplay hinzu. Diese vier Mitglieder für die Datenspeicherung brauchen `chat-write`.
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })` wendet ein
  `[schedule_update]` so an wie die Engine nach einer Conversation-Antwort: als vorübergehenden Status auf der Charakterkarte,
  den der Charakter bis zu seinem Ablauf in jedem Chat zeigt. `status` ist `online`, `idle`, `dnd` oder `offline`, `activity`
  umfasst höchstens 500 Zeichen, und mindestens eines der beiden Felder ist erforderlich. `duration` wird wie im Befehl angegeben (`2h`,
  `30m`). Fehlt die Dauer oder ist sie nicht lesbar, gilt der Status 60 Minuten, und nie länger als eine Woche. Die Methode liefert
  `{ status, activity, expiresAt }` oder `null`, wenn sich nichts geändert hat: Ein vom Nutzer von Hand gesetzter Status behält Vorrang,
  und ein gemeinsamer Raum behält seine eigenen Routinen. Die Methode lehnt ungültige Änderungen, Chats außerhalb des Conversation-Modus
  und Charaktere ab, die nicht im Chat sind, und braucht `chat-write`. Sie kam erst nach den ersten Engines, die 1.341 melden, zur
  Capability API 1.341 hinzu. Prüfe deshalb `typeof api.runtime.persistence.updateCharacterStatus === "function"` und
  überspringe die Statusänderung, wenn sie fehlt.
- `runtime.integrations.admission` ist die Zugangsprüfung für Verbindungen der Engine. Hintergrundarbeit eines Pakets wartet dadurch auf die
  eigenen Anfragen des Nutzers über dieselbe Verbindung. `withProvider(provider, connectionId, mode)` umschließt einen Anbieter, den
  die Integrationen desselben Pakets erstellt haben. `run(connectionId, mode, operation)` führt einen Versuch aus, `tryBackground(connectionId)`
  belegt den Hintergrundplatz, wenn die Verbindung frei ist, und `isFailure(error)` erkennt die Fehler der Engine für belegte Verbindungen und
  abgelehnte Anfragen. Es braucht keine Berechtigung, weil es nur Plätze reserviert.
- `runtime.integrations.haptics` (`status`, `connect`, `executeCommand`) nutzt die eine Intiface-Central-Verbindung
  der Engine. Es braucht `network`.
- `runtime.integrations.spotify` (`commandsAvailable`, `playSong`) nutzt das Spotify-Konto des Agenten Music DJ.
  `playSong` schlägt mit `ConversationSpotifyCommandError` fehl. Die Codes `spotify_unavailable` und
  `missing_playback_scope` bedeuten, dass Spotify nicht eingerichtet ist; verwerfe den Befehl dann ohne Meldung. Es braucht `network`.
- `runtime.integrations.speech.transcribeLocal(wav)` transkribiert eine PCM-WAV-Aufnahme mit dem Local-Whisper-Modell,
  das unter **Verbindungen** heruntergeladen wurde, und schlägt mit der Meldung der Engine fehl, wenn es nicht heruntergeladen ist. Es braucht `network`.
- `runtime.integrations.images.addToChatGallery(input)` fügt ein mit `images.save` gespeichertes Bild der Galerie
  des Chats hinzu. `images.persistToEntityGalleries(input)` fügt es den Galerien der darauf gezeigten Charaktere und Personas
  hinzu, wie bei Bildern, die die Engine generiert. Beide brauchen `storage`.

**Nie eine gebündelte Kopie.** Fehlt eines dieser Mitglieder, meldet das Paket, dass die Funktion eine neuere
Marinara Engine braucht. Es greift nie auf eine gebündelte Kopie eines zustandsbehafteten Engine-Dienstes zurück, etwa der Anbieterregistrierung,
des lokalen Sidecars, der Zugangsprüfung für Verbindungen, von Haptik, Spotify, Logger, einer Registrierung oder einer Speicherwarteschlange. Eine zweite
Kopie würde den Zustand aufteilen, den die Engine an einem Ort hält. Reine Helfer und Typen dürfen weiterhin gebündelt werden.

**Gemeinsame Server-Bibliotheken.** Ein Paketserver darf `zod`, `adm-zip`, `dotenv`, `nanoid` und `jsonrepair` aus
seinem Bundle weglassen und per Namen importieren, wie schon bei `@huggingface/transformers`, `onnxruntime-node`,
`onnxruntime-web`, `sharp`, `pino`, `pino-pretty` und `undici`. Die Engine erstellt verwaltete Links in der
vom Host verwalteten Laufzeitkopie jedes Pakets, indem sie die deklarierten Abhängigkeiten ihres Servers mit der Paketauflösung von Node auflöst.
Das funktioniert mit direkt installierten Abhängigkeiten und solchen, die ganz oder teilweise in übergeordnete Verzeichnisse verlagert wurden, auch wenn `DATA_DIR` außerhalb der Entwicklungs-Installation der Engine liegt.
Zod ist die Kompatibilitätsausnahme: Ein `zod`-Import eines Pakets löst die vollständige Abhängigkeit `zod-v3` auf, einschließlich
ihrer Default-, benannten, CommonJS- und Subpfad-Exporte. Andere Bibliotheken behalten dieselbe Modulinstanz wie die Engine.
Die eigenen `zod`-Importe der Engine lösen weiterhin natives Zod 4 auf. Die oben genannten Namen bleiben direkte Produktionsabhängigkeiten
von `packages/server`. Verwaltete Snapshots verlinken deklarierte Abhängigkeiten; nicht deklarierte transitive Abhängigkeiten wie `ws` gehören nicht
zum Vertrag für gemeinsame Bibliotheken. Fehlende optionale Bibliotheken werden übersprungen, und installierte Entwicklungswerkzeuge bleiben
verfügbar. Ein fehlender oder inkompatibler Zod-3-Alias lässt die Aktivierung ausdrücklich scheitern, statt ein Paket unbemerkt
natives Zod 4 laden zu lassen. Bei Fehlern beim Einrichten der Host-Abhängigkeiten bleiben die angeforderte Paketversion und die Rollback-Metadaten erhalten;
nachdem die Abhängigkeit der Engine repariert wurde, kann die Aktivierung ohne erneute Installation des Pakets wiederholt werden.
Windows verwendet Junctions für diese Links; Quellcode- und Launcher-Installationen, Android und Termux sowie beide Docker-Images verwenden
denselben Vertrag zur Auflösung von Abhängigkeiten. Ältere gemeinsame Datenlinks werden erneuert, wenn das physische Abhängigkeitsverzeichnis
des Servers verfügbar ist. Vorhandene echte Verzeichnisse bleiben unangetastet, und frische Laufzeitkopien lösen ihre Abhängigkeiten
unabhängig von diesem älteren Datenlink auf. Der eigene deklarierte und mitgebündelte Abhängigkeitsbaum eines Pakets bleibt erhalten.

Beim Start werden ältere API-1-Pakete, die wegen der bekannten Zod-Migrationsfehler deaktiviert wurden, erneut durch die normalen
Kompatibilitäts- und Dateiintegritätsprüfungen geschickt. So kann eine reparierte Engine eine bereits fehlgeschlagene Installation wiederherstellen,
ohne ihre Karten oder andere Paketdaten zu löschen. Pakete mit anderen Fehlermeldungen bleiben deaktiviert. Historische Registry-Einträge
speichern nur Fehlermeldungen; die Wiederherstellung erkennt deshalb die exakten älteren `innerType`-Fehler und Fehler mit verschachteltem `curve`.

**Deklaration.** Ein Paket, das etwas davon nutzt, deklariert `schemaVersion: 2`, `capabilityApi: { major: 1, minor: 341 }`
und `builtAgainst` und behält seinen `engine`-Versionsbereich. Ein Manifest mit `schemaVersion: 1` wird nie gegen die
Capability API geprüft und wechselt deshalb auf Version 2. Die Engine prüft die Capability API, nicht die Engine-Version: Eine Engine ohne
diese Mitglieder lehnt die Installation oder das Update ab („Package requires capability API 1.341; this Engine supports ...“),
führt das Paket nicht in ihrer Update-Liste auf und lässt die installierte Version weiterlaufen.
