# Animated Expressions

Animated expressions are short looping animations that you can use as a character's portrait sprites. A sprite is the standing character art Marinara shows during a chat. A normal expression sprite is a still image, such as a happy face. An animated expression plays in its place and is saved as a GIF, an image file that loops a short animation on its own.

Marinara makes an animated expression in two steps. It asks a **Video generation** connection for a short clip of the expression, then converts the clip into a looping GIF on your computer. Once saved, it works like any other sprite. The downloadable **Expression Engine** agent shows it when the scene calls for that emotion. See [Character sprites](../characters/sprites.md) and [Downloadable Agents Reference](../agents/built-in-agents.md).

## Before you start

You need two things.

1. A video connection. See [Scene Video Generation](scene-video.md) to add one.
2. ffmpeg on the computer that runs Marinara. ffmpeg is a free media tool that converts the clip into a GIF.

If ffmpeg is missing, generation fails at once with this message:

```text
Animated expression GIF conversion requires ffmpeg. Install ffmpeg and make it available on PATH, or set FFMPEG_PATH.
```

Install ffmpeg so your system can find it, or set the `FFMPEG_PATH` environment variable to the full path of the ffmpeg program. An environment variable is a setting you give the server before it starts.

## Generate animated expressions

You use the same sprite generator as for still sprites.

1. Open the **Character editor** for a character, or the **Persona editor** for a persona.
2. Click the **Images** tab, then **Sprites** at the top of it. In **Character sprites**, pick the **Facial expressions** category.
3. Click **Add sprites**, then **Generate sprite**. The generator opens in place of the sprite list.
4. Check **Generate animated portraits**. The generator switches to animated mode. The image picker becomes a video picker, and Marinara makes one expression at a time, each as its own clip.
5. Pick your video connection.
6. Fill in **Appearance description** so the service knows how the character looks.
7. Pick the expressions to generate.
8. Click **Generate animated portrait** for one expression, or **Generate animated portraits** for several.

While generation runs, you see "Generating animated portrait GIFs...". When it finishes, review the results and click the save button to add them to the character or persona. If one expression fails, Marinara keeps the finished ones and lists the failed names so you can retry them.

Animated expressions take longer than still sprites, because Marinara generates them one at a time. Start with a few.

With **Review prompts before sending** on (**Settings → Media → Generation defaults**), Marinara pauses so you can read and edit each prompt before it goes to the service.

## Length and shape

Every animated expression is a tall portrait clip at 9:16, which you cannot change. To change how long each clip runs, open **Settings → Media**, find **Video generation** and set **Animated expression length**. The default is 3 seconds. The range is 1 to 8 seconds. Marinara saves a small looping GIF, 512 pixels wide. A shorter clip gives a smaller file and a tighter loop.

## Backgrounds are not removed

Still sprites can have their background cleaned away so the character floats over the scene. Animated expressions skip that cleanup. In animated mode the checkbox **Prefer clean transparent-style background** only adds a hint to the video prompt. Its help says "GIF transparency is not guaranteed." The review step notes that background cleanup, sheet slicing and frame cropping are skipped for GIF output. An animated expression may keep a visible background. Ask for a plain background in **Appearance description** for a cleaner look.

## Troubleshooting

- **Generation fails with a message about ffmpeg**: install ffmpeg or set `FFMPEG_PATH`. See [Before you start](#before-you-start).
- **The page says Needs a video model**: add a video connection first. See [Scene Video Generation](scene-video.md).
- **The Generate sprite button is disabled**: on some devices, such as some Android and Termux installs, Marinara cannot load its image library. That turns off all sprite generation, including animated expressions.
- **The saved GIF still shows a background**: this is expected. See [Backgrounds are not removed](#backgrounds-are-not-removed).

## Related guides

- [Character sprites](../characters/sprites.md)
- [Scene Video Generation](scene-video.md)
- [Downloadable Agents Reference](../agents/built-in-agents.md)
- [2D and 3D Avatars](../agents/avatars.md)
