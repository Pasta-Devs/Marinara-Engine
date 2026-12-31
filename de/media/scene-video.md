# Szenenvideos generieren

Ein Szenenvideo ist ein kurzer MP4-Clip der Szene. Es kann ein Bild aus der Galerie animieren: Das Bild wird zum ersten Frame, und die KI ergänzt die Bewegung. In Roleplay kann es auch allein aus der Geschichte entstehen. In dieser Anleitung erfährst du, wie du einen Videodienst einrichtest, Clips aus der Galerie und im Game mode erstellst und die Video-Einstellungen änderst.

Szenenvideos funktionieren in Roleplay- und Game-Chats. Conversation-Chats verschicken stattdessen Videonachrichten. Siehe [Videonachrichten](../conversation/selfies.md#video-messages).

Game mode und **Animate illustration** (Illustration animieren) beginnen immer mit einem Bild. Generiere oder lade also zuerst eines hoch. In Roleplay folgen `/video` und die Schaltfläche **Video** der Galerie Illustrators Einstellung **First frame** (Startbild). Ist kein Startbild gewählt, brauchen sie kein Bild.

Szenenvideos brauchen ein Videomodell, kein Bildmodell. Fertige Clips werden mit dem Chat gespeichert und in der Galerie angezeigt. Dort kannst du sie anheften, herunterladen oder ansehen.

## Einen Videodienst einrichten

1. Klick in der oberen Leiste auf **Connections** (Verbindungen) und dann auf **Add** (Hinzufügen). Das Fenster **Add account** (Konto hinzufügen) öffnet sich.
2. Klick bei den Typ-Chips auf **Video** und wähle einen Dienst. Die Dienste stehen unten.
3. Füge bei einem Cloud-Dienst den API-Key ein. Ein lokales ComfyUI braucht keinen. SwarmUI braucht ein Swarm Auth token nur, wenn dein Server ein Konto verlangt.
4. Klick auf **Connect** (Verbinden). Setz unter **Found in … — use it for:** (gefunden, verwenden für) den Haken bei **Video**. Hat die Zeile ein leeres Feld, tipp die Modell-ID ein. Klick auf **Done** (Fertig). NanoGPT hat kein Standardmodell, wähl also eines aus seiner Liste. Bei ComfyUI und SwarmUI kann das Feld leer bleiben. Tipp dort nur dann ein Modell ein, wenn dein Workflow `%model%` verwendet.
5. Öffne das Videomodell und klick auf **Test video** (Video testen), um es zu prüfen.

Jeder Dienst trägt eine Standardadresse und, wo sinnvoll, ein Standardmodell ein. NanoGPT hat kein Standardmodell, wähl also eines aus.

| Videodienst | Standardmodell | Hinweise |
| --- | --- | --- |
| **Google Gemini** | `gemini-omni-1.2-flash` | Nutzt Gemini Omni über die Gemini-API. |
| **xAI / Grok** | `grok-imagine-video-1.5` | Grok-Imagine-Video über die xAI-Videos-API. |
| **OpenRouter** | `google/veo-3.1` | Listet die Videomodelle auf, die OpenRouter derzeit anbietet. |
| **NanoGPT** | keines, wähl eines | Videomodelle über NanoGPT. |
| **Atlas Cloud** | `google/veo3.1/text-to-video` | Gehostete Text-zu-Video- und Bild-zu-Video-Modelle. |
| **Seedance 2.0** | `seedance-2-0` | Modi für Text, Startbild sowie Start- und Endbild. |
| **Kling** | `kling-4.5-preview` | Klings eigene Modelle, mit einem API-Key von Kling. |
| **ComfyUI** | vom Workflow vorgegeben | Lokale WAN- und andere Video-Workflows im API-Format. |
| **SwarmUI** | vom Workflow vorgegeben | ComfyUI-Video-Workflows über deinen SwarmUI-Server. |

Am 22. Oktober 2026 hat Google seine Veo-Modelle und `gemini-omni-flash-preview` abgeschaltet. Trägt dein Google-Videomodell noch einen dieser Namen, öffne es und wähl `gemini-omni-1.2-flash`.

Für **ComfyUI** nimmst du `http://127.0.0.1:8188` und fügst einen Video-Workflow im API-Format in **ComfyUI workflow (required)** ein. Platzhalter und Ausgabe-Nodes stehen unter [ComfyUI-Workflow einrichten](comfyui.md#comfyui-video-workflows).

Für **SwarmUI** trägt Marinara `http://127.0.0.1:7801` ein. Füge einen Video-Workflow im API-Format in **ComfyUI workflow (required)** ein. SwarmUI kann die Platzhalter `%reference_image_name%` nicht verwenden, nimm also `%reference_image%`. Verlangt dein Server ein Konto, füge ein Swarm Auth token in **API key** ein.

<a id="make-it-the-default-video-model"></a>

### Als Standard-Videomodell festlegen

Soll ein Videomodell gelten, wenn ein Chat kein eigenes hat, setze die Aufgabe **Video** im Tab **Jobs** (Aufgaben) des Panels **Connections**. In den Chat-Einstellungen und im Einrichtungsassistenten eines Spiels erscheint sie als **Default video provider**. Fehlen ein Chat-Modell und ein Standard, warnen die Video-Aktionen und bitten dich, eines zu wählen.

### Anweisungen für Video-Prompts

Jedes Videomodell hat ein Feld **Video prompting instructions** (Anweisungen für Video-Prompts). Damit sagst du der KI, die deine Video-Prompts schreibt, was dein Videomodell erwartet, etwa Kamerabewegungen, Prompt-Länge oder Ton. Diese Anweisungen steuern Animationen aus der Roleplay-Galerie, Videonachrichten in Conversation und die **Image-aware shot planning** (bildgestützte Planung der Kameraeinstellungen) von Storyboard. Übernimmt die KI einen ganzen Satz daraus in den Prompt, entfernt Marinara diesen Satz. Szenenvideos im Game mode, Clips für Anrufe und animierte Gesichtsausdrücke schreiben ihre Prompts getrennt und ignorieren das Feld.

### Video-Standardwerte pro Modell

Ein Videomodell hat ein Panel **Video defaults** (Video-Standardwerte) für Standard-Cliplänge, Seitenverhältnis und Auflösung. Diese Standardwerte haben Vorrang vor der app-weit als Ersatz verwendeten Cliplänge.

Standardlänge, Bereich, Seitenverhältnis und Auflösung je Dienst:

- Gemini Omni: 10 s, 3 bis 15 s, 16:9, 720p.
- xAI / Grok: 10 s, 1 bis 15 s, 16:9, 720p.
- OpenRouter: 10 s, 16:9, 720p. Das Panel bietet die Längen und Auflösungen an, die OpenRouter für das Modell auflistet. Bei einem Modell, das OpenRouter nicht auflistet, bietet es 1 bis 60 s an.
- Atlas Cloud: 8 s, 1 bis 60 s, 16:9, 720p.
- Seedance 2.0: 5 s, 4 bis 15 s, 16:9, 720p.
- Kling: 10 s, 16:9, 1080p. Das Panel bietet die Längen und Auflösungen des gewählten Modells an. Siehe [Kling-Modelle](#kling-models).
- ComfyUI und SwarmUI: 5 s, 1 bis 60 s, 16:9, 720p.

<a id="seedance-reference-frames"></a>

### Referenzbilder bei Seedance

Seedance muss dein Referenzbild über einen öffentlichen Weblink abrufen. Ein lokaler Marinara-Server hat keinen, deshalb brauchen rein lokale Setups einen zusätzlichen Schritt.

1. Öffne das Seedance-Modell.
2. Schalte **Upload Seedance reference frames temporarily** (Seedance-Referenzbilder vorübergehend hochladen) ein. Das Bild geht an einen temporären öffentlichen Link.
3. Optional: Stell **Temporary link lifetime** (Gültigkeit des temporären Links) ein. Standardmäßig sind es 12 Stunden.

Hat dein Marinara-Server bereits eine öffentliche Adresse, kannst du stattdessen eine Umgebungsvariable setzen. Siehe die [Referenz zur Server-Konfiguration](../CONFIGURATION.md).

## Ein Video aus der Galerie erstellen

Roleplay- und Game-Chats können Szenenvideos aus der Galerie erstellen. Öffne **Chat settings** (Chat-Einstellungen) und klapp **Gallery** (Galerie) auf. Die Galerie hat einen Tab **Images** (Bilder) und einen Tab **Videos**, jeweils mit Anzahl. Gemeint ist die Galerie des Chats, nicht die Galerie auf einer Charakterkarte (siehe [Galerien für Charaktere und Personas](../characters/galleries.md)).

### In Roleplay

**Video** in der Aktionsleiste oben in der Galerie erstellt einen Clip der neuesten Antwort, genau wie `/video`. Füge hinter `/video` eine Beschreibung hinzu, um festzulegen, was der Clip zeigen soll.

- **First frame**: folgt Illustrators Einstellung **First frame**. Das ist ein neues Illustrator-Bild der neuesten Antwort (erst gezeichnet, dann animiert), der Avatar oder das Sprite des Charakters oder gar kein Bild. Ist keines gewählt, entsteht der Clip allein aus der Geschichte.
- **Avatar**: Der Clip beginnt mit der Person, die deine Beschreibung zuerst nennt, einschließlich deiner Persona. Ein Namensteil, den niemand sonst teilt, genügt, wenn er großgeschrieben ist („Lena“ für „Dr. Lena Kowalski“). Nennt deine Beschreibung niemanden, beginnt der Clip mit dem Charakter des Chats.
- **Prüfen**: Ist **Bild- und Video-Prompts prüfen** eingeschaltet, kannst du den Prompt des Clips vorher prüfen und bearbeiten.
- **Kontext**: Die KI liest so viele aktuelle Nachrichten wie Illustrator für ein Bild (Illustrators **Context size** unter **Agent budget** auf seinem Setup-Bildschirm).
- **Ohne Bild**: Beginnt der Clip ohne Bild oder mit einem Avatar, beschreibt die KI die Szene selbst. Ihre Anweisungen stehen unter **Roleplay clip director** (Clip-Regie für Roleplay) in **Einstellungen → Bilder und Videos → Prompt-Überschreibungen → Video prompt templates**.

Der fertige Clip läuft direkt im Chat unter der neuesten Antwort, auch wenn das Bild aus einer früheren stammt. Clips öffnen sich nicht von selbst in einem schwebenden Fenster. Soll einer schweben, nutze **Pin video to chat** (Video an den Chat anheften) unter **Videos**. Über seine Schaltfläche **X** entfernst du einen Clip aus einer Nachricht. In der Galerie bleibt er erhalten.

### Im Game mode

Bevor du anfängst: Schalte **Enable scene videos** unter **Chat settings → Agents → Illustrator** ein. In einem neuen Spiel ist es aus, und solange es aus ist, zeigt die Galerie keine Video-Schaltflächen.

1. Achte darauf, dass das Spiel eine Szenenillustration hat. Mit **Illustrate** (Illustrieren) erstellst du eine. Der Clip beginnt mit der neuesten.
2. Klick auf **Video** in der Aktionsleiste oben in der Galerie.
3. Ist **Bild- und Video-Prompts prüfen** eingeschaltet (**Einstellungen → Bilder und Videos → Allgemeine Generierungen**), prüf oder bearbeite den Prompt und klick auf **Generate** (Generieren). Brichst du ab, wird keine Anfrage gestartet.
4. Die Schaltfläche zeigt **Generating...**, und ein Banner meldet die laufende Videogenerierung.
5. Ist sie fertig, erscheint der Clip unter **Videos**.

Gibt es keine Illustration, meldet Marinara „Generate a scene illustration before generating a scene video.“ Erstell eine und versuch es erneut. Willst du ein hochgeladenes Bild animieren, siehe [Ein einzelnes Bild animieren](#animate-one-picture).

<a id="animate-one-picture"></a>

### Ein einzelnes Bild animieren

1. Öffne den Tab **Images**.
2. Zeig mit der Maus auf das Bild.
3. Klick auf **Animate illustration** (das Filmsymbol).

Ist die Prompt-Prüfung eingeschaltet, zeigt ein Fenster genau den zusammengesetzten Prompt, dazu Dauer, Seitenverhältnis und Auflösung für dieses Bild. Deine Änderung gilt nur für diesen Clip. In Roleplay liest die KI, die die Bewegung plant, so viele aktuelle Nachrichten wie Illustrator, bis einschließlich der Antwort, zu der das Bild gehört. Ihre wiederverwendbaren Anweisungen stehen unter **Roleplay gallery animation director** in **Einstellungen → Bilder und Videos → Prompt-Überschreibungen → Video prompt templates**.

Jeder Clip unter **Videos** läuft eingebettet und zeigt Länge und Modellnamen. Nutze **Pin video to chat** oder **Download scene video** (Szenenvideo herunterladen). Gibt es keine Clips, zeigt der Tab **No videos yet**.

## Einen Dienst wählen

Alle neun Dienste erstellen kurze Clips aus deinem Bild.

- **Google Gemini**: Gemini Omni, 3 bis 15 Sekunden in 720p oder 1080p.
- **xAI / Grok**: 1 bis 15 Sekunden, mit einem kürzeren Prompt-Limit als die meisten anderen.
- **OpenRouter**: viele Videomodelle mit einem einzigen Konto. Marinara liest in OpenRouters eigener Liste nach, was jedes Modell annimmt, und setzt deine Cliplänge auf die nächstgelegene aufgeführte. Bietet das Modell deine Auflösung nicht an, nimmt Marinara die nächsthöhere. Dein Bild sendet Marinara als Startbild oder als Referenzbild, je nachdem, was das Modell annimmt.
- **NanoGPT**: 1 bis 60 Sekunden, kein Standardmodell.
- **Atlas Cloud**: lädt den aktuellen Videokatalog von Atlas Cloud, Bild-zu-Video-Modelle zuerst, jeweils mit dem Einstiegspreis pro Sekunde Ausgabe. Klappt das nicht, zeigt Marinara die Startmodelle Veo 3.1 und Seedance 2.0. Du kannst eine genaue Modell-ID eintippen. Die Grenzen des Modells gelten weiterhin.
- **Seedance 2.0**: 4 bis 15 Sekunden, mit Modi für Startbild sowie Start- und Endbild. Braucht einen öffentlichen Link zu deinem Referenzbild.
- **Kling**: 3 bis 45 Sekunden, je nach Modell. Siehe [Kling-Modelle](#kling-models).
- **ComfyUI**: lokal, über deinen Workflow im API-Format. Marinara lädt das Referenzbild direkt hoch, wenn der Workflow `%reference_image_name%` verwendet.
- **SwarmUI**: lokal, über deinen Workflow und deinen SwarmUI-Server. Das Referenzbild gelangt über `%reference_image%` hinein.

Videoaufträge dauern. Der Dienst startet den Auftrag, und Marinara wartet und fragt nach, bis der Clip fertig ist. Ein Clip kann mehrere Minuten brauchen. Große lokale WAN-Modelle brauchen eventuell mehr als die standardmäßigen 30 Minuten. Erhöhe dann **Video generation** (Videogenerierung) unter **Settings → Advanced → Request timeouts** (Einstellungen → Erweitert → Zeitlimits für Anfragen) und starte Marinara neu.

### Unterschiede zwischen Atlas-Cloud-Modellen

Nicht alle Atlas-Cloud-Modelle akzeptieren dieselben Einstellungen. Vor jeder Anfrage liest Marinara das veröffentlichte Eingabeschema des Modells von `static.atlascloud.ai` und passt deine Standardwerte daran an.

- Das Ausgangsbild kommt in das Bildfeld, das dieses Modell verwendet.
- Die Cliplänge wird auf die nächstgelegene Länge gesetzt, die das Modell anbietet. Ein Modell mit nur 5 oder 10 Sekunden macht aus einem Standard von 8 Sekunden 10.
- Bietet das Modell deine Auflösung nicht an, wird die nächsthöhere verwendet oder, wenn es keine höhere gibt, die höchste verfügbare. Modelle, die eine Pixelgröße erwarten, erhalten die passendste Angabe `width*height` für dein Seitenverhältnis und deine Auflösung.
- Eine Einstellung, die das Modell nicht kennt, wird weggelassen, sodass der Standard des Modells gilt.

Das Serverlog nennt jeden geänderten Wert in einer Zeile, die mit `[video-gen/atlas-cloud] fitted request` beginnt. Lässt sich das Schema nicht lesen, sendet Marinara dieselbe allgemeine Anfrage wie bisher.

Wähle für Szenenvideos ein Bild-zu-Video-Modell. Ein Text-zu-Video-Modell hat kein Bildfeld. Es ignoriert dein Bild und erzeugt aus dem Prompt einen Clip, der nichts damit zu tun hat, und das Serverlog meldet das. **Test video** sendet einen einfachen Farbverlauf als Startbild, wenn das Modell ein Bild verlangt, damit auch Bild-zu-Video-Modelle den Test bestehen.

Viele Atlas-Cloud-Modelle haben eigene Eingaben wie `negative_prompt`, `seed`, `generate_audio`, `shot_type`, `enable_prompt_expansion` oder LoRA-Listen.

1. Öffne das Atlas-Cloud-Modell und wähle ein Modell aus oder tipp eines ein.
2. Klapp **Video defaults** und dann **Atlas Cloud setup** (Atlas-Cloud-Einrichtung) auf.
3. Unter den Reglern für Länge, Seitenverhältnis und Auflösung findest du **Model options** (Modelloptionen).

Oben in **Model options** stehen die Längen, Auflösungen, Bildgrößen und Seitenverhältnisse, die das Modell akzeptiert. Bei einem Text-zu-Video-Modell erscheint zusätzlich eine Warnung. Jede Option trägt den Namen und die Beschreibung von Atlas Cloud und beginnt auf **Model default** (Modellstandard), mit dem Standardwert in Klammern. Eine Option auf **Model default** wird nicht gesendet. Änderst du eine, wird dein Wert bei jedem Video dieses Modells gesendet, auch bei **Test video**. Listen- und Objekteingaben, etwa LoRAs, werden als JSON eingegeben.

Die Auswahl wird pro Modell gespeichert. **Reset model options** (Modelloptionen zurücksetzen) löscht sie für das aktuelle Modell. Klick auf **Save** (Speichern), um deine Änderungen zu behalten. Passt eine gespeicherte Option nicht mehr zum Modell, lässt Marinara sie weg und nennt sie in der Logzeile.

<a id="kling-models"></a>

### Kling-Modelle

**Kling** erstellt Clips über Klings eigene API, mit deinem eigenen API-Key. Erstell den Key unter [kling.ai/dev/api-key](https://kling.ai/dev/api-key). Ein älteres Paar aus Access Key und Secret Key funktioniert nicht.

Die Kling-API bezahlst du mit Einheiten, die du im Voraus auf der [Preisseite von Kling](https://kling.ai/dev/pricing) kaufst. In einem Abonnement der Kling-App sind sie nicht enthalten.

| Modell | Länge | Auflösung | Bilder |
| --- | --- | --- | --- |
| `kling-4.5-preview` | 3 bis 45 s | 480p, 1080p | Start- und Endbild |
| `kling-4.0` | 3 bis 30 s | 720p, 1080p | Start- und Endbild |
| `kling-4.0-flash` | 3 bis 20 s | 720p | Startbild |
| `kling-3.0-turbo` | 3 bis 15 s | 720p, 1080p | Startbild |

- Bietet das Modell deine Länge oder Auflösung nicht an, nimmt Marinara die nächstgelegene, die es anbietet.
- Ein Clip, der mit einem Bild beginnt, behält das Seitenverhältnis dieses Bildes. Die Einstellung für das Seitenverhältnis gilt für Clips ohne Bild.
- `kling-3.0-turbo` liest Prompts mit bis zu 2.500 Zeichen. Einen längeren kürzt Marinara.
- **Connect** und **Test** (Testen) im Menü **⋯** des Kontos prüfen deinen API-Key und kosten nichts. **Test video** erstellt einen Clip und verbraucht Einheiten.

## Ein Video in Game assets erstellen

Im Game mode gibt es eine zweite Stelle für Szenenvideos: **Game assets**. Klick auf seine Schaltfläche mit dem Ordnersymbol, nahe der oberen rechten Ecke des Chats. Am Computer öffnet es sich als Fenster, am Telefon als Panel über die ganze Breite. Hast du es in die Chat-Einstellungen verschoben, öffne dort den Abschnitt **Game assets**.

1. Öffne **Game assets**.
2. Klick auf **Generate video** (Video generieren, „Generate a scene video from the latest illustration“).
3. Sobald der neueste Clip fertig ist, läuft er dort.

**Generate video** erscheint, wenn **Enable scene videos** eingeschaltet ist. Die Schaltfläche bleibt inaktiv, bis es eine Szenen-Illustration und ein Videomodell gibt, entweder das eigene des Spiels oder das Standardmodell für **Video**. In der Galerie siehst du womöglich „Choose a video generation connection in Game settings first.“ (wähle ein Videomodell für das Spiel oder leg einen Standard fest) oder „Generate a scene illustration before generating a scene video.“ Scheitert ein Clip, zeigt das Panel „Scene video generation failed.“ Versuch es erneut, und prüf deinen Key, falls es weiter scheitert.

## Ein Videomodell für einen Chat wählen

Jeder Chat wählt sein eigenes Videomodell auf der Karte **Illustrator**, unter **Chat settings → Agents → Illustrator → Scene videos**.

- **Roleplay**: **Scene videos** („Generate manual MP4 scene videos from gallery images“) hat ein einziges Bedienelement, die Liste der Videomodelle.
- **Game mode**: Schalte zuerst **Enable scene videos** (Szenenvideos aktivieren) ein. In einem neuen Spiel ist es aus. Darunter erscheint dann **Scene videos** („Generate MP4 scene videos from game illustrations“) mit mehr Bedienelementen. Die Liste der Videomodelle wählt das Modell. **Game video prompt** ist die Vorlage, die bestimmt, wie sich das Bild bewegt. Der eingebaute Standard ist **Cinematic scene video**. Um den Text zu ändern, bearbeitest du **Game video** unter **Settings → Images & video → Prompt overrides → Video prompt templates**.

**Game video prompt** steuert die manuellen Videos aus Galerie und Game assets im Game mode. Galerie-Animationen in Roleplay nutzen stattdessen **Roleplay gallery animation director**. Der Storyboard-Agent hat einen eigenen Standard für den **Storyboard video prompt**. Jeder Chat kann ihn unter **Chat settings → Agents → Storyboards** überschreiben. Beim Zurücksetzen gilt wieder der Standard des Storyboard-Agenten.

Beim Anlegen eines Game-Chats bietet der Einrichtungsassistent im Schritt **Features** eine Auswahl für das Videomodell, sobald du **Illustrator** einschaltest.

## Einstellungen zur Videogenerierung

Einige Video-Standardwerte gelten app-weit. Öffne **Einstellungen → Bilder und Videos** und such den Bereich **Video generation** („Set default clip lengths for Game, Gallery, and Calls“).

- **Default scene video length** (Standardlänge für Szenenvideos): greift nur, wenn das gewählte Videomodell keine eigene Länge hat. Standard sind 10 Sekunden. Möglich sind 1 bis 60.
- **Video prompt templates** im Bereich **Prompt-Überschreibungen** desselben Tabs: Hier bearbeitest du die wiederverwendbaren Video-Prompts. **Roleplay gallery animation director** legt die Anweisungen fest, die vor einem Galerie-Clip in Roleplay an das Prompt model gehen. Seine Variable `${durationSeconds}` wird zur Cliplänge.
- **Max. Videos pro Antwort**: wie viele Videonachrichten Conversation-Charaktere in einer Antwort senden können und wie viele Clips Illustrator einer Roleplay-Antwort hinzufügt. Standard ist 3. Möglich sind 1 bis 10. Jeder Conversation-Charakter sendet höchstens eine. Dieses Limit ist in Gruppenchats relevant und wenn du mehrere Videos auf einmal anforderst. Erhöhe den Wert, damit mehr Charaktere einen Clip senden können. Senke ihn, um Anfragen zu sparen. Clips über dem Limit werden übersprungen. `/video` und die Schaltfläche **Video** der Galerie zählen nicht dazu.
- **Animated expression length** gehört zu den animierten Porträt-Sprites. Siehe [Animierte Gesichtsausdrücke](animated-expressions.md).

## Storyboards

Der herunterladbare Storyboard-Agent verwandelt eine Szene in eine geordnete Folge von Keyframe-Bildern und kann sie mit deinem Videomodell animieren. Siehe die [Anleitung zum Storyboard-Agenten](../game/storyboard.md). Einen LTX-2.3-Workflow in ComfyUI findest du unter [LTX-2.3-Storyboards in Game mode](ltx-2-3-storyboards.md).

## Fehlerbehebung

### „Choose a video generation connection“

Dein Chat hat kein Videomodell, und es gibt keinen Standard. Öffne **Chat settings → Agents → Illustrator → Scene videos** und wähle eines, oder [leg einen Standard fest](#make-it-the-default-video-model). Im Game mode schaltest du dort zuerst **Enable scene videos** ein. Ist die Liste leer, füge unter **Connections** eines hinzu.

### „Generate a scene illustration before generating a scene video“

Im Game mode braucht die Schaltfläche **Video** eine Szenenillustration. Erstell eine mit **Illustrate** oder klick bei einem vorhandenen Bild auf **Animate illustration**. Roleplay kann einen Clip allein aus der Geschichte erstellen, wenn kein Startbild gewählt ist.

### Das Video dauert lange

Das ist normal. Google, xAI, OpenRouter, NanoGPT, Atlas Cloud, Seedance und Kling starten alle einen Auftrag, und Marinara wartet darauf. Ein Clip kann mehrere Minuten brauchen.

### Seedance kann das Referenzbild nicht lesen

Seedance braucht einen öffentlichen Link zu deinem Bild. Schalte auf einem lokalen Server beim Seedance-Modell **Upload Seedance reference frames temporarily** ein. Siehe [Referenzbilder bei Seedance](#seedance-reference-frames).

### Kling lehnt einen Clip ab

Die Meldung nennt meist zuerst in einfachen Worten den Grund, danach folgt Klings eigene Meldung. Sind deine Einheiten aufgebraucht oder abgelaufen, kauf auf der [Preisseite von Kling](https://kling.ai/dev/pricing) neue. Lehnt Kling das Bild ab, nimm eines mit mindestens 300 Pixeln auf jeder Seite.

### Eine Videoanfrage scheitert immer wieder

Prüf, ob das Konto einen gültigen API-Key und Videozugriff hat. Öffne das Konto in **Connections** und kontrollier Key und Modell. Zu serverseitigen Zeitlimits siehe die [Referenz zur Server-Konfiguration](../CONFIGURATION.md).

## Verwandte Anleitungen

- [Animierte Gesichtsausdrücke](animated-expressions.md)
- [Anleitung zum Storyboard-Agenten](../game/storyboard.md)
- [LTX-2.3-Storyboards im Game mode](ltx-2-3-storyboards.md)
- [Unterstützte KI-Anbieter](../connections/providers-reference.md)
- [Referenz zur Server-Konfiguration](../CONFIGURATION.md)
