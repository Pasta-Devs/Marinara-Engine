# Unterstützte KI-Anbieter

Diese Seite ist ein Nachschlagewerk zu den wichtigsten Diensten, mit denen sich Marinara Engine verbinden kann: wo du den API-Key bekommst, welche Adresse standardmäßig gilt und welche Besonderheiten es gibt. Wie du ein Konto Schritt für Schritt hinzufügst, erklärt [Verbindung zu einem KI-Anbieter herstellen](connecting-to-a-provider.md) – lies das zuerst.

Den Dienst wählst du im Fenster **Add account** (Konto hinzufügen), im Abschnitt für seine Aufgabe: **Chat**, **Images & video** (Bilder und Video), **Voice** (Stimme) oder **Decisions** (Entscheidungen). Die Kachel trägt den Namen, der unten steht. Die Adresse ist die Webadresse, an die Marinara die Anfragen schickt. Im Konto-Editor heißt sie **Address** (Adresse), im Modell-Editor **Base URL**. Bei bekannten Diensten trägt Marinara sie selbst ein. Ändere sie nur für einen Proxy oder einen Server, den du betreibst.

Modelle ändern sich oft, deshalb listet diese Seite keine auf. Nach dem Verbinden lädt die Modellliste in der Auswahl. Klick in der Auswahl auf **Refresh model list** (Modellliste aktualisieren), um sie neu zu laden.

## Chat-Dienste

Diese Dienste nutzen einen API-Key, außer den drei Abo-Diensten, die eine Anmeldung auf deinem Rechner nutzen.

