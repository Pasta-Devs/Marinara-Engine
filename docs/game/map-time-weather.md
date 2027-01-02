# Game Mode: Map, Time, and Weather

Use the map panel to see where your party is and to move it. This guide also covers the systems that track the world around the party: the day and time, the weather and party morale.

## The map panel

Game mode shows a map panel on the game screen. It lists the current map name, the game day and a sky icon for the time of day.

In the new layout, the map is the game pane's **Map** tab on every device. The two lines below describe the classic layout.

- **On a computer**, the map is an inline panel you can read at a glance. You can drag it and lock it in place. For how draggable panels work, see [Game Mode: HUD Widgets](hud-widgets.md).
- **On a phone**, tap **Map** to open the panel. Its button starts near the top left and can be dragged around the chat. Use **Lock window** to keep the button in place, and **Close** to return to it. The position is saved with the chat. The phone map uses your chat widget style from **Settings → Appearance → Chat buttons & windows**, and its button stays separate from the three-dot **Chat tools** menu.

### Grid view and node view

Marinara picks the view from the kind of place the map shows. You do not switch by hand.

- The **grid** view is for open areas such as a region or a city. It shows terrain-colored squares: grass, forest, water, mountain, desert, snow, town, road and cave.
- The **node** view is for enclosed areas such as dungeons and interiors. It shows locations as circles joined by lines, with each discovered place's name under its circle. An undiscovered location shows a question mark. The whole map fits its box when it opens. A dashed line is a path you have not traveled, and a solid line is one you have used.

## Move your party

You can pick only certain places. On a grid map, a square must be next to your party and already discovered. On a node map, a node must be joined to your current location, or already discovered. Other squares and nodes do nothing when you click them.

1. Click a grid square, or a node on a node map.
2. A **Map position:** chip with the place name appears above the message box.
3. Type your message and send it. Marinara adds a short line like `*moves to <place>*` to the front of your message.

The GM is told that the party has just arrived, so the next scene takes place at the new location. The tracker's location changes with the move too.

To cancel, click the clear button (X) on the **Map position:** chip. Its tooltip reads **Clear destination**.

On a phone, tap a node once to select it, then tap **Set destination** in the footer. A node marked **You are here** is your current location.

If it did not work, check that the square is next to your party and discovered, or that the node is joined to where you are.

### Zoom, switch and generate maps

- **Zoom.** Use **Zoom in** (plus) and **Zoom out** (minus) in the top-right corner. Zoom runs from 50% to 180% in steps of 25%.
- **Switch maps.** When a game has more than one map or region, a dropdown at the top of the panel lets you view another. The map you are on is marked **(current)**.
- **Generate a map.** Click the wand button **Generate another map** in the top-left corner to replace the current map with a new one. A game with no map shows **No map yet** and a **Generate** button that does the same.

## Set the day and time by hand

The day and time control sits at the top of the map panel. It shows **Day** and a number, plus a sky icon.

1. Click the **Day** control.
2. Type a day number from 1 to 9999.
3. Pick a time of day: **Dawn**, **Morning**, **Afternoon**, **Evening**, **Night** or **Midnight**.
4. Click away or press <kbd>Enter</kbd> to save.

This is a manual override, separate from the automatic clock. The clock may also show **Noon** on its own, but Noon is not a manual choice.

## How time passes

Every new game starts at Day 1, 08:00. Every Game Master turn outside a fight moves the clock. An ordinary turn of talk takes 15 minutes. When a turn takes longer or shorter, the GM says how long, and Marinara moves the clock by a fixed amount for that kind of turn:

| Kind of turn   | Time       |
| -------------- | ---------- |
| A quick moment | 5 minutes  |
| Talk           | 15 minutes |
| Shopping       | 20 minutes |
| A search       | 25 minutes |
| Exploring      | 30 minutes |
| Crafting       | 45 minutes |
| A rest         | 1 hour     |
| Travel         | 2 hours    |
| Sleep          | 8 hours    |

Regenerating or continuing a reply does not move the clock again. A trip on the world map adds the days it takes.

Scene analysis can also move the clock forward when the story clearly reaches another time of day, such as nightfall or the morning after a night's sleep. When it moves to an earlier time of day, such as from night to morning, the day number goes up by one. Scene analysis needs **Enable agents** on for the game and a **Scene effects model** (see [Defaults worth knowing](getting-started.md#defaults-worth-knowing)). A game made from an experience does not need **Enable agents**.

The GM is told the day and time on every turn, together with where the party is.

## Weather

Marinara rolls the weather with fixed math, not the AI. With scene analysis on (see [How time passes](#how-time-passes)), weather the narration describes replaces it. Examples are clear, cloudy, rain, storm, snow, blizzard, fog, heat wave and sandstorm. The weather flavors how the GM describes each scene.

When the story or the GM calls for a weather the place can't have right now, such as snow in a hot desert in summer, the game uses the nearest weather that fits instead (a cold, hard wind, in that case). The GM is told the climate and what can't happen there.

A game without a generated world guesses the climate from the name of the location, such as "desert", "harbor" or "mountain".

### Places held outside nature

A curse, a god or another great power can lock a place to one environment: a city sunk in endless night, a forest kept in autumn, a valley under snow that never melts. The GM sets such a lock in the story, and it beats the climate and the clock until the GM lifts it:

- **Weather.** The place keeps the weather it was locked to, even one its climate could never have, such as snow in a desert.
- **Season.** The place stays in one season while the rest of the world moves on.
- **Light.** The place is always night, dusk or day. The scene's lighting and weather effects follow.

A lock covers the place and everything inside it, so locking a region also locks its towns. When locks overlap, the nearest place wins, so a town inside a cursed region can be held to its own weather. A lock can also cover the whole world. The scene can't lift a lock by asking for other weather; only the GM can.

To see weather on screen, turn on **Settings → Appearance → Weather effects**. It is on by default. Rain, snow and fog particles then appear over the game and match the weather and time of day. See [Appearance Settings](../appearance/appearance-settings.md).

## Party morale

The game keeps a hidden party morale score from 0 to 100. It has five levels, lowest to highest: Broken, Low, Steady, High and Inspired.

It starts at 50, Steady. When you end a session, the AI that writes the summary sets it again from what happened. The number shows in the game data, under **Time, weather & morale** (see [Editing game data by hand](sessions-and-saves.md#editing-game-data-by-hand)). Morale affects how the GM describes your party's mood. It does not change your dice rolls.

## Related guides

- [Game Mode: Getting Started](getting-started.md)
- [Game Mode: HUD Widgets](hud-widgets.md)
- [Appearance Settings](../appearance/appearance-settings.md)
