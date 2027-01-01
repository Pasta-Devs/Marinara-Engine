# Anbieter für Bildgenerierung und Einrichtung

Die Bildgenerierung liefert Szenenillustrationen, Selfies, Szenenhintergründe sowie generierte Avatare, Porträts und Sprites. In dieser Anleitung erfährst du, wie du einen Bilddienst hinzufügst und was die einzelnen Dienste jeweils brauchen. Sobald ein Bildmodell funktioniert, kann jede Bildfunktion der App es nutzen.

<a id="add-an-image-service"></a>

## Einen Bilddienst hinzufügen

Ein API-Key ist ein geheimer Code, den dir ein Dienst gibt, damit Marinara dein Konto dort nutzen kann. Die Webadresse jedes Dienstes trägt Marinara selbst ein, du musst also nur selten eine eintippen.

1. Klick in der oberen Leiste auf **Connections** (Verbindungen) und dann auf **Add** (Hinzufügen). Das Fenster **Add account** (Konto hinzufügen) öffnet sich.
2. Such den Dienst heraus. Klick bei den Typfiltern auf **Image** (Bild) oder tipp in **Search providers** (Anbieter suchen).
3. Füge deinen Key in das Feld **API key** ein. Kostenlose und lokale Dienste brauchen keinen. Für einen Server, den du selbst betreibst, füllst du das Adressfeld aus.
4. Klick auf **Connect** (Verbinden). Marinara testet das Konto.
5. Hake unter **Found in … — use it for:** die Option **Images** (Bilder) an. Hat der Dienst keine Modellliste, tipp die Modell-ID in die Zeile. Klick auf **Done** (Fertig).
6. Öffne das Bildmodell und klick auf **Test image** (Bild testen). Marinara erzeugt ein kleines Testbild.
7. Das Anhaken von **Images** in Schritt 5 legt auch die Aufgabe **Images** im Tab **Jobs** (Aufgaben) des Panels **Connections** fest. Um sie später zu ändern, klick dort auf **Images**.

Um einem Konto ein weiteres Bildmodell hinzuzufügen, klick auf **⋯** in der Kontozeile und wähl **Add model** (Modell hinzufügen). Das vollständige Fenster beschreibt [Verbindung zu einem KI-Anbieter herstellen](../connections/connecting-to-a-provider.md).

Wenn es nicht funktioniert hat: **Test image** schlägt fehl, wenn Key oder Adresse falsch sind. Prüf zuerst beides. **Test** (Testen) im Menü **⋯** des Kontos prüft nur, ob Marinara den Dienst erreichen kann. **Test image** erzeugt ein echtes Bild und kann Guthaben verbrauchen.

## Ein Bild im Chat erzeugen

Ist ein Bildmodell als Aufgabe **Images** gesetzt, kannst du in einem Chat ein Bild anfordern.

1. Füge den Agenten Illustrator einem Roleplay-Chat hinzu. Siehe [Illustrator-Agent](illustrator-agent.md).
2. Öffne **Chat settings** (Chat-Einstellungen), klapp **Gallery** (Galerie) auf und klick auf **Illustrate** (Illustrieren).
3. Warte, bis **Generating...** fertig ist. Das Bild erscheint in der Gallery.

In einem Roleplay-Chat kannst du auch den Befehl `/illustrate` nutzen. Siehe [Slash-Befehle](../chats/slash-commands.md).

## Den passenden Dienst auswählen

Die Adresse jedes Dienstes trägt Marinara für dich ein. Cloud-Dienste brauchen ein Konto, die meisten zusätzlich einen API-Key. Kostenlose Dienste brauchen keinen Key. Lokale Dienste lassen die Bildsoftware auf deinem eigenen Rechner laufen.

**Der einfachste Einstieg:** Wähle **Pollinations**. Der Dienst ist kostenlos und braucht weder Konto noch Key. Willst du bessere Bilder, nimm später einen stärkeren Dienst.

| Dienst | API-Key | Wo er läuft |
| --- | --- | --- |
| OpenAI | Ja | Cloud |
| OpenAI (ChatGPT) | Nein, nutzt `codex login` | Cloud |
| Arli AI | Ja | Cloud |
| NovelAI | Ja | Cloud |
| OpenRouter | Ja | Cloud |
| xAI / Grok | Ja | Cloud |
| Venice.ai | Ja | Cloud |
| Z.AI | Ja | Cloud |
| Atlas Cloud | Ja | Cloud |
| fal.ai | Ja | Cloud |
| SpicyAPI | Ja | Cloud |
| NanoGPT | Ja | Cloud |
| Block Entropy | Ja | Cloud |
| RunPod Serverless (ComfyUI) | Ja | Cloud |
| Pollinations | Nein | Kostenlose Cloud |
| Stable Horde | Optional | Kostenlose Cloud |
| SD Web UI (AUTOMATIC1111 / Forge) | Nein | Lokal |
| ComfyUI | Nein | Lokal |
| SwarmUI | Optional | Lokal |
| Draw Things | Nein | Lokal |

