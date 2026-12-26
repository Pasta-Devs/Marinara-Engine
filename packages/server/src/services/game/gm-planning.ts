/**
 * The labels only a plan uses. A run of planning paragraphs is lifted only when one of its lines carries one. "Hidden:"
 * and "GM notes:" name what the player must not read yet (a "Location / Stakes / Hidden" block
 * opened the scene and gave its secret away).
 */
const PLAN_ONLY_LABEL =
  /^\s*(?:[*_#>-]+\s*)?(?:opening scene|scene plan|plan|planning|hidden(?: (?:facts?|info|information|truths?))?|gm notes?)(?:[*_]+)?\s*:/im;
/**
 * The labels a plan's other paragraphs open with, ahead of the plan or behind it, which no out-of-character answer
 * plausibly opens with. "Notes:", "Checks:", "Approach:", "Goals:", "Outline:" or "Next steps:" can open an answer or
 * a question to the player, so a paragraph opening with one of those ends the run.
 */
const PLAN_PART_LABEL =
  /^\s*(?:[*_#>-]+\s*)?(?:opening scene|scene plan|plan|planning|location|setting|beats?|stakes|hidden(?: (?:facts?|info|information|truths?))?|gm notes?)(?:[*_]+)?\s*:/i;

export interface LeadingPlanningExtraction {
  content: string;
  planning: string;
}

/**
 * Lift the plan a Game Master wrote out before its scene ("Opening scene: ... / Location: ... / Plan: ...") off the
 * reply, so it goes with the turn's thinking instead of opening the narration. The leading run of paragraphs that
 * each open with a plan's label is lifted whole when one of them names itself a plan. A reply with no narration
 * leaves empty content for the caller's normal no-output handling; the first non-plan paragraph stays behind.
 */
export function extractLeadingGmPlanning(text: string): LeadingPlanningExtraction {
  // Commands the turn opened with ("[world: ...][place: ...]**Assessing ...**") stay with the reply.
  const commands = /^\s*(?:\[[a-z_]+:[^\]\n]*\]\s*)+/.exec(text)?.[0];
  if (commands) {
    const behind = extractThoughtSummary(text.slice(commands.length));
    if (!behind.planning) return { content: text, planning: "" };
    return { content: `${commands.trim()}${behind.content ? `\n\n${behind.content}` : ""}`, planning: behind.planning };
  }
  const summary = extractThoughtSummary(text);
  if (summary.planning) {
    const rest = summary.content.trim() ? extractLeadingGmPlanning(summary.content) : null;
    return rest?.planning ? { content: rest.content, planning: `${summary.planning}\n\n${rest.planning}` } : summary;
  }
  const paragraphs = text.trimStart().split(/(\n\s*\n)/);
  let planned = 0;
  // Paragraphs sit at even indexes, the blank lines between them at odd ones.
  while (planned < paragraphs.length && PLAN_PART_LABEL.test(paragraphs[planned] ?? "")) planned += 2;
  if (planned === 0) return extractLabelledPlanBlock(text);
  const planning = paragraphs
    .slice(0, planned - 1)
    .join("")
    .trim();
  const content = paragraphs.slice(planned).join("").trimStart();
  if (!PLAN_ONLY_LABEL.test(planning)) return extractLabelledPlanBlock(text);
  return { content, planning };
}

/** A thought summary's bold title, always a doing: "**Analyzing current time and setting**". */
const THOUGHT_TITLE = /^\s*\*\*\p{Lu}\p{L}+ing\b[^*\n\]"“”]{0,90}\*\*\s*$/u;
/** The doings a thought summary's title names ("**Analyzing current time**", "**Navigating final roadside combat**"):
 *  the desk's, never a scene's ("**Watching the Gate**", "**Running for Home**"). */
const DESK_TITLE =
  /^\s*\*\*(?:analy[sz]|assess|plann|recalculat|calculat|navigat|review|evaluat|determin|consider|draft|craft|refin|structur|finali[sz]|outlin|defin|establish|formulat|verify|check|confirm|integrat|synthesi[sz]|construct|prioriti[sz]|balanc|decid|interpret|examin|process|prepar|organi[sz]|incorporat|map|focus|ensur|build|writ|compos)ing\b/i;
/** Words ending in -ing that name a thing, a time or a place, which a scene's own title opens with ("**Evening**"). */
const ING_NOUN =
  /^\s*\*\*(?:morning|evening|spring|king|ring|thing|nothing|something|everything|anything|wedding|building|ceiling|clearing|landing|offering|feeling|beginning|ending|gathering|meeting|crossing|opening|string|wing|sting|darling|duckling|sibling|lightning|dwelling|lodging|stocking|awning|railing|evensong|herring|pudding|bunting|sapling|inkling|hireling|underling|viking|ling|ming|beijing|nanjing|chongqing|harbin)\b/i;
/** How the paragraph under such a title opens: the summary is about its own doing ("I am assessing ...", "I've settled
 *  on ...", "My focus is ..."), never a narrator saying where they are or what they do ("I am alone in the courtyard", "I am running toward the
 *  gate"): only a doing of the desk. */
const THOUGHT_START =
  /^\s*(?:(?:now|next|so|currently),?\s+)?(?:i(?:'m|’m| am)\s+(?:now |currently |also |carefully )?(?:verify|check|assess|analy[sz]|consider|review|evaluat|determin|calculat|recalculat|plann|draft|craft|formulat|refin|focus|ensur|integrat|finali[sz]|structur|examin|process|interpret|defin|confirm|outlin|synthesi[sz]|construct|track|manag|weigh|prioriti[sz]|decid|map|navigat|balanc|establish|organi[sz]|incorporat|prepar|select|choos|aim|work|writ|compos)ing\b|i(?:'ve|’ve| have)\s+(?:now |also |finally )?(?:settled|decided|determined|confirmed|established|chosen|planned|outlined|verified|reviewed|assessed|considered|mapped|finali[sz]ed|checked|drafted|crafted|written|composed)\b|my (?:current |main |next )?(?:focus|goal|aim|plan|approach|task|thinking|attention)\b)/iu;

/** The same summary with its title left off: "I am verifying the exact syntax for our resource adjustments ...". Only a
 *  doing of the desk, about the writing itself, and nobody speaking: a story told in the first person stays. */
const UNTITLED_THOUGHT =
  /^\s*(?:(?:now|next|so|currently),?\s+)?i(?:'m|’m| am)\s+(?:now |currently |also )?(?:verify|check|assess|analy[sz]|consider|review|evaluat|determin|calculat|plann|draft|craft|formulat|refin|focus|ensur|integrat|finali[sz]|structur|examin|process|interpret|defin|confirm|outlin|synthesi[sz]|construct)ing\b/i;
/** Words only the desk uses. A story has guards with instructions, scenes and turns in the road, so those don't count. */
const DESK_WORDS =
  /\b(?:syntax|narration|tags?|commands?|formatting|prompt|(?:system|prompt|user|my) instructions|mechanics|resource adjustments?|json|parameters?|game state|guidelines?|(?:the|my) (?:response|reply)|response to the player|narrative format)\b/i;

/**
 * A thinking model's summary sent as the reply itself (Gemini behind some relays: a bold "**Analyzing ...**" title,
 * then a paragraph of "I am assessing ..."). Each leading title is lifted with the paragraphs in that voice under it;
 * a scene behind it stays. A turn that is nothing else leaves empty content, for the usual no-output handling.
 */
function extractThoughtSummary(text: string): LeadingPlanningExtraction {
  const paragraphs = text.trimStart().split(/(\n\s*\n)/);
  let at = 0;
  const opening = paragraphs[0] ?? "";
  if (UNTITLED_THOUGHT.test(opening) && DESK_WORDS.test(opening) && !/["“”[]/.test(opening)) {
    at = 2;
    while (continuesSummary(paragraphs[at] ?? "")) at += 2;
  }
  while (at < paragraphs.length) {
    // The title may share its paragraph with the first line under it.
    const [title = "", ...under] = (paragraphs[at] ?? "").split("\n");
    if (!THOUGHT_TITLE.test(title) || !DESK_TITLE.test(title)) break;
    // "**Evening**" names a time; "**Building the response**" over a paragraph about the writing is a doing.
    // Command lines are the turn's own and move to the content, so only the prose is read.
    const underProse = proseOf(under.join("\n"));
    const body = underProse || proseOf(paragraphs[at + 2] ?? "");
    // A scene writes letters and composes songs too, so "Writing ..." counts only when it is about the reply.
    if ((ING_NOUN.test(title) || /^\s*\*\*(?:writ|compos)ing\b/i.test(title)) && !DESK_WORDS.test(`${title} ${body}`))
      break;
    // A quoted line is somebody speaking, unless the summary is about the writing and quotes its instructions.
    if (/["“”]/.test(body) && !WRITING_WORDS.test(body)) break;
    // "I've checked the guard's pockets" is a deed in the story; a summary's "I've checked" is about the writing,
    // follows another summary, or settles on a choice.
    if (
      at === 0 &&
      /^\s*(?:(?:now|next|so|currently),?\s+)?i(?:'ve|’ve| have)\b/i.test(body) &&
      !DESK_WORDS.test(`${title} ${body}`) &&
      !/\b(?:settled|decided) on\b/i.test(body)
    )
      break;
    let end = at;
    if (!THOUGHT_START.test(body)) break;
    if (!underProse) end = at + 2;
    while (continuesSummary(paragraphs[end + 2] ?? "")) end += 2;
    at = end + 2;
  }
  if (at === 0) return { content: text, planning: "" };
  // A command inside a lifted summary is the turn's own: it stays with the turn, ahead of the scene.
  const { prose, tags } = splitCommands(paragraphs.slice(0, at - 1).join(""));
  const rest = paragraphs.slice(at).join("").trimStart();
  return {
    content: tags.length ? [tags.join("\n"), rest].filter(Boolean).join("\n\n") : rest,
    planning: prose.trim(),
  };
}

/** A paragraph after a summary that is still the summary: it opens with a doing of the desk ("I am checking ...",
 *  "I've settled on ...", "My focus is ...") and quotes nobody, unless what it quotes are the reply's instructions.
 *  "I am running toward the gate." is the story beginning. */
function continuesSummary(paragraph: string): boolean {
  const prose = proseOf(paragraph);
  if (!prose || !THOUGHT_START.test(prose)) return false;
  // "I've checked the guard's pockets" is a deed; a summary's "I've ..." is about the writing or settles a choice.
  if (/^\s*(?:(?:now|next|so|currently),?\s+)?i(?:'ve|’ve| have)\b/i.test(prose) && !DESK_WORDS.test(prose))
    if (!/\b(?:settled|decided) on\b/i.test(prose)) return false;
  return !/["“”]/.test(prose) || WRITING_WORDS.test(prose);
}

/** Where a command tag that opens at `start` ends: the bracket that closes it, with quoted strings and nested
 *  brackets of a JSON argument read through (`[pkg: {"note": "a ] b"}]`), single-quoted values too
 *  (`note='6" blade'`). -1 when it never closes on its line. */
function commandTagEnd(text: string, start: number): number {
  let depth = 0;
  let quote: string | null = null;
  // A tag is short; a longer run is prose with a stray bracket, and stopping keeps a line of them linear.
  const stop = Math.min(text.length, start + MAX_TAG_LENGTH);
  for (let i = start; i < stop; i++) {
    const char = text[i]!;
    if (char === "\n") return -1;
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = null;
    } else if (char === '"' || (char === "'" && text[i - 1] === "=")) quote = char;
    else if (char === "[" || char === "{") depth++;
    else if (char === "]" || char === "}") {
      depth--;
      if (depth === 0) return char === "]" ? i : -1;
    }
  }
  return -1;
}

/**
 * The live command tags of a lifted summary and the prose left without them. A tag written as an example is talk
 * about the syntax and stays in the prose: inside a code fence, inside backticks, or inside a quotation
 * ("Do not emit [world: days="1"] yet."). A tag right after a closing quote is live (`"Stay close,"[world: ...]`).
 */
function splitCommands(text: string): { prose: string; tags: string[] } {
  const tags: string[] = [];
  const kept: string[] = [];
  // The fence that opened a code block: only the same marker, at least as long and with nothing after it, closes it.
  let fence: string | null = null;
  // A quotation can wrap onto the next line; a blank line ends it, so an unclosed quote can't hide a later paragraph.
  let quote: "double" | "single" | null = null;
  for (const line of text.split("\n")) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length))
        fence = null;
      kept.push(line);
      continue;
    }
    if (marker) {
      fence = marker;
      kept.push(line);
      continue;
    }
    if (!line.trim()) quote = null;
    let out = "";
    let code = false;
    let hadTag = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i]!;
      if (char === "`") code = !code;
      else if (!code && (char === '"' || char === "“" || char === "”")) {
        if (quote === "double" && char !== "“") quote = null;
        else if (quote === null && char !== "”") quote = "double";
      } else if (!code && (char === "'" || char === "‘" || char === "’")) {
        // An apostrophe inside a word ("don't", "guard’s") is no quotation mark.
        const before = WORD_CHAR.test(line[i - 1] ?? "");
        const after = WORD_CHAR.test(line[i + 1] ?? "");
        if (quote === "single" && char !== "‘" && !after) quote = null;
        else if (quote === null && char !== "’" && !before) quote = "single";
      } else if (!code && char === "[" && opensTag(line, i)) {
        const end = commandTagEnd(line, i);
        if (end > i) {
          const tag = line.slice(i, end + 1);
          if (quote) out += tag;
          else {
            tags.push(tag);
            hadTag = true;
          }
          i = end;
          continue;
        }
      }
      out += char;
    }
    const left = out.replace(/[ \t]+$/, "");
    if (left.trim() || !hadTag) kept.push(hadTag ? left.replace(/[ \t]{2,}/g, " ") : line);
  }
  return { prose: kept.join("\n"), tags };
}

/** A line with every command tag taken out, examples too, each read to its own closing bracket. */
function withoutTags(line: string): string {
  let out = "";
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "[" && opensTag(line, i)) {
      const end = commandTagEnd(line, i);
      if (end > i) {
        out += " ";
        i = end;
        continue;
      }
    }
    out += line[i];
  }
  return out;
}

/** A paragraph's prose, its command lines left out. */
function proseOf(paragraph: string): string {
  return (
    paragraph
      .split("\n")
      // Read for its voice only: tags, examples included, are no words of the summary's own.
      .map((line) => withoutTags(line).trim())
      .filter(Boolean)
      .join(" ")
  );
}

/** A letter or digit, for telling an apostrophe from a quotation mark. */
const WORD_CHAR = /[\p{L}\p{N}]/u;
/** The longest command tag read as one. */
const MAX_TAG_LENGTH = 2000;
/** Where a command tag opens: `[name:`. Sticky, read at one position. */
const TAG_OPEN = /\[[a-z][\w-]*:/iy;
function opensTag(line: string, at: number): boolean {
  TAG_OPEN.lastIndex = at;
  return TAG_OPEN.test(line);
}
/** Words that only a summary about writing the reply uses; a scene's "mechanics of the lock" is not one. */
const WRITING_WORDS =
  /\b(?:narration|narrative|syntax|formatting|prompt|(?:system|prompt|user|my) instructions|guidelines?|tense|tags?|commands?|(?:the|my) (?:response|reply))\b/i;

/** One short `Label: ...` line, the label a few capitalized words; never a speaker's quoted line. */
const LABELLED_LINE = /^\s*(?:[*_#>-]+\s*)?([A-Z][\p{L}'’]*(?:[ /&][\p{L}'’]+){0,2})(?:[*_]+)?\s*:(?:[*_]+)?\s*(.*)$/u;
/** A numbered or bulleted beat under a label: "(1) ...", "2. ...", "- ...". */
const BEAT_LINE = /^\s*(?:\(?\d{1,2}[.)]|[-*•])\s+\S/;
/** What only a plan talks about: the reply's commands and tags, its beats, numbered steps. */
const PLAN_MENTION = /\b(?:commands?|tags?|beats?)\b|\[\w+:|\(\d{1,2}\)/i;
/** The longest line a plan's label line is read as. A long line is prose, whatever opens it. */
const MAX_PLAN_LINE = 400;

/**
 * A plan written with labels of its own ("Location: ... / Beats: (1)...
 * / Commands: place, branch nature check..." opened the narration). The leading run of paragraphs
 * whose every line is a short `Label: ...` line or a beat under one is lifted when it carries at
 * least three different labels and talks like a plan: numbered beats, or the reply's commands or
 * tags. A scene that opens with a speaker's line, a single labelled line or a run of dialogue that
 * says nothing about commands, tags or beats stays, and so does a reply that would be left empty.
 */
function extractLabelledPlanBlock(text: string): LeadingPlanningExtraction {
  const paragraphs = text.trimStart().split(/(\n\s*\n)/);
  const labels = new Set<string>();
  let beats = false;
  let planned = 0;
  for (; planned < paragraphs.length; planned += 2) {
    const lines = (paragraphs[planned] ?? "").split("\n").filter((line) => line.trim());
    let labelled = 0;
    const ok =
      lines.length > 0 &&
      lines.every((line, index) => {
        if (line.length > MAX_PLAN_LINE) return false;
        const label = LABELLED_LINE.exec(line);
        // A speaker's quoted words are dialogue, whatever their name looks like.
        if (label && !/^["“«「『]/.test(label[2] ?? "")) {
          labels.add(label[1]!.toLowerCase());
          labelled += 1;
          return true;
        }
        if (index > 0 && BEAT_LINE.test(line)) return (beats = true);
        return false;
      });
    if (!ok || labelled === 0) break;
  }
  if (planned === 0) return extractFirstPersonPlan(text);
  const planning = paragraphs
    .slice(0, planned - 1)
    .join("")
    .trim();
  const content = paragraphs.slice(planned).join("").trimStart();
  const talksLikePlan = beats || PLAN_MENTION.test(planning);
  if (labels.size < 3 || !talksLikePlan || !content.trim()) return extractFirstPersonPlan(text);
  return { content, planning };
}

/** A sentence in which the Game Master says what it is about to do: "I'm carrying ...", "I'll ...", "Let me ...". */
const PLANNER_SENTENCE =
  /^(?:(?:okay|ok|alright|right|so|now|first|next|then),?\s+)?(?:i(?:'m|’m| am|'ll|’ll| will| need to| should| must| have to| want to| plan to| can)|let(?:'s|’s| me)|the players?(?:'s|’s)? (?:wants?|asks?|asked|is|are|has|have|chose|chooses|picked|requests?|requested|just))\b/i;
/**
 * What only talk about the reply itself names: the player or the sheets, the fight's report, the narration, the
 * reply's commands or tags, the rules it resolves. A scene can say "she checks the door"; it does not say "the
 * recorded sheets" or "the combat report".
 */
const REPLY_MENTION = new RegExp(
  [
    String.raw`\bthe players?\b(?!\s+piano)`,
    String.raw`\b(?:the|supplied|recorded|character|their|her|his|its) (?:\w+ )?sheets?\b(?! of)`,
    String.raw`\b(?:combat|battle|fight) (?:report|result|recap)\b`,
    String.raw`\bnarrat(?:e|es|ed|ing|ion)\b`,
    String.raw`\b(?:commands?|tags?|widgets?|memory panel)\b`,
    String.raw`\b(?:this|the|my|next) (?:reply|response)\b`,
    String.raw`\b(?:skill|ability) checks?\b|\bsaving throws?\b|\bspell slots?\b|\bhit dice\b`,
    String.raw`\b(?:out of character|in-character|mechanics?)\b`,
    String.raw`\breturn(?:s|ing)? control\b`,
  ].join("|"),
  "i",
);
/** A plan sentence run straight into the scene with no space: "...still unresolved.The water closes over...". */
const GLUED_SENTENCE = /[\p{Ll}\d)][.!?](?=\p{Lu}\p{Ll})/u;
/** The longest opening a first-person plan is read in. */
const MAX_FIRST_PERSON_PLAN = 1200;

/**
 * A first-person plan the Game Master wrote ahead of its scene ("The combat report
 * leaves the party standing ... I'm carrying that damage into the aftermath ... rather than inventing any further
 * combat actions.The last maintenance frame collapses ..."). Only the opening is read: its first paragraph, or the
 * part of it before a line break or before a sentence glued to the next with no space. That opening is lifted when
 * every sentence in it is the model saying what it will do ("I'm ...", "I'll ...", "Let me ...", "The player wants
 * ...") or names the reply itself (the player, the sheets, the combat report, the narration, the commands), at least
 * one sentence of each kind is there, it quotes nobody and speaks for nobody, and narration is left behind it. A
 * story line in the first person ("I need to get out of here.") names nothing of the reply and stays.
 */
function extractFirstPersonPlan(text: string): LeadingPlanningExtraction {
  const kept = { content: text, planning: "" };
  const trimmed = text.trimStart();
  const blank = /\n[^\S\n]*\n/.exec(trimmed);
  const paragraph = blank ? trimmed.slice(0, blank.index) : trimmed;
  const glued = GLUED_SENTENCE.exec(paragraph);
  const lineBreak = paragraph.indexOf("\n");
  let end = paragraph.length;
  if (glued) end = glued.index + 2;
  if (lineBreak >= 0 && lineBreak < end) end = lineBreak;
  const opening = trimmed.slice(0, end).trim();
  const content = trimmed.slice(end).trimStart();
  if (!opening || !content || opening.length > MAX_FIRST_PERSON_PLAN) return kept;
  // A speaker's line, a quote or a tag is the scene, whatever it says; an out-of-character note is the
  // player's to read.
  if (/["“”«»「」『』]|\[|^\s*[\p{L} .'’-]{1,40}:/u.test(opening) || /^\s*\(|\bOOC\b/i.test(opening)) return kept;
  const sentences = opening.split(/(?<=[.!?…])\s+/).filter((one) => one.trim());
  let planner = false;
  let mention = false;
  for (const sentence of sentences) {
    const plans = PLANNER_SENTENCE.test(sentence.trim());
    const names = REPLY_MENTION.test(sentence);
    if (!plans && !names) return kept;
    planner ||= plans;
    mention ||= names;
  }
  if (!planner || !mention) return kept;
  return { content, planning: opening };
}

/** A line that is only a markdown rule: three or more `-`, `*` or `_`, spaced or not. */
const RULE_LINE = /^[^\S\r\n]*(?:(?:-[^\S\r\n]*){3,}|(?:\*[^\S\r\n]*){3,}|(?:_[^\S\r\n]*){3,})\r?$/;

/**
 * Drop the markdown rules (`---`, `***`, `___`) a Game Master writes between its notes and its scene (a stray `---` after an OOC note showed in the story). The narration screen has no rule to draw, so a
 * rule line is never story; a rule inside a bracket tag, such as a `[Book: ...]` the player reads, is kept.
 */
export function stripStrayRuleLines(text: string): string {
  const lines = text.split("\n");
  const kept: string[] = [];
  let depth = 0;
  for (const line of lines) {
    if (depth === 0 && RULE_LINE.test(line)) continue;
    kept.push(line);
    for (const char of line) {
      if (char === "[") depth++;
      else if (char === "]" && depth > 0) depth--;
    }
  }
  if (kept.length === lines.length) return text;
  return kept
    .join("\n")
    .replace(/(?:\r?\n[^\S\r\n]*){3,}/g, "\n\n")
    .trim();
}

/**
 * A Game Master that calls a tool mid-reply often announces it first ("... in the lamplight — let me get the
 * number."). The announcement is the model talking to itself, not the scene, so it is cut off the end of the text
 * written before the call. Only a final sentence or dash-led clause that is wholly that announcement is cut, and its
 * object has to be the roll itself or the result it waits on: "roll it", "roll for the healing", "roll the die",
 * "roll initiative", "roll to see how that goes", "get the number", "check the Dexterity save", "see what the dice
 * say", "see how much it heals", or nothing at all ("time to find out.", "let me check."). Any other object or
 * continuation ("see the damage", "check the cellar before the light goes") is scene content and stays.
 */
const FOR_TAIL = String.raw`(?:[ \t]+for(?:[ \t]+[^\s.!?,;:"“”—–]+){1,5})?`;
const DETERMINER = String.raw`(?:(?:the|a|an|my|your|his|her|their|its|this|that|our|some)[ \t]+)?`;
const ROLL_NOUN = String.raw`(?:dice|die|rolls?|\d*d\d+(?:[+-]\d+)?)`;
const RESULT_NOUN = String.raw`(?:numbers?|results?|totals?|outcomes?)`;
const ROLL_KIND = String.raw`(?:[^\s.!?,;:"“”—–]+[ \t]+)?(?:save|saving throw|check|roll)s?`;
// Only a roll may name what it rolls for; "see the damage" is a look at the scene.
const ROLLED_FOR = String.raw`(?:initiative|damage|healing|modifiers?)`;
const OUTCOME = String.raw`(?:what[ \t]+the[ \t]+(?:dice|die)[ \t]+says?|what[ \t]+(?:it|that|this|they)[ \t]+(?:does|do|says?)|how[ \t]+(?:much[ \t]+)?(?:it|that|this|they)[ \t]+(?:lands|goes|plays out|turns out|heals|hurts|does)|if[ \t]+(?:it|that|this|they)[ \t]+(?:lands|hits|works|succeeds|holds))`;
// What any announcing verb may be after; a roll may also name what it rolls for.
const ANNOUNCED_OBJECT = String.raw`(?:${DETERMINER}(?:${RESULT_NOUN}|${ROLL_NOUN})${FOR_TAIL}|${DETERMINER}${ROLL_KIND}|${OUTCOME})`;
const ROLL_OBJECT = String.raw`(?:(?:it|them|that|this)${FOR_TAIL}|${DETERMINER}${ROLLED_FOR}${FOR_TAIL}|${ANNOUNCED_OBJECT})`;
// Any announcement may go on to say what it waits to learn: "check and see how that goes", "roll the die, and see".
const OUTCOME_TAIL = String.raw`(?:,?[ \t]+(?:to|and)[ \t]+(?:see|find out)(?:[ \t]+${OUTCOME})?)?`;
const TOOL_ANNOUNCEMENT = new RegExp(
  String.raw`(?:^|(?<=[.!?…"'”’*_)\]])\s+|\s*[—–]\s*|\s+-{1,2}\s+)` +
    String.raw`(?:(?:okay|ok|alright|right|now|first|so),?\s+)*` +
    String.raw`(?:let(?:'s|’s| me| us)|i(?:'ll|’ll| will| need to| have to|'m going to|’m going to| am going to)|time to)\s+` +
    String.raw`(?:(?:roll|re-?roll|throw)(?:[ \t]+${ROLL_OBJECT})?${FOR_TAIL}` +
    String.raw`|(?:get|check|see|find out|call|look up|determine|work out|figure out)(?:[ \t]+${ANNOUNCED_OBJECT})?)` +
    OUTCOME_TAIL +
    String.raw`[ \t]*[.!?:…]*\s*$`,
  "i",
);

export function stripTrailingToolAnnouncement(text: string): string {
  const match = TOOL_ANNOUNCEMENT.exec(text);
  return match ? text.slice(0, match.index).trimEnd() : text;
}
