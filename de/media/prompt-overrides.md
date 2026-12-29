# Prompt Overrides für Bild und Video

Wenn Marinara ein Bild oder einen Videoclip erstellt, schreibt es aus einer Vorlage einen Prompt für das Bild- oder Videomodell. Mit Prompt Overrides bearbeitest du diese Vorlagen und änderst, wie Porträts, Selfies, Sprites, Szenenbilder, Storyboards oder Videoclips dem Modell beschrieben werden.

Diese Vorlagen wirken nur auf Bilder und Videos, mit Ausnahme der beiden Vorlagen für **Noodle Timeline**: Sie ändern, wie Noodle-Beiträge geschrieben werden. Um zu ändern, was dein Chat-Modell erhält, bearbeite stattdessen ein Preset: siehe [Preset-Editor und Prompt-Manager](../prompts/presets.md).

Ein Sprite ist ein Stück Charakterkunst, etwa ein Gesichtsausdruck oder eine Pose. Ein Storyboard ist eine Folge illustrierter Einzelbilder aus einem Zug im Game Mode oder aus einer abgeschlossenen Roleplay-Episode.

Bevor du anfängst: Prompt Overrides spielen nur für Funktionen eine Rolle, die Bilder oder Videos generieren, und die brauchen zuerst ein Konto für die Bild- oder Videogenerierung. Ohne ein solches Konto kommt die Vorlage nie zum Einsatz. Siehe [Anbieter für Bildgenerierung und Einrichtung](image-providers.md) und [Szenenvideos generieren](scene-video.md).

## Die Editoren finden

Öffne **Settings → Images & Video → Prompt Overrides** (Einstellungen → Bilder und Video → Prompt-Überschreibungen). Klick auf einen Editortitel, um ihn aufzuklappen.

| Editor | Vorlagen, die er abdeckt |
| --- | --- |
| **Video prompt templates** (Video-Prompt-Vorlagen) | Szenenvideos in Game und Galerie, Videonachrichten in Conversation, Charakter-Clips in Conversation-Anrufen, animierte Ausdrucksporträts. |
| **Image prompt templates** (Bild-Prompt-Vorlagen) | Selfies in Conversation, NPC-Porträts im Game Mode, Szenenkunst, Storyboard-Prompts, die Vorlage **Noodle Post Image**, die Bilder der Schaltflächen **Generate with AI** (Mit KI generieren) in den Editoren und weitere Bild-Builder. |

## Eine Vorlage bearbeiten

1. Öffne einen Editor.
2. Wähle unter **Prompt to customize** (anzupassender Prompt) eine Vorlage aus. Die Liste hängt vom Editor ab.
3. Sieh dir die Status-Plakette daneben an und lies die kurze Beschreibung unter dem Dropdown-Menü.
4. Klick unter **Available variables** (verfügbare Variablen) auf eine Variablen-Plakette, um die Variable einzufügen. Variablen sehen so aus: `${charName}`.
5. Bearbeite den Text im Feld **Template** (Vorlage).
6. Prüf unter **Preview with example values** (Vorschau mit Beispielwerten), wie Marinara die Vorlage ausfüllt.
7. Behebe jede Warnung **Unknown variables** (unbekannte Variablen). Ein Name, der nicht in der Liste **Available variables** steht, wird nicht gefüllt.
8. Klick auf **Save** (Speichern).

Es erscheint „Prompt override saved“, und die Plakette wechselt zu **Custom active**.

| Status-Plakette | Bedeutung |
| --- | --- |
| **Default** | Es ist keine eigene Vorlage gespeichert. |
| **Custom active** | Deine gespeicherte Vorlage ist im Einsatz. |
| **Custom paused** | Deine Vorlage ist gespeichert, aber abgeschaltet. |

## Eine Vorlage aufheben, ohne sie zu nutzen

Schalte **Use custom template** (eigene Vorlage verwenden) unter der Vorschau aus und klick dann auf **Save**. Marinara verwendet die eingebaute Vorlage, behält deine Änderungen und zeigt **Custom paused**.

## Zurück zur eingebauten Vorlage

Klick auf **Reset to Default** (auf Standard zurücksetzen). Ist eine Überschreibung gespeichert, bittet Marinara dich um Bestätigung. Die Plakette steht danach wieder auf **Default**.

## Vorlagen für die Schaltflächen „Generate with AI“ der Editoren

Die Schaltflächen **Generate with AI** in den Editoren für Charaktere, Personas, Garderobe, Sprites und Lorebooks nutzen jeweils eine Vorlage unter **Image prompt templates**:

| Schaltfläche | Vorlage |
| --- | --- |
| Avatar → **Generate with AI** | **Character Avatar Portrait** |
| **Wardrobe** (Garderobe) → **Images** (Bilder) eines Garderobenteils → **Generate with AI** | **Wardrobe Outfit Picture** |
| **Character Sheet** (Charakterbogen) → **Generate with AI**, oder **Gallery** (Galerie) → **Generate with AI** → **Character sheet** | **Character Reference Sheet** |
| **Gallery** → **Generate with AI** → **Background** (Hintergrund) | **Character Gallery Background** |
| **Gallery** → **Generate with AI** → **Sticker sheet** (Sticker-Bogen) | **Character Sticker Sheet** |
| **Gallery** → **Generate with AI** → **Emoji sheet** (Emoji-Bogen) | **Character Emoji Sheet** |
| Lorebook-Editor → Titelbild → **Generate with AI** | **Lorebook Cover** |
| **Sprites** → **Full-body** (Ganzkörper) → **Generate Sprites** | **Full-Body Sprite Framing**, hinter der Vorlage für Ganzkörper-Sprites eingefügt |

**Character Avatar Portrait** und **Wardrobe Outfit Picture** sind der Bild-Prompt, an den die Tags deines Stilprofils angehängt werden. `${appearance}` ist das Erscheinungsbild aus dem Dialog **Generate with AI**. Bei einem Garderobenteil ist das der Charakter, der das Teil trägt. Marinara sendet das Erscheinungsbild nur, wenn deine Vorlage `${appearance}` enthält. Der eingebaute Text hängt von der **Prompt grammar** (Prompt-Grammatik) deines Bild-Stilprofils ab. Bei **Natural language** oder **Hybrid** und beim Stilprofil **Off** (aus) ist es ein Satz. Bei **Tags** oder **Danbooru tags** sind es Tags. Hat das Profil schon eigene Avatar-Tags, enthält die eingebaute Avatar-Vorlage bei einer Tag-Grammatik nur `${appearance}`. Eine Vorlage, die du speicherst, wird so gesendet, wie du sie geschrieben hast, egal bei welcher Grammatik. Tags, die dein Stilprofil ohnehin hinzufügt, etwa `upper body`, werden nicht doppelt gesendet. Siehe [Bild-Stilprofile](style-profiles.md).

**Full-Body Sprite Framing** kann leer gespeichert werden. Ist das Feld für den Bildausschnitt leer, fügt Marinara nach dem Sprite-Prompt keinen Text zum Bildausschnitt hinzu. Die negativen Tags für Ganzkörper, etwa `cropped legs`, bleiben erhalten.

## Verwandte Anleitungen

- [Anbieter für Bildgenerierung und Einrichtung](image-providers.md)
- [Szenenvideos generieren](scene-video.md)
- [Bild-Stilprofile](style-profiles.md)
- [Noodle-Einstellungen und Chat-Carryover](../agents/noodle-settings.md)
- [Preset-Editor und Prompt-Manager](../prompts/presets.md)
- [Generierungsparameter](../prompts/generation-parameters.md)
