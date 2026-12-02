// ──────────────────────────────────────────────
// One colour per persona
//
// A persona with no picture showed a grey initial in chat messages, a teal one in Chat settings and an
// indigo-to-violet card in Library › Personas (fix round 3, D). Every surface now paints it with this:
// the persona's own name colour (Colors tab of the persona page) when it has one, otherwise the same
// gradient its Library card has always had, picked from its id so it never changes between surfaces.
// ──────────────────────────────────────────────
import { cardArt } from "./placeholder-art";

/** What a persona's placeholder needs: its id (the name stands in when there is none) and its name colour. */
export type PersonaPaintSource = {
  id?: string | null;
  name?: string | null;
  nameColor?: string | null;
};

/** A CSS `background` value for a persona without a picture: its name colour (a colour or a gradient), else its card's gradient. */
export function personaPaint({ id, name, nameColor }: PersonaPaintSource): string {
  const own = typeof nameColor === "string" ? nameColor.trim() : "";
  if (own) return own;
  return cardArt(id || name || "");
}