**Stability AI** hat seinen Bilddienst am 10. Dezember 2026 eingestellt, und **Together AI** stellt seinen Bilddienst am 4. Januar 2027 ein. **Add account** bietet keinen der beiden mehr für Bilder an. Ein Konto, das du schon hast, zeigt das Datum in seinem Editor und bei **Test** an. Nach diesem Datum kann es keine Bilder mehr erzeugen, wähl also einen anderen Dienst. Ein eigener Server, der wie einer dieser Dienste arbeitet, funktioniert weiterhin.

Hinweise zu den einfachen Diensten:

- **OpenAI**: bietet die GPT-Image-Modelle. Nur GPT Image 2.6 erzeugt GIFs in Endlosschleife. Siehe [GPT Image 2.6](#gpt-image-26).
- **OpenRouter**: viele Bildmodelle mit einem einzigen Konto. Marinara liest in OpenRouters eigener Liste nach, was jedes Modell annimmt, und sendet die Größe, das Seitenverhältnis und so viele Referenzbilder, wie das Modell zulässt. Ein Modell mit **Custom parameters** behält das bisherige Anfrageformat, damit deine Parameter weiterhin passen. Nur ein Bild mit transparentem Hintergrund nutzt das neue Format.
- **xAI / Grok**: nutzt Grok Imagine.
- **NanoGPT**: bündelt mehrere Anbieter, nutze also seine Modellliste. Marinara sendet jedem Modell die Größen, die NanoGPT dafür auflistet, zum Beispiel `1.5k` mit einem Seitenverhältnis statt `1344x768`, und nur so viele Referenzbilder, wie das Modell annimmt. Lehnt ein Modell einen negativen Prompt ab, zeichnet Marinara das Bild ohne ihn und protokolliert auf dem Server eine Warnung.
- **Pollinations**: der schnellste Weg, die Bildgenerierung auszuprobieren. Ein Konto ist nicht nötig.
- **Stable Horde**: ein Netzwerk aus freiwillig geteilter Rechenleistung. Ein kostenloser API-Key gibt deinen Anfragen eine höhere Priorität in der Warteschlange.
- **SD Web UI** und **Draw Things**: Starte die Software mit eingeschalteter Programmierschnittstelle. Marinara behandelt Draw Things wie einen AUTOMATIC1111-Server (die App läuft unter macOS oder iOS).
- **Block Entropy**: Marinara hat dafür keine eigene Behandlung und schickt deshalb OpenAI-kompatible Anfragen. Ob das zusammenpasst, ist nicht bestätigt. Teste den Dienst mit **Test image**, bevor du dich darauf verlässt.

Trägst du die Adresse eines Kontos für **OpenAI**, **xAI / Grok** oder **OpenAI-compatible** (OpenAI-kompatibel) selbst ein, nimm die aus der Dokumentation des Dienstes. Marinara hängt `/images/generations` an die Adresse an, beim Senden von Referenzbildern `/images/edits`, und behält einen Query-String wie `?api-version=…` bei. Eine Adresse ohne Pfad, etwa `https://example.com`, bekommt `/v1/images/generations`. Eine Adresse, die schon auf `/images/generations` oder `/images/edits` endet, wird so verwendet, wie sie ist; nur der letzte Teil wechselt bei Bedarf zwischen den beiden. Zwei Ausnahmen: Eine NanoGPT-Adresse wie `https://nano-gpt.com/api/v1` geht an `/v1/images/generations` von NanoGPT, und ein Gemini-Bildmodell in einem Konto vom Typ **OpenAI-compatible** geht stattdessen an `/chat/completions` unter der Adresse.

## Dienste mit besonderer Einrichtung

### GPT Image 2.6

GPT Image 2.6 läuft über ein Konto für **OpenAI**. **GPT Image 2.6 Flare** ist das schnellere Modell. **GPT Image 2.6 Sunburst** liefert höhere Qualität und liefert über mehrere Bearbeitungen hinweg einheitlichere Ergebnisse. Beide unterstützen dieselben Größen und transparenten Hintergründe wie GPT Image 2.5, und **Bildqualität** reicht bis **Max.**.

Das Modell plant jedes Bild, bevor es zeichnet. Soll es weniger planen, füge `{"complexity": "low"}` oder `{"complexity": "medium"}` zu den **Custom parameters** (eigene Parameter) des Bildmodells hinzu. Der Standard ist `high`. Eine höhere Komplexität kann länger dauern und bei einer Bearbeitung mehr verändern, als du verlangt hast.

GPT Image 2.6 kann auch ein kurzes GIF in Endlosschleife erzeugen. Marinara fordert eines nur dort an, wo eine Funktion oder ein heruntergeladener Agent GIFs anbietet:

| Limit | Wert |
| --- | --- |
| Konto | **OpenAI** mit API-Key |
| Modelle | GPT Image 2.6 Flare oder Sunburst |
| Frames | 2 bis 12, standardmäßig 9 |
| Dauer pro Frame | 20 bis 2.000 ms, standardmäßig 200 ms |
| Frame-Größe | Rund 0,66 MP: 816x816 quadratisch, 608x1088 im Hochformat |
| Gesendete Bilder | Keine. Ein GIF entsteht allein aus dem Prompt |
| Transparenter Hintergrund | Nein |

OpenAI erlaubt mehr Frames, veröffentlicht aber nicht, wie viele Pixel ein GIF haben darf. Deshalb bleibt Marinara bei 12 kleinen Frames. **OpenAI (ChatGPT)**, **OpenRouter**, **NanoGPT** und andere Dienste können keine GIFs erzeugen. Marinara lehnt solche Anfragen ab, bevor es irgendetwas sendet, du zahlst also nichts. Marinara sendet GIF-Anfragen an ein Konto vom Typ **OpenAI-compatible** genauso wie an OpenAI.

Ein gescheitertes GIF wird nie durch ein Standbild ersetzt. Antwortet der Dienst mit einem Standbild, schlägt die Anfrage fehl. Das Modell, das bei der Aufgabe **Images** unter **If it fails** (falls es fehlschlägt) eingetragen ist, wird nur versucht, wenn es GIFs erzeugen kann.

> **Warnung:** OpenAI veröffentlicht keinen Preis für ein GIF. Rechne damit, dass ein GIF so viel kostet wie mehrere Bilder, und auch ein Standbild, das stattdessen zurückkommt, wird berechnet.

### OpenAI (ChatGPT)

Dieser Dienst nutzt statt eines API-Keys deinen ChatGPT-Tarif. Für Bilder brauchst du also kein API-Guthaben bei OpenAI.

1. Installiere auf dem Rechner, auf dem Marinara läuft, die Codex CLI und führ einmal `codex login` aus. Es ist dieselbe Anmeldung, die auch das ChatGPT-Konto für Chats nutzt. Siehe [Abo-Verbindungen für Claude, ChatGPT und Grok](../connections/subscription-clis.md#openai-chatgpt).
2. Wähle **OpenAI (ChatGPT)**. Key oder Adresse musst du nicht eintragen. Marinara trägt das Modell `gpt-image-2` ein, das auch Codex für Bilder verwendet.

**Test** im Menü **⋯** des Kontos prüft nur, ob Marinara deine Codex-Anmeldung lesen kann. **Test image** erzeugt ein echtes Bild und wird auf deine Bildlimits bei ChatGPT angerechnet. Dieser Dienst kann keine GIFs erzeugen, auch nicht mit einer Modell-ID von GPT Image 2.6. Sind Referenzbilder dabei, sendet Marinara eine Bearbeitungsanfrage mit bis zu 16 davon. ChatGPT liefert unter Umständen eine andere Pixelgröße, deshalb nennt Marinara das gewünschte Seitenverhältnis zusätzlich im Prompt. Dieser Dienst nutzt den Bild-Endpunkt von ChatGPT, den auch Codex nutzt, und nicht die öffentliche OpenAI-API. OpenAI kann ihn deshalb ohne Vorankündigung ändern.

### Arli AI

Der Dienst führt gehostete Stable-Diffusion-Modelle aus. Ein Modell ist Pflicht, tipp also den Namen des gewünschten Bildmodells von Arli AI ein. Er nutzt dieselben Felder unter **Local image defaults** (Standardwerte für lokale Bilder) wie SD Web UI, siehe [Local Image Defaults](#local-image-defaults-per-connection). Das erste Referenzbild dient als Ausgangsbild. Dieser Dienst ist nur für Bilder gedacht. Für Chat-Modelle von Arli AI siehe [Unterstützte KI-Anbieter](../connections/providers-reference.md#arli-ai).

### NovelAI

NovelAI hat seinen Schwerpunkt auf Artwork im Anime-Stil. Bei V4-, V4.5- und V5-Modellen sendet Marinara für Storyboards, Illustrator-Szenen und Bilder von Professor Mari native Prompts für die einzelnen Charaktere, einen für jeden sichtbaren Charakter, auch wenn nur einer sichtbar ist. Ein Charakter-Prompt enthält nur dann eine Position, wenn die Szene ein klares Layout hat; sonst platziert NovelAI die Charaktere selbst. Präzise Referenzbilder funktionieren auf V4.5- und V5-Modellen.

`nai-diffusion-5-full-medium` ist V5 Full mit NovelAIs Aufwandsstufe Medium. Schritte, Sampler, Noise Schedule und Guidance Rescale legt NovelAI dafür selbst fest und nimmt auch keine unerwünschten Inhalte (Undesired Content) von dir entgegen. Deshalb lässt Marinara deine Werte dafür und deinen negativen Prompt weg.

### Venice.ai

Marinara nutzt den nativen Bild-Endpunkt von Venice, schaltet den optionalen Safe-Mode-Weichzeichner von Venice ab und rechnet die gewünschten Maße in das Größenformat des jeweiligen Modells um. Die eigenen Richtlinien oder Modellgrenzen von Venice können eine Anfrage trotzdem ablehnen.

### Z.AI

Nutze einen allgemeinen API-Key von Z.AI. Keys aus dem GLM Coding Plan und die Adresse `/api/coding/paas/v4` funktionieren für Bilder nicht. Wähle **GLM-Image** oder **CogView 4**. Marinara rechnet das Seitenverhältnis in eine Größe um, die das Modell unterstützt, und lädt das temporäre Ergebnis in den lokalen Speicher herunter. Der Dienst beherrscht nur Text-to-Image und schickt keine Referenzbilder mit.

### Atlas Cloud

Marinara lädt den aktuellen Katalog von Atlas Cloud für Text-to-Image und Image-to-Image. Klappt das nicht, zeigt Marinara eine Startliste (Nano Banana, Gemini Flash Image, FLUX 1.1 Pro). Du kannst jederzeit eine genaue Modell-ID eintippen. Aufträge laufen asynchron: Marinara startet den Auftrag und fragt nach, bis das Bild fertig ist. Vor jeder Anfrage liest Marinara die veröffentlichte Eingabeliste des Modells und sendet Seitenverhältnis, Auflösung und Referenzbilder so, wie das Modell sie annimmt. Referenzbilder gehen an Modelle für Edit, Image-to-Image, Reference-to-Image und Kontext. Um sie mit Nano Banana 3 oder FLUX 3.1 zu nutzen, wähl die Modell-ID, die auf `/edit` endet.

### fal.ai

Erstelle bei [fal.ai](https://fal.ai/dashboard/keys) einen API-Key. Die Startliste enthält FLUX.1, FLUX 3.1, Nano Banana 3 und Muse Image 2. Du kannst die ID eines anderen Text-to-Image-Endpunkts mit kompatibler Ein- und Ausgabe eintippen. **Test** im Menü **⋯** des Kontos prüft nur die Einrichtung. **Test image** sendet eine echte Anfrage und verbraucht fal.ai-Guthaben.

Marinara sendet den Prompt und die Maße und lädt das erste zurückgegebene Bild herunter. Negative Prompts werden als Text angehängt. Nutze **Custom parameters** für Modelloptionen wie `seed`, `num_inference_steps` oder `image_size`. Der Dienst nutzt synchrone Text-to-Image-Anfragen, sendet keine Referenzbilder und setzt unterbrochene Aufträge nicht fort. Siehe die [API-Referenz](https://fal.ai/models/fal-ai/flux/schnell/api) des Modells.

### SpicyAPI

Erstelle in der [SpicyAPI-Konsole](https://spicyapi.ai/console/keys) einen Key und wähle **SpicyAPI**. Marinara trägt das Modell `alibaba/z-image-spicy-pro/text-to-image` ein. Du kannst eine andere ID eintippen, etwa `bytedance/seedream-5.0-pro/text-to-image`. **Test** im Menü **⋯** des Kontos liest die Modellliste, das kostet also nichts. **Test image** erzeugt ein echtes Bild und verbraucht dein Guthaben.

Wähle den Dienst **SpicyAPI**. Nutze weder **OpenAI** noch ein OpenAI-kompatibles Konto mit einer SpicyAPI-Adresse. Die Adresse im OpenAI-Stil von SpicyAPI verarbeitet nur Text.

Jedes Modell hat eigene Einstellungen. Marinara fragt bei SpicyAPI nach, welche das Modell akzeptiert, und sendet nur diese, in der nächstliegenden Form, die das Modell anbietet (Seitenverhältnis, Breite und Höhe oder eine feste Größe). Hat ein Modell kein Feld für einen negativen Prompt, wird der negative Prompt ans Ende des Prompts angehängt. Nutze **Custom parameters** für weitere Optionen wie `seed`, `resolution` oder `loras`.

Jedes Bild ist ein Auftrag. Marinara wartet, fragt nach etwa einer Minute erneut nach und lädt dann das Ergebnis herunter. Bricht die Verbindung ab, nimmt Marinara denselben Auftrag wieder auf, statt für einen neuen zu bezahlen. Edit-Modelle (IDs, die auf `/edit` enden) erhalten deine Referenzbilder. SpicyAPI nimmt bis zu 1 MB pro Bild und 2 MB pro Anfrage an, deshalb verkleinert Marinara größere Bilder und lässt überzählige weg, die nicht hineinpassen.

### SwarmUI

SwarmUI kann ComfyUI-Arbeit über seine eigene Warteschlange verteilen. Ein lokaler Server ohne Benutzerkonten braucht keinen Key. Verlangt dein Server ein Konto, füge ein Swarm Auth token in **API-Key** ein. Die Modellliste zeigt die Modelle auf deinem SwarmUI-Server.

Das Feld **ComfyUI workflow (optional)** kann leer bleiben. Lass es leer, um die eigenen Bildeinstellungen von SwarmUI zu nutzen, oder füge einen Workflow ein (siehe unten). Schalte **Save images in SwarmUI** (Bilder in SwarmUI speichern) unter **Local image defaults** ein, um jedes Bild zusätzlich im Ausgabeordner von SwarmUI abzulegen. Marinara behält in jedem Fall eine eigene Kopie.

### Lokale Dienste im eigenen Netzwerk

`localhost` meint den Rechner, auf dem Marinara läuft. Lokale Bildserver auf diesem Rechner funktionieren ohne weitere Einrichtung. Läuft der Server auf einem anderen Rechner in deinem Netzwerk, nimm die Adresse dieses Rechners. Für einen Bildserver vom Typ **OpenAI-compatible** gibst du dort außerdem lokale Netzwerkadressen in der Serverkonfiguration frei. Siehe die [Referenz zur Server-Konfiguration](../CONFIGURATION.md).

Liefert ein Dienst statt der Bilddaten eine URL, lädt Marinara öffentliche CDN-URLs über die üblichen Prüfungen für ausgehende Anfragen herunter. Eine private oder Loopback-URL als Ergebnis akzeptiert Marinara nur, wenn Schema, Hostname und Port exakt zum eingerichteten Bilddienst passen. Weiterleitungen von dieser Adresse dürfen nicht zu einem anderen lokalen Dienst springen. Legt ein lokaler Proxy die Ergebnisse unter einer anderen privaten Adresse ab, richte ihn so ein, dass er diese Dateien über dieselbe Adresse wie seine Bild-API ausliefert.

<a id="edit-an-existing-picture"></a>

## Ein vorhandenes Bild bearbeiten

Öffne ein Bild in einer Galerie und wähl **Regenerate image** (Bild neu generieren). Für einen Avatar klickst du im Charakter- oder Persona-Editor im Abschnitt **Basics** auf **Edit** (Bearbeiten). Wähl ein Bildmodell und dann **Edit image** (Bild bearbeiten). Welche Steuerelemente erscheinen, hängt vom gewählten Dienst ab:

| Dienst | Bearbeitung des ganzen Bilds | Bearbeitung mit gemalter Maske |
| --- | --- | --- |
| NovelAI (eigener Dienst) | Ja | Ja |
| SD Web UI (AUTOMATIC1111 / Forge) | Ja | Ja |
| Draw Things | Ja | Nein |

Ändere den Prompt und **Strength** (Stärke) und wähl dann **Apply edit** (Bearbeitung übernehmen). Wo Maskenwerkzeuge verfügbar sind, mal den Bereich aus, der neu gezeichnet werden soll, und wähl **Inpaint image** (Bild mit Inpainting bearbeiten). **Noise** (Rauschen) und **Reuse original seed** (ursprünglichen Seed wiederverwenden) gibt es nur beim eigenen Dienst von NovelAI. Andere Dienste unterstützen weiterhin die normale Neugenerierung mit geändertem Prompt.

Bearbeitungen nutzen das angezeigte Bild als Ausgangsleinwand. Wechselst du zu einem Dienst ohne Maskenunterstützung, wird die gemalte Maske gelöscht. Eine Avatar-Bearbeitung bleibt eine Vorschau, bis du **Use as avatar** (als Avatar verwenden) wählst.

## ComfyUI-Workflow-JSON und RunPod

Bei **ComfyUI**, **SwarmUI** und **RunPod Serverless (ComfyUI)** erscheint ein Feld **ComfyUI workflow (optional)** oder **(required)**. Füge dort ein Workflow-JSON ein, das du in ComfyUI über **Save (API Format)**, **Export (API)** oder **Export to API** exportiert hast, je nach ComfyUI-Version. Bei ComfyUI und SwarmUI ist es optional, bei RunPod Pflicht. RunPod braucht dein RunPod-API-Token als API-Key, eine **RunPod endpoint ID** und den Workflow.

Setze diese Textmarker an die Stellen im Workflow, an denen Marinara einen Wert einfüllen soll:

- `%prompt%` und `%negative_prompt%` für die Prompts.
- `%width%`, `%height%` und `%seed%` für Bildgröße und Seed.
- `%model%`, `%steps%`, `%cfg%`, `%sampler%`, `%scheduler%` und `%denoise%` für die Einstellungen der Generierung.
- `%reference_image%` sowie `%reference_image_01%` bis `%reference_image_04%` für die Bilddaten der Referenzbilder.
- `%reference_image_name%` sowie `%reference_image_name_01%` bis `%reference_image_name_04%`, um Referenzbilder hochzuladen und ihre Dateinamen für einen LoadImage-Node in ComfyUI einzufügen.

Am wichtigsten ist `%prompt%`. Fehlt er, warnt dich der Editor. Bei ComfyUI nutzt ein leeres Feld einen eingebauten Standard-Workflow. Bei SwarmUI gelten dann die eigenen Einstellungen von SwarmUI. RunPod hat keinen Standard, deshalb ist der Workflow dort Pflicht. Alle drei nehmen bis zu 4 rohe base64-Referenzbilder an. Die Platzhalter für den Dateinamen-Upload funktionieren bei ComfyUI und RunPod, nicht bei SwarmUI.

Die vollständigen Exportschritte, Beispiele, die Regeln für Anführungszeichen, Referenzbilder, charakterspezifische Workflows, den Netzwerkzugriff und die Fehlerbehebung findest du unter [ComfyUI-Workflow einrichten](comfyui.md).

<a id="local-image-defaults-per-connection"></a>

## Local Image Defaults pro Verbindung

Bei **SD Web UI (AUTOMATIC1111 / Forge)**, **ComfyUI**, **NovelAI**, **Draw Things**, **Arli AI**, **SwarmUI** und **RunPod Serverless (ComfyUI)** erscheint an einem Bildmodell das Panel **Local image defaults**. Draw Things und Arli AI zeigen die Felder von SD Web UI. SwarmUI und RunPod zeigen die Felder von ComfyUI. Diese Werte gelten nur, wenn dieses Modell ein Bild erzeugt. **Reset** (Zurücksetzen) stellt die eingebauten Werte wieder her.

Jeder Dienst hat ein Feld **Seed**. Mit -1 bekommt jedes Bild einen zufälligen Seed. Jede andere Zahl wird jedes Mal als Seed verwendet. Die übrigen Felder hängen vom Dienst ab.

| Dienst | Feld | Standard |
| --- | --- | --- |
| AUTOMATIC1111 / Forge | Steps | 20 |
| AUTOMATIC1111 / Forge | CFG scale | 7 |
| AUTOMATIC1111 / Forge | Sampler | Euler a |
| AUTOMATIC1111 / Forge | Img2img denoise | 0.6 |
| ComfyUI | Steps | 20 |
| ComfyUI | CFG scale | 7 |
| ComfyUI | Sampler | euler_ancestral |
| ComfyUI | Scheduler | normal |
| ComfyUI | Denoise | 1 |
| NovelAI | Steps | Automatisch |
| NovelAI | Prompt guidance | Automatisch |
| NovelAI | Sampler | k_euler_ancestral |
| NovelAI | Noise schedule | karras |

Jeder Dienst hat außerdem die Felder **Prompt prefix** und **Negative prefix**. Text darin wird jedem Prompt dieses Modells vorangestellt. AUTOMATIC1111 / Forge und ComfyUI haben ein Feld **Clip skip**. AUTOMATIC1111 / Forge ergänzt den Schalter **Restore faces**. ComfyUI ergänzt einen Schalter, der einen winzigen Platzhalter hochlädt, wenn kein Referenzbild mitkommt. Er spielt nur bei eigenen Workflows mit Referenz-Platzhaltern eine Rolle. NovelAI ergänzt **Guidance rescale** und **UC preset**.

Bei NovelAI sind **Steps** und **Prompt guidance** standardmäßig leer. Das bedeutet **Automatic** (automatisch): Marinara sendet den Standardwert, den NovelAI selbst für das Modell vorsieht, und zeigt ihn im leeren Feld an. Das sind 23 Schritte und eine Guidance von 7 bei V5, 5 bei V4.5 und 5,5 bei V4. Gib eine Zahl ein, um deinen eigenen Wert zu nutzen. Leere das Feld, um zum automatischen Wert zurückzukehren.

NovelAI hat außerdem die Einstellung **Hintergrunddatensatz für Hintergrundbilder**, die standardmäßig aus ist. Wenn du sie einschaltest, wird bei V4.5- und V5-Modellen für Hintergrundbilder (Hintergründe in Charakter- und Persona-Galerien, Szenenhintergründe für Chats und Illustrator, Ortsbilder in der Chat-Galerie und Game-Hintergründe) der NovelAI-Tag `background dataset` vorangestellt. NovelAIs Hintergrunddatensatz liefert eher fotografische Bilder. Lass die Einstellung deshalb aus, wenn deine Hintergründe zu einem Chat im Anime-Stil passen sollen.

<a id="transparent-backgrounds"></a>

## Transparente Hintergründe

Sprites sowie Sticker- und Emoji-Bögen sehen mit einem transparenten Hintergrund am besten aus. Jedes Bildmodell hat eine Einstellung **Transparente Hintergründe**, die angibt, ob es einen solchen Hintergrund erzeugen kann:

- **Automatisch** ist die Standardeinstellung und nutzt Marinaras Wissen über das Modell. Für GPT Image 1, 1.5, 2.5 und 2.6 bei OpenAI, OpenRouter oder OpenAI (ChatGPT), für NovelAI V5 (Full oder Curated) beim eigenen Dienst von NovelAI sowie für Nano Banana 3, Riverflow Pro ab 2.5, MAI Image 2.7 und Seedream 5.0 und 5.5 bei OpenRouter wird **Automatisch (unterstützt)** angezeigt. Für alle anderen Modelle einschließlich GPT Image 2 wird **Automatisch (nicht unterstützt)** angezeigt.
- **Unterstützt**: Das Modell oder der Workflow liefert Bilder mit einem wirklich transparenten Hintergrund, etwa ein ComfyUI-Workflow, der den Hintergrund vor dem Speichern entfernt.
- **Nicht unterstützt**: Es wird immer die einfarbige Fläche verwendet, die Marinara entfernt, selbst wenn das Modell mehr könnte.

Wenn das Modell transparente Bilder erzeugt, wird für Sprites und Bögen ein transparenter Hintergrund angefordert und das Ergebnis genau wie gezeichnet beibehalten. Andernfalls wird das Modell um einen einfarbigen grünen, magentafarbenen oder cyanfarbenen Hintergrund gebeten, den Marinara entfernt. Unabhängig von der Einstellung wird ein Bild, das bereits transparent zurückkommt, nie erneut bereinigt. Liefert ein Modell mit Transparenzunterstützung ein Bild mit undurchsichtigem Hintergrund, bleibt es unverändert und wird bei der Sprite-Prüfung markiert. Dort entfernt **Bereinigung anwenden** den Hintergrund.

NovelAI erhält dafür seine eigenen Tags, `transparent background, alpha transparency`, ohne die Ersatzanweisung für einen einfarbigen Hintergrund. Ein Modell, das Tags verwendet, würde diese als etwas verstehen, das es zeichnen soll.

Ein OpenAI-kompatibler Server, der eine eigene Option für Transparenz braucht, kann sie über **Eigene Parameter** erhalten, zum Beispiel `"background": "transparent"`.

## Referenzbilder je nach Dienst

Ein Referenzbild ist ein vorhandenes Bild, das du zusammen mit dem Prompt schickst. So behält das neue Bild etwa das Gesicht eines Charakters oder einen Kunststil bei.

| Dienst | Referenzbilder |
| --- | --- |
| OpenAI | Bis zu 16, nur GPT-Image-Modelle. Keine für ein GIF |
| OpenAI (ChatGPT) | Bis zu 16 |
| NovelAI | Bis zu 16, nur V4.5- und V5-Modelle |
| xAI / Grok | Bis zu 3 |
| NanoGPT | Bis zu 3, innerhalb des Limits des Modells. Keine bei Text-to-Image-Modellen |
| ComfyUI, RunPod Serverless (ComfyUI), SwarmUI | Bis zu 4, über Workflow-Platzhalter |
| Arli AI, SD Web UI, Draw Things | Nur das erste Bild, als Image-to-Image |
| Atlas Cloud | Nur Modelle, die Bilder bearbeiten, bis zum Limit des Modells |
| SpicyAPI | Nur Edit-Modelle, bis zum Limit des Modells, passend verkleinert |
| OpenRouter | Bis zu dem Limit, das OpenRouter für das Modell angibt |
| Venice.ai, Z.AI | Bei Text-to-Image nicht unterstützt |
| Pollinations, Stable Horde, fal.ai | Nicht unterstützt |

Präzise Referenzbilder funktionieren bei NovelAI auf V4.5- und V5-Modellen wie `nai-diffusion-4-5-full` oder `nai-diffusion-5-full`. Auf einem älteren Modell erzeugt Marinara das Bild ohne die Referenzen und schreibt eine Warnung ins Server-Log. V5 kennt keine Stiltreue und ignoriert deshalb **Stiltreue (nur V4.5)**. NovelAI berechnet bei jedem erzeugten Bild 5 Anlas pro Referenzbild.

Um diese Kosten zu begrenzen, stell in den NovelAI-Einstellungen der Verbindung **Referenzbilder pro Bild** ein. Bleibt das Feld leer, gibt es kein Limit. Die Stilreferenz zählt mit. Hat ein Chatbild (Illustrator, Selfies, Regenerate) mehr Referenzen als das Limit erlaubt, lässt Marinara zuerst Lorebook-Bilder weg, dann den Maps-Ort, dann Outfit-Bilder. Die eigenen Bilder der Charaktere bleiben am längsten erhalten. Bei anderen Funktionen, die diese Verbindung nutzen, etwa Game mode und Agentenpaketen, behält Marinara die ersten Bilder in der Liste und lässt den Rest weg. Ein Limit von 0 sendet gar keine Referenzen.

**Referenzstärke** in denselben Einstellungen legt fest, wie genau sich ein Bild an seine Referenzen hält. Auf V5 reicht sie bis 5, und laut NovelAI funktioniert eine recht hohe Stärke oft am besten, deshalb steht sie standardmäßig auf 2. Erhöhe sie, wenn deine Charaktere nicht wie sie selbst aussehen. Verringere sie, wenn Bilder die Pose oder den Gesichtsausdruck einer Referenz übernehmen; das passiert bei sehr hohen Werten. V4.5 reicht nur bis 1, eine höhere Zahl zählt dort als 1. Sie gilt für alle Referenzbilder außer der Stilreferenz, die ihre eigene **Stilstärke** hat.

Bei V5 sagen Chatbilder (Illustrator, Selfies, Regenerate) NovelAI, wozu jede Referenz dient. Ein Avatar, Character sheet oder Verwandlungsbild zeigt, wer der Charakter ist. Es wird deshalb mit ausgeschaltetem **Prefer same outfit** (gleiches Outfit bevorzugen) gesendet, und die Kleidung im Prompt hat Vorrang. Ein Bild eines getragenen Outfits wird mit eingeschalteter Option gesendet, damit das Outfit erhalten bleibt. Ein in der Garderobe mit **Nur das Outfit** markiertes Bild geht als Outfit-Referenz an NovelAI, die die Kleidung übernimmt und nicht das Gesicht. Das funktioniert am besten, wenn der Prompt die Kleidung nennt, auch nur mit ein oder zwei Wörtern: Ohne Kleidung im Prompt kopiert NovelAI das Outfit weiterhin aus den Referenzen. Orts- und Lorebook-Bilder behalten ihre üblichen Einstellungen.

**Charakterreferenzen ohne ihren Zeichenstil** sendet diese Bilder als NovelAIs Character-Referenz statt als Character & Style. Die Bilder vermitteln also, wer der Charakter ist und was er trägt, während die Stil-Tags deines Prompts den Kunststil bestimmen. Das betrifft auch die Avatar-Bilder, die gesendet werden, wenn du in der Garderobe eines Charakters ein Outfit generierst, und die Charaktere, die von Agentenpaketen wie Otome Hearth gezeichnet werden. Die Option ist standardmäßig aus und gilt nur für V5.

<a id="use-another-model-for-pictures-with-references"></a>

## Ein anderes Modell für Bilder mit Referenzen nutzen

Manche Bildmodelle zeichnen gut, auch wenn sie nur Text bekommen. Andere übernehmen ein Gesicht oder ein Outfit aus Referenzbildern. Du kannst beide nutzen: Ein Modell zeichnet deine gewöhnlichen Bilder und gibt jedes Bild mit Referenzen an das andere weiter.

Bevor du anfängst, füge beide Modelle hinzu. Siehe [Einen Bilddienst hinzufügen](#add-an-image-service).

1. Öffne unter **Connections** das Bildmodell, das deine gewöhnlichen Bilder zeichnet.
2. Wähl unter **Connection for pictures with references** (Verbindung für Bilder mit Referenzen) das andere Bildmodell aus.
3. Klick auf **Save** (Speichern).

Das andere Modell zeichnet jetzt jedes Bild, zu dem ein Referenzbild mitgeschickt wird: ein Avatar oder ein Charakterbogen, ein Outfit, ein Bild aus einem Lorebook-Eintrag, ein Bild eines Ortes oder ein vorhandenes Bild, das Professor Mari für dich ändern soll. Dabei gelten seine eigenen Einstellungen, seine **Image prompting instructions** (Anweisungen für Bild-Prompts) und sein Stilprofil. Ein für den Chat gewähltes Stilprofil hat weiterhin Vorrang. Die Gallery speichert den Namen des Modells, das das Bild gezeichnet hat. Ein Bild ohne Referenzbilder bleibt beim ersten Modell.

Wenn es nicht funktioniert hat: Eine Zeile unter dem Feld weist dich darauf hin, wenn das andere Modell keine Referenzbilder annimmt. Dann zeichnet das erste Modell alle Bilder, genau wie bei der Auswahl **This connection** (Diese Verbindung) oder nachdem du das andere Modell gelöscht hast.

In diesen Fällen gilt die Einstellung nicht:

- **Regenerate image** bleibt bei dem Modell, das das Bild gezeichnet hat, oder nutzt das Modell, das du dort auswählst.
- **Edit image** und **Inpaint image** nutzen das Modell, das du dort auswählst.
- Ist **Send avatar references** (Avatar-Referenzen senden) aus, wird der Prompt nach den **Image prompting instructions** des ersten Modells geschrieben, auch wenn ein Charakterbogen mitgeht und das andere Modell zeichnet.
- Manche heruntergeladenen Agenten fordern ihre Bilder direkt an, deshalb zeichnet das erste Modell sie alle.
- Was beim anderen Modell selbst unter **Connection for pictures with references** eingestellt ist, wird ignoriert.

<a id="queue-media-generation-requests"></a>

## Bild- und Videoanfragen in die Warteschlange stellen

Der Schalter **Bild- und Videoanfragen einreihen** sitzt unter **Einstellungen → Bilder und Videos → Allgemeine Generierungen**. Standardmäßig ist er an.

Ist er an, schickt Marinara Bildaufträge an jedes Bildkonto einzeln nacheinander und Videoaufträge an jedes Videokonto ebenso, jeweils in einer eigenen Warteschlange. Ein Bild und ein Video für dasselbe Konto können gleichzeitig laufen. Die Warteschlangen gelten für jede Funktion, die Bilder oder Videos anfordert: den Illustrator, Tracker, Befehle, die Gallery, Game-Assets und heruntergeladene Agenten wie Slurp. Zwei Modelle mit derselben Adresse und demselben API-Key teilen sich eine Warteschlange. Verschiedene Konten laufen weiterhin gleichzeitig. Bei NovelAI kommt außerdem eine kurze Pause zwischen den Aufträgen hinzu. Antwortet NovelAI, dass es ausgelastet ist, wartet Marinara und versucht es noch zweimal.

Lass ihn an bei Diensten, die zwei gleichzeitige Anfragen ablehnen. Schalte ihn nur aus, wenn dein Dienst viele Anfragen gleichzeitig verkraftet und es schneller gehen soll.

## Verwandte Anleitungen

- [ComfyUI-Workflow einrichten](comfyui.md)
- [Illustrator-Agent](illustrator-agent.md)
- [Bild-Stilprofile](style-profiles.md)
- [Szenen-Hintergründe und die Gallery](scene-backgrounds.md)
- [Selfies](../conversation/selfies.md)
- [Unterstützte KI-Anbieter](../connections/providers-reference.md)