| Dienst | Wo du einen Key bekommst |
| --- | --- |
| LinkAPI | `linkapi.ai` |
| OpenAI | `platform.openai.com/api-keys` |
| Anthropic | `console.anthropic.com/settings/keys` |
| Google Gemini | `aistudio.google.com/apikey` |
| Google Vertex AI | `cloud.google.com/vertex-ai/docs/authentication` (Anleitung zu den Zugangsdaten) |
| Mistral | `console.mistral.ai/api-keys` |
| Cohere | `dashboard.cohere.com/api-keys` |
| OpenRouter | `openrouter.ai/keys` |
| NanoGPT | `nano-gpt.com/api` |
| xAI / Grok | `console.x.ai` |
| Arli AI | `www.arliai.com/account` |
| Z.AI | `z.ai/manage-apikey/apikey-list` |
| DeepSeek | `platform.deepseek.com/api_keys` |
| AI Horde | `aihorde.net/register` (optional, siehe [AI Horde](#ai-horde)) |
| BeaverNet | `net.beaverai.org/account` |
| OpenAI-compatible, Claude (Subscription), OpenAI (ChatGPT), Grok CLI (Subscription) | Keine Key-Seite. Siehe die Hinweise unten. |

Standardadressen, die Marinara für dich einträgt:

- LinkAPI: `https://linkapi.ai/v1` (ein OpenAI-kompatibles Gateway mit eigenem Key)
- OpenAI: `https://api.openai.com/v1`
- Anthropic: `https://api.anthropic.com/v1`
- Google Gemini: `https://generativelanguage.googleapis.com/v1beta`
- Google Vertex AI:
  `https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1`
- Mistral: `https://api.mistral.ai/v1`
- Cohere: `https://api.cohere.ai/compatibility/v1`
- OpenRouter: `https://openrouter.ai/api/v1`
- NanoGPT: `https://nano-gpt.com/api/v1`
- xAI / Grok: `https://api.x.ai/v1`
- Arli AI: `https://api.arliai.com/v1`
- Z.AI: `https://api.z.ai/api/paas/v4`
- DeepSeek: `https://api.deepseek.com/v1`
- AI Horde: `https://oai.aihorde.net/v1`
- BeaverNet: `https://net.beaverai.org/v1`
- OpenAI-compatible und die Abo-Dienste: keine. Du trägst eine Adresse ein, oder es wird keine gebraucht.

Alle Key-Seiten beginnen mit `https://`.

Die drei Abo-Dienste blenden die Felder **API key** und Adresse aus. Embeddings bieten sie nicht. Installation und Anmeldung beschreibt [Abo-Verbindungen für Claude, ChatGPT und Grok](subscription-clis.md); dort steht auch der Planverbrauch.

Ein Aggregator ist ein Dienst, bei dem ein einziger Key Modelle vieler Firmen erreicht. OpenRouter und NanoGPT sind Aggregatoren. Ein Gateway ist dieselbe Idee für einen Proxy, den du betreibst oder mietest.

## Hinweise zu den Diensten

### OpenAI

**OpenAI** betreibt die GPT-Modelle. Für DALL-E-Bilder fügst du **OpenAI** hinzu und wählst im selben Konto Modelle vom Typ **Image** (Bild). Das gilt auch für die anderen Dienste, die mit demselben Key Bilder erzeugen.

### Anthropic

**Anthropic** betreibt die Claude-Modelle. Mit Prompt-Caching kann der Dienst den Anfang deines Prompts wiederverwenden, was lange Chats günstiger machen kann. Schalte es im Modell-Editor mit **Enable prompt caching** (Prompt-Caching aktivieren) ein. **Anthropic** bietet keine Embeddings (siehe [Embeddings](#embeddings)).

### Google Gemini und Google Vertex AI

**Google Gemini** betreibt die Gemini-Modelle über Google AI Studio. Es ist die einfachere der beiden Google-Optionen. Bei beiden Google-Optionen schaltet Marinara die einstellbaren Sicherheitsfilter von Google aus, außer für Kategorien, die du selbst unter **Custom Parameters** (eigene Parameter) festlegst. Die grundlegenden Schutzmaßnahmen von Google, etwa zum Schutz von Kindern, gelten weiterhin.

**Google Vertex AI** betreibt Gemini über ein Google-Cloud-Projekt und braucht mehr Einrichtung. Bearbeite die Adresse und ersetze `YOUR_PROJECT_ID` durch deine Projekt-ID. Ändere die Region, falls sie nicht `us-central1` lautet. Das Feld **API key** akzeptiert jede der folgenden Arten von Zugangsdaten, und Marinara erkennt, welche du eingefügt hast:

1. Einen Service-Account-JSON-Key (eine Datei von Google Cloud, die einen Service-Account benennt).
2. Ein OAuth-Zugriffstoken, zum Beispiel aus `gcloud auth print-access-token`.
3. Einen Vertex-API-Key.

**Gemini 4 Argon**, **Gemini 4 Carbon** und **Gemini 4 Neon** laufen laut einem Hinweis im Code von Marinara, der der Dokumentation von Google folgt, nur an den Standorten `global`, `us` und `eu`, nicht in einer einzelnen Region wie `us-central1`. Um eines davon zu nutzen, setz die Adresse auf `https://aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/global`. Bei einem anderen Standort gibt Google einen Fehler zurück, und Marinara zeigt ihn an.

### Cohere

**Cohere** nutzt seinen OpenAI-kompatiblen Endpunkt. Fügst du eine ältere Cohere-v2-Adresse ein, stellt Marinara sie für dich auf den Kompatibilitäts-Endpunkt um.

### OpenRouter

**OpenRouter** ist ein Aggregator mit zwei zusätzlichen Optionen im Modell-Editor:

- **Preferred provider** (bevorzugter Anbieter) zwingt die Weiterleitung zu genau einem benannten Backend. Der Name muss dem auf der OpenRouter-Modellseite entsprechen. Lass das Feld für automatische Weiterleitung leer.
- **Prompt-Caching aktivieren** markiert die Teile des Prompts, die das Modell für deine nächste Nachricht wiederverwenden kann, damit lange Chats weniger kosten. Für jedes Modell, das du einem OpenRouter-Konto hinzufügst, ist die Option anfangs eingeschaltet. Was markiert wird, hängt vom Modell ab:

| Modell | Was zwischengespeichert wird | Wie lange |
| --- | --- | --- |
| Claude | Der System-Prompt, der Chatverlauf bis zur **Cache-Tiefe** und die neueste Nachricht | 5 Minuten oder 1 Stunde mit **Erweitertes Token-Caching (1 Stunde)** |
| Qwen | Der System-Prompt und der Chatverlauf bis zur **Cache-Tiefe** | 5 Minuten |
| Gemini | Der System-Prompt | 5 Minuten |
| GPT-5.6 und neuer | Der System-Prompt, der Chatverlauf bis zu festen Punkten alle 10 Nachrichten, die mindestens um die **Cache-Tiefe** zurückliegen, und die neueste Nachricht | 30 Minuten |
| Ältere GPT-Modelle, DeepSeek, Grok, Kimi und andere | Der Dienst speichert von sich aus zwischen, mit oder ohne den Schalter | Vom Dienst festgelegt |

Marinara bittet OpenRouter außerdem, jeden Chat beim selben Backend zu belassen, damit der Cache deiner letzten Nachricht noch da ist. Das funktioniert auch bei ausgeschaltetem Schalter. **Bevorzugter Anbieter** legt stattdessen das Backend fest.
Wenn OpenAI selbst GPT-5.6 oder neuer ausführt, bleibt der Chatverlauf im Cache. Wenn Google Vertex das Modell ausführt, liest eine neue Nachricht nur den System-Prompt aus dem Cache, und nur ein unverändert erneut gesendeter Prompt wird vollständig daraus gelesen. Andere Dienste, an die OpenRouter GPT weiterleitet, etwa Azure und Amazon Bedrock, wurden nicht getestet. Damit OpenRouter zuerst OpenAI versucht, setze das Feld **Bevorzugter Anbieter** des Modells auf `openai`. Wenn OpenAI eine Anfrage nicht annehmen kann, schickt OpenRouter sie unter Umständen trotzdem an einen anderen Dienst, und diese Nachricht liest den Chatverlauf erneut ohne Cache ein.


Caching spart am meisten, wenn der Anfang des Prompts zwischen Nachrichten gleich bleibt. Siehe [Prompt-Caching](../prompts/conditional-prompts.md#prompt-caching).

> **Hinweis:** In den Cache zu schreiben kostet mehr als eine normale Eingabe, etwa das 1,25-Fache für Claudes 5-Minuten-Cache und das 2-Fache für seinen 1-Stunden-Cache. Daraus zu lesen kostet deutlich weniger. Siehe OpenRouters [Anleitung zum Prompt-Caching](https://openrouter.ai/docs/guides/best-practices/prompt-caching).

### NanoGPT

**NanoGPT** ist ein Aggregator ohne eingebaute Modellliste. Nach dem Verbinden lädt die Auswahl die Modelle, die dein Konto nutzen kann. Sie liest den detaillierten Katalog von NanoGPT und kennzeichnet, welche Modelle dein Abonnement abdeckt:

| Kennzeichen | Bedeutung |
| --- | --- |
| `1x` in Grün | Im Abonnement enthalten, zum normalen Satz. |
| Ein höherer Wert wie `2x` | Enthalten, aber jedes Eingabetoken verbraucht entsprechend viele Tokens deines Kontingents. |
| **Paid** | Nicht enthalten. Die Nutzung wird über dein bezahltes Guthaben abgerechnet. |
| Kein Kennzeichen | NanoGPT hatte keine Abonnementdaten dazu. |

#### Abonnementverbrauch

Mit einem NanoGPT-Abonnement kann das Konto dein aktuelles Kontingent anzeigen.

1. Klick in der Zeile des Kontos auf **⋯**, wähl **Edit account** (Konto bearbeiten) und öffne **Usage and balance** (Nutzung und Guthaben).
2. Sind Abfragen von außen ausgeschaltet, klick auf **Turn on** (einschalten). Um einen Verwaltungs-Key hinzuzufügen, klick auf **Add a usage-only key** (Key nur für die Nutzung hinzufügen), füge ihn ein und klick auf **Show usage** (Nutzung anzeigen).
3. Schalte **Show the usage meter on the card** (Nutzungsanzeige auf der Karte zeigen) ein und speichere.

Die Anzeige zeigt deine wöchentlichen und täglichen Eingabetoken-Kontingente, jeweils mit dem Rest und dem Zeitpunkt der Zurücksetzung, zum Beispiel `42M remaining · resets in 4d`. Ein Kontingent, das NanoGPT nicht melden kann, erscheint als unbekannt, nicht als ungenutzt. Ein inaktives Abonnement wird ausdrücklich gekennzeichnet, statt als voll dargestellt zu werden. Die Aktualisierungsschaltfläche liest es erneut.

Zwei Zugangsdaten können die Nutzung lesen:

- **Management key** (empfohlen). Erstelle unter `https://nano-gpt.com/settings#management-api-tokens` einen Key nur für Nutzungsabfragen. Er liest Kontingente, kann aber keine Modelle ausführen und kein Guthaben ausgeben. Marinara speichert ihn verschlüsselt und sendet ihn nur an den Verwaltungsendpunkt von NanoGPT.
- **Dein API-Key**, der verwendet wird, wenn kein Management key gespeichert ist. Das funktioniert, aber die Kontingentabfrage nutzt dann einen Key, mit dem sich dein Guthaben ausgeben lässt.

Dieselbe Anzeige erscheint unter dem Kontextbalken in der Verbindungsauswahl eines Chats und in dessen Einstellungen unter **Connection** (Verbindung). Sie erscheint nur, wenn das Modell des Chats ein NanoGPT-Modell mit eingeschalteter Anzeige ist, und nicht bei **Shuffle** (Zufallsauswahl).

### xAI / Grok

**xAI / Grok** betreibt die Grok-Modelle. Grok 4.6 und 4.7 haben ein Kontextfenster von 500.000 Tokens und Reasoning bis **Extra high**. Sie unterstützen die Chat-Tools einschließlich **Web Search** (Websuche), sodass Suchergebnisse in die fertige Antwort einfließen können.

### Arli AI

**Arli AI** ist ein gehosteter Chat-Dienst ohne eingebaute Modellliste. Nach dem Verbinden lädt die Auswahl seine Modelle. Für Bilder von Arli AI fügst du **Arli AI** hinzu und wählst im selben Konto Modelle vom Typ **Image**.

### Z.AI

**Z.AI** stellt die GLM-Modelle (GLM 5.4, GLM 5.3, GLM 5.3 Flash und frühere) über eine eigene API bereit. Modelle der Reihen GLM 5.2, 5.3 und 5.4 akzeptieren die Reasoning-Stufe **Maximum**. Die Standardadresse führt zum nutzungsabhängig abgerechneten Endpunkt. Der Coding Plan von Z.AI nutzt einen anderen Endpunkt, daher funktioniert ein Key für den Coding Plan hier möglicherweise nicht.

GLM 5.4 gibt es nur im GLM Coding Plan. Um es zu nutzen, setz die **Address** des Kontos auf `https://api.z.ai/api/coding/paas/v4`. GLM 5.4 denkt immer nach, deshalb bietet sein **Reasoning Effort** (Denkaufwand) die Stufen **Low**, **High** und **Max**, ohne **Off** (aus).

### DeepSeek

**DeepSeek** stellt `deepseek-flash` und `deepseek-v4-pro` bereit. DeepSeek denkt standardmäßig nach. **Reasoning Effort** nutzt hier die eigenen Stufen von DeepSeek, und **Off** schaltet das Nachdenken für diese Anfrage ab. Eine Anfrage mit mittlerer Stufe behandelt DeepSeek wie High. Das Nachdenken erscheint in der Antwort mit der üblichen Gedankenanzeige.

Manche Parameter gelten nicht, deshalb lässt das Panel sie weg: **Verbosity**, **Top K** und die Wiederholungsstrafen sind abgeschafft und werden ignoriert. **Temperature** und **Top P** bilden ein Paar, weil DeepSeek jeweils nur einen davon nutzt. **Temperature** siehst du, wenn das Nachdenken aus ist, **Top P**, wenn es an ist.

Verbinde DeepSeek über seine eigene Kachel, statt **OpenAI** auf die Adresse von DeepSeek zu richten. Der OpenAI-Dienst erwartet die Modelle von OpenAI. Bei einem DeepSeek-Modell blendet er deshalb die Regler für die Generierung aus und sendet fast keine deiner Einstellungen mit.

### AI Horde

**AI Horde** ist ein kostenloses Netzwerk, in dem Freiwillige Modelle auf ihren eigenen Computern betreiben. Seine Kachel richtet ein Konto vom Typ **OpenAI-compatible** mit der Adresse von AI Horde ein.

Im Feld **API key** steht anfangs der anonyme Key `0000000000`, der ohne Konto funktioniert. Anonyme Anfragen warten am längsten in der Warteschlange. Mit einem kostenlosen Key von `aihorde.net/register` wartest du kürzer, und du verdienst Kudos (Horde-Punkte, die deine Anfragen in der Warteschlange nach vorn bringen), wenn du deinen eigenen Computer mit dem Netzwerk teilst.

Die Modellliste zeigt die Modelle, die Freiwillige gerade betreiben, deshalb ändert sie sich oft. Die Warteschlange bestimmt, wie lange eine Antwort dauert: ein paar Sekunden oder mehrere Minuten. Überschreitet eine Antwort das Zeitlimit, versuch ein anderes Modell oder erhöhe die Zeitlimits des Servers (siehe [Zeitlimits](#timeouts)).

### BeaverNet

**BeaverNet** ist ein kostenloses Community-Netzwerk: Menschen mit ungenutzten Grafikkarten betreiben Modelle, und alle anderen nutzen sie. Seine Kachel richtet ein Konto vom Typ **OpenAI-compatible** mit der Adresse von BeaverNet ein. Einen kostenlosen Key erstellst du unter `net.beaverai.org/account`.

### OpenAI-compatible

**OpenAI-compatible** verbindet einen Server oder Proxy, der das Anfrageformat von OpenAI akzeptiert, etwa Ollama, LM Studio oder KoboldCpp. Im Fenster **Add account** erscheint der Dienst als **OpenAI-compatible address** (OpenAI-kompatible Adresse). Bei den meisten lokalen Servern kann der Key leer bleiben. Die Adresse trägst du selbst ein: die `/v1`-Adresse des Servers oder seine vollständige Chat-Adresse, die auf `/chat/completions` endet. Siehe [Ein lokales oder selbst gehostetes Modell verbinden](local-self-hosted.md). Zum kleinen Modell, das Marinara selbst ausführt, siehe [Eingebautes Modell einrichten](local-model.md).

## Bilder und Video

Unter **Images & video** hat jede Kachel ihre eigene Adresse und ihre eigene Regel dazu, ob ein Key nötig ist. Die Kacheln sind Stability AI, Together AI, NovelAI, Venice.ai, Atlas Cloud, fal.ai, SpicyAPI, Pollinations, Stable Horde, Seedance 2.0 und lokale Server: ComfyUI, SD Web UI (AUTOMATIC1111 / Forge), SwarmUI, RunPod Serverless (ComfyUI), Draw Things und Block Entropy. Draw Things, ComfyUI, SwarmUI, SD Web UI und RunPod tragen das Kennzeichen **Self-hosted**.

Bild- und Videomodelle von OpenAI, OpenRouter, xAI, NanoGPT, Arli AI, Z.AI und Google kommen aus deinem Chat-Konto für diesen Dienst. Füge das Chat-Konto hinzu und wähle darin Modelle vom Typ **Image** oder **Video**.

Siehe [Anbieter für Bildgenerierung und Einrichtung](../media/image-providers.md) und [Szenenvideos generieren](../media/scene-video.md).

## Decision

Unter **Decisions** stehen die Kacheln **TypeSafe** (Standardadresse `https://api.typesafe.ai`), **Own decision server** (eigener Decision-Server) und **Built-in model (decisions)**. Der Typfilter **Decision** (Entscheidungen) unter **Add** (Hinzufügen) listet diese sowie **NanoGPT**, **OpenRouter** und **Google Gemini** mit ihren eigenen Decision-Modellen. Siehe [Über NanoGPT](decision-models.md#through-nanogpt) und [Über OpenRouter oder Google Gemini](decision-models.md#through-openrouter-or-google-gemini). Andere Chat-Dienste, die das Chatformat von OpenAI nutzen, können ebenfalls Decisions beantworten, aber nur mit einem Modell, das Log-Wahrscheinlichkeiten liefert (Werte für jede mögliche Antwort). Ein Decision-Modell beantwortet Ja/Nein-Fragen zu deinem Chat. Siehe [Decision-Modelle](decision-models.md).

## Audio

Unter **Voice** spricht ein Audiodienst Charakterstimmen und Erzähltext. Wähle eine **Audio source** (Audioquelle):

| Quelle | Was sie ist |
| --- | --- |
| ElevenLabs | Charakterstimmen und Erzähltext. |
| OpenAI-compatible | OpenAI oder jeder Server, der das Sprachformat von OpenAI nachbildet. Seine Adresse kann die vollständige Sprach-URL sein, die auf `/audio/speech` endet. |
| PocketTTS | Ein kostenloser Sprachserver, den du auf deinem eigenen Rechner betreibst. |
| xAI Voice | Der Sprachdienst von xAI. |

Der Typfilter **Voice** unter **Add** listet **ElevenLabs**, **PocketTTS**, **Own speech server** (eigener Sprachserver), **Built-in model (TTS)** (eingebautes Modell), sofern dein Rechner es ausführen kann, und die Chat-Dienste, deren Key auch Sprachausgabe einschließt: OpenAI, xAI und NanoGPT. **Own speech server** ist ein OpenAI-kompatibler Sprachserver, den du selbst betreibst, etwa Kokoro oder AllTalk, mit einer **Server address** (Serveradresse) und einem optionalen Key. Siehe [Dein eigener Sprachserver](../media/tts-setup.md#your-own-speech-server).

Jede Quelle trägt eine Standardadresse und ein Standardmodell ein. **Default voice** (Standardstimme) ist die Stimme, die gilt, solange nichts Spezifischeres festgelegt ist, etwa eine eigene Stimme pro Charakter. **Request timeout (seconds)** legt fest, wie lange Marinara auf eine gesprochene Zeile wartet. Erhöhe den Wert bei einem langsamen Sprachserver.

Um das Standardkonto für die Sprachausgabe zu wählen, klick auf der Seite **Jobs** (Aufgaben) auf **Voice** (Stimme). Damit der Dienst Nachrichten vorliest, wähl sein Modell für **Voice**. Siehe [Text to Speech (TTS) einrichten](../media/tts-setup.md) und [Ein Stimmmodell aus einem Konto verwenden](../media/tts-setup.md#use-a-voice-model-from-an-account).

<a id="music--sound-effects"></a>

## Musik und Soundeffekte

Dieser Kontotyp erzeugt Instrumentalmusik und Soundeffekte getrennt von der Sprachausgabe. Um ein solches Konto hinzuzufügen, klick in **Add account** auf **Music** (Musik) und dann auf **ElevenLabs**, **SunoAPI** oder **Own music server** (eigener Musikserver). Siehe [Ein Konto für Musik und Soundeffekte hinzufügen](connecting-to-a-provider.md#adding-a-music--sound-effects-account). Auch ein Upgrade (siehe unten) oder ein Import kann eines anlegen. Bearbeiten kannst du eines mit **Edit model** (Modell bearbeiten); dort wählst du seinen Dienst und schaltest **Music generation** (Musikgenerierung), **Sound-effect generation** (Soundeffektgenerierung) oder beides ein. Die Game-Einrichtung fragt unter **Music & Sound Effects account** (Konto für Musik und Soundeffekte) nach einem solchen Konto; die Standardauswahl ist **Use the default Music & Sound Effects account** (Standardkonto für Musik und Soundeffekte verwenden).

Die Dienste:

- **ElevenLabs**: Standardadresse `https://api.elevenlabs.io`. Braucht einen ElevenLabs-Key. Musik und Soundeffekte haben getrennte Modellfelder.
- **SunoAPI**: Standardadresse `https://apibox.erweima.ai`. Braucht einen Key von [sunoapi.org](https://sunoapi.org/) und, wenn Musik eingeschaltet ist, eine öffentliche HTTPS-Adresse unter **SunoAPI music callback URL** (Callback-URL für SunoAPI-Musik). Das ist der eigene Dienst von SunoAPI, nicht die Anmeldung mit einem Suno-Abo.
- **Custom compatible server** (eigener kompatibler Server; in **Add account** heißt er **Own music server**): die Adresse deines Servers. Braucht einen ausdrücklichen Endpunktpfad für Musik oder Soundeffekte und ein unterstütztes Anfrageformat. Siehe [kompatible Audioverträge](../media/tts-setup.md#game-music-and-sound-effects-on-a-compatible-audio-server).

Hinweise:

- SunoAPI braucht die Callback-Adresse, obwohl Marinara selbst prüft, wann der Titel fertig ist. Die Adresse stellst du bereit. Marinara erstellt keine.
- Musikstil-Prompts dürfen bis zu 1.000 Zeichen lang sein, Soundeffekt-Prompts bis zu 500.
- Jede Anfrage kann bei deinem Anbieter Geld kosten. Siehe die [Musik-API](https://docs.sunoapi.org/suno-api/generate-music) und die [Soundeffekt-API](https://docs.sunoapi.org/suno-api/generate-sounds). SunoAPI-Soundeffekte wurden noch nicht mit einem kostenpflichtigen Konto geprüft.

Beim Upgrade bekommt jedes Audio-Konto mit eingeschalteter Generierung ein separates Konto für Music & Sound Effects. Ältere eigenständige ElevenLabs-Einstellungen für Game können ein eigenes erzeugen, sodass du mehr als eines sehen kannst. Sprachkonten und Stimmenzuweisungen bleiben unverändert, und gespeicherte Game-Konto-IDs ändern sich nicht. Die Generierung funktioniert nur, wenn das passende migrierte Konto verfügbar ist und darin die Option für Musik oder Soundeffekte eingeschaltet ist. Wähle andernfalls ein anderes geeignetes Konto. Entfernst du ein migriertes Konto, wird es beim Neustart nicht neu angelegt. Aus einem Profil wiederhergestellte Endpunkte bleiben unverfügbar, bis du sie lokal geprüft und gespeichert hast.

Schalte generiertes Audio für jedes Game einzeln ein, oder schalte **Sound effects** (Soundeffekte) in den Befehlseinstellungen von Roleplay ein, um `[sound: description]` zu verwenden. Gacha Forge hat eine eigene Einstellung für generatives Audio. Die mitgelieferten Game-Sounds bleiben verfügbar, wenn die Generierung aus ist.

## Embeddings

Embeddings verwandeln Text in Zahlenlisten, damit Marinara verwandten Text finden kann. Sie treiben die semantische Suche in Lorebooks und Memory Recall an. Bei den meisten Chat-Diensten kannst du unter **More** (Mehr) → **Semantic search (embeddings)** (semantische Suche) im Fenster **Edit model** (Modell bearbeiten) ein Embedding-Modell und optional eine **Embedding endpoint URL** angeben.

**Anthropic**, **Claude (Subscription)**, **OpenAI (ChatGPT)** und **Grok CLI (Subscription)** können keine Embeddings erzeugen. Nutze dort das Dropdown-Menü **Embedding provider** (Embedding-Anbieter), um ein anderes Konto mitzuverwenden, etwa ein OpenAI-kompatibles, **Google Gemini** oder das **Built-in model** (eingebautes Modell).

Um eine Embedding-Quelle für jedes Konto ohne eigene Embedding-Einstellungen zu nutzen, klick auf der Seite **Jobs** auf **Embeddings**. **Marinara's own search** (Marinaras eigene Suche) behält das eingebaute Embedding-Modell bei. Das eigene Embedding-Modell oder der **Embedding provider** eines Kontos hat weiterhin Vorrang. Vektorisiere deine Lorebooks und Erinnerungen neu, nachdem du die Quelle geändert hast. Siehe [Semantische Suche für Lorebooks](../lorebooks/semantic-search.md).

<a id="built-in-embedding-model"></a>

### Integriertes Embedding-Modell

Marinara kann ein Embedding-Modell auf deinem eigenen Computer ausführen, ganz ohne Konto. Öffne **Verbindungen**, wechsle zum Tab **Built-in** und öffne **Integriertes Modell**. Scrolle zu **Integriertes Modell (Embeddings)**, wähle unter **Modell** ein Modell aus und lade es herunter. **Für Embeddings verwenden** weist es der Aufgabe **Embeddings** zu.

| Modell | Download | Gut für |
| -------------------------------------- | -------- | -------------------------------- |
| Qwen3-Embedding-0.6B (**Empfohlen**) | 0,64 GB | Beste Ergebnisse bei Text, lange Texte |
| EmbeddingGemma-300M | 0,33 GB | Kleinere Computer, kürzere Texte |
| Nemotron-3.5-Embed-1B | 2,06 GB | Text und Bilder |

Nemotron-3.5-Embed-1B liest auch Bilder. Wenn du es als **Embeddings**-Modell nutzt, findet [Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page) PDF-Seiten anhand ihres Bildinhalts, [Assets nach Bedeutung zuordnen](../game/game-assets.md#match-assets-by-meaning) berücksichtigt Hintergrundbilder, und die [Wiederverwendung von Hintergründen](../media/illustrator-agent.md#check-pictures-with-a-decision-model) berücksichtigt deine Bibliotheksbilder. Es braucht mehr Arbeitsspeicher (etwa 3,6 GB während der Arbeit) und liest ein Bild in etwa 10 bis 15 Sekunden auf einem Prozessor, auf einer Grafikkarte schneller. Beim Herunterladen kommt auch das neuere Programm llama.cpp mit, das die Decision-Modelle nutzen, sofern es auf deinem Computer noch nicht vorhanden ist. Polnisch wird nicht unterstützt.

Ein Modellwechsel ist sicher: Marinara mischt nie Vektoren aus zwei Modellen, sondern erstellt sie mit dem neuen Modell erneut.

<a id="timeouts"></a>

## Zeitlimits

Langsame Modelle können an die Zeitlimits des Servers für Chat-Antworten und Agentenaufrufe stoßen. Die Servereinstellungen dafür stehen unter [Server-Konfiguration](../CONFIGURATION.md).

## Verwandte Anleitungen

- [Verbindung zu einem KI-Anbieter herstellen](connecting-to-a-provider.md)
- [Abo-Verbindungen für Claude, ChatGPT und Grok](subscription-clis.md)
- [Ein lokales oder selbst gehostetes Modell verbinden](local-self-hosted.md)
- [Anbieter für Bildgenerierung und Einrichtung](../media/image-providers.md)
- [Szenenvideos generieren](../media/scene-video.md)
- [Decision-Modelle](decision-models.md)
- [Text to Speech (TTS) einrichten](../media/tts-setup.md)
