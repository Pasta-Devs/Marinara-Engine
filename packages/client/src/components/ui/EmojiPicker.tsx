import { useState, useRef, useCallback } from "react";
import { cn } from "../../lib/utils";
import { Popover } from "./Popover";
import { rememberRecentMedia, useRecentMedia } from "../../hooks/use-recent-media";
import { EMOJI_CATEGORIES, EMOJI_SEARCH_NAMES } from "../../lib/emoji-catalog.generated";
import { EMOJI_KEYWORDS, matchesEmojiQuery } from "../../lib/emoji-search";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Search } from "lucide-react";

const CURATED_CATEGORIES = [
  {
    label: "Smileys",
    icon: "😀",
    emojis: [
      "😀",
      "😃",
      "😄",
      "😁",
      "😆",
      "😅",
      "🤣",
      "😂",
      "🙂",
      "😊",
      "😇",
      "🥰",
      "😍",
      "🤩",
      "😘",
      "😗",
      "😚",
      "😙",
      "🥲",
      "😋",
      "😛",
      "😜",
      "🤪",
      "😝",
      "🤑",
      "🤗",
      "🤭",
      "🫢",
      "🤫",
      "🤔",
      "🫡",
      "🤐",
      "🤨",
      "😐",
      "😑",
      "😶",
      "🫥",
      "😏",
      "😒",
      "🙄",
      "😬",
      "🤥",
      "😌",
      "😔",
      "😪",
      "🤤",
      "😴",
      "😷",
      "🤒",
      "🤕",
      "🤢",
      "🤮",
      "🥴",
      "😵",
      "🤯",
      "🥳",
      "🥺",
      "😢",
      "😭",
      "😤",
      "😠",
      "😡",
      "🤬",
      "😈",
      "👿",
      "💀",
      "☠️",
      "💩",
      "🤡",
      "👹",
      "👺",
      "👻",
      "👽",
      "🤖",
      "😺",
      "😸",
      "😹",
      "😻",
      "😼",
      "😽",
      "🙀",
      "😿",
      "😾",
    ],
  },
  {
    label: "Gestures",
    icon: "👋",
    emojis: [
      "👋",
      "🤚",
      "🖐️",
      "✋",
      "🖖",
      "🫱",
      "🫲",
      "🫳",
      "🫴",
      "👌",
      "🤌",
      "🤏",
      "✌️",
      "🤞",
      "🫰",
      "🤟",
      "🤘",
      "🤙",
      "👈",
      "👉",
      "👆",
      "🖕",
      "👇",
      "☝️",
      "🫵",
      "👍",
      "👎",
      "✊",
      "👊",
      "🤛",
      "🤜",
      "👏",
      "🙌",
      "🫶",
      "👐",
      "🤲",
      "🤝",
      "🙏",
      "✍️",
      "💪",
      "🦾",
      "🦿",
      "🦵",
      "🦶",
      "👂",
      "🦻",
      "👃",
      "🧠",
      "🫀",
      "🫁",
      "🦷",
      "🦴",
      "👀",
      "👁️",
      "👅",
      "👄",
    ],
  },
  {
    label: "People",
    icon: "👤",
    emojis: [
      "👶",
      "🧒",
      "👦",
      "👧",
      "🧑",
      "👱",
      "👨",
      "🧔",
      "👩",
      "🧓",
      "👴",
      "👵",
      "💂",
      "👷",
      "🫅",
      "🤴",
      "👸",
      "👳",
      "🧕",
      "🤵",
      "👰",
      "🤰",
      "🫃",
      "🤱",
      "👼",
      "🎅",
      "🤶",
      "🦸",
      "🦹",
      "🧙",
      "🧚",
      "🧛",
      "🧜",
      "🧝",
      "🧞",
      "🧟",
      "🧌",
      "💆",
      "💇",
      "🚶",
      "🧍",
      "🧎",
      "🏃",
      "💃",
      "🕺",
      "🕴️",
      "👯",
      "🧖",
      "🧗",
      "🏌️",
      "🏄",
      "🚣",
      "🏊",
      "⛹️",
      "🏋️",
      "🚴",
      "🚵",
      "🤸",
      "🤼",
      "🤽",
      "🤾",
      "🤺",
      "⛷️",
      "🏂",
      "🏇",
    ],
  },
  {
    label: "Hearts",
    icon: "❤️",
    emojis: [
      "❤️",
      "🧡",
      "💛",
      "💚",
      "💙",
      "💜",
      "🖤",
      "🤍",
      "🤎",
      "💔",
      "❤️‍🔥",
      "❤️‍🩹",
      "❣️",
      "💕",
      "💞",
      "💓",
      "💗",
      "💖",
      "💘",
      "💝",
      "💟",
      "♥️",
      "🫶",
      "💑",
      "💏",
      "👪",
      "👨‍👩‍👦",
      "👨‍👩‍👧",
    ],
  },
  {
    label: "Nature",
    icon: "🌸",
    emojis: [
      "🌸",
      "💐",
      "🌷",
      "🌹",
      "🥀",
      "🌺",
      "🌻",
      "🌼",
      "🌱",
      "🪴",
      "🌲",
      "🌳",
      "🌴",
      "🌵",
      "🌾",
      "🌿",
      "☘️",
      "🍀",
      "🍁",
      "🍂",
      "🍃",
      "🍄",
      "🪹",
      "🪺",
      "🐾",
      "🐵",
      "🐒",
      "🦍",
      "🦧",
      "🐶",
      "🐕",
      "🦮",
      "🐩",
      "🐺",
      "🦊",
      "🦝",
      "🐱",
      "🐈",
      "🦁",
      "🐯",
      "🐅",
      "🐆",
      "🐴",
      "🫎",
      "🫏",
      "🦄",
      "🦓",
      "🐮",
      "🐂",
      "🐃",
      "🐄",
      "🐷",
      "🐖",
      "🐗",
      "🐽",
      "🐏",
      "🐑",
      "🐐",
      "🐪",
      "🐫",
      "🦙",
      "🦒",
      "🐘",
      "🦣",
      "🦏",
      "🦛",
      "🐭",
      "🐁",
      "🐀",
      "🐹",
      "🐰",
      "🐇",
      "🐿️",
      "🦫",
      "🦔",
      "🦇",
      "🐻",
      "🐨",
      "🐼",
      "🦥",
      "🦦",
      "🦨",
      "🦘",
      "🦡",
      "🐾",
    ],
  },
  {
    label: "Food",
    icon: "🍕",
    emojis: [
      "🍏",
      "🍎",
      "🍐",
      "🍊",
      "🍋",
      "🍌",
      "🍉",
      "🍇",
      "🍓",
      "🫐",
      "🍈",
      "🍒",
      "🍑",
      "🥭",
      "🍍",
      "🥥",
      "🥝",
      "🍅",
      "🍆",
      "🥑",
      "🥦",
      "🥬",
      "🥒",
      "🌶️",
      "🫑",
      "🌽",
      "🥕",
      "🫒",
      "🧄",
      "🧅",
      "🥔",
      "🍠",
      "🫘",
      "🥐",
      "🥯",
      "🍞",
      "🥖",
      "🥨",
      "🧀",
      "🥚",
      "🍳",
      "🧈",
      "🥞",
      "🧇",
      "🥓",
      "🥩",
      "🍗",
      "🍖",
      "🌭",
      "🍔",
      "🍟",
      "🍕",
      "🫓",
      "🥪",
      "🥙",
      "🧆",
      "🌮",
      "🌯",
      "🫔",
      "🥗",
      "🥘",
      "🫕",
      "🥫",
      "🍝",
      "🍜",
      "🍲",
      "🍛",
      "🍣",
      "🍱",
      "🥟",
      "🦪",
      "🍤",
      "🍙",
      "🍚",
      "🍘",
      "🍥",
      "🥠",
      "🥮",
      "🍢",
      "🍡",
      "🍧",
      "🍨",
      "🍦",
      "🥧",
      "🧁",
      "🍰",
      "🎂",
      "🍮",
      "🍭",
      "🍬",
      "🍫",
      "🍿",
      "🧂",
      "🥤",
      "🧋",
      "🫙",
      "🧃",
      "🥛",
      "🍼",
      "☕",
      "🫖",
      "🍵",
      "🍶",
      "🍺",
      "🍻",
      "🥂",
      "🍷",
      "🫗",
      "🥃",
      "🍸",
      "🍹",
      "🍾",
      "🧊",
    ],
  },
  {
    label: "Objects",
    icon: "💡",
    emojis: [
      "⌚",
      "📱",
      "💻",
      "⌨️",
      "🖥️",
      "🖨️",
      "🖱️",
      "🖲️",
      "💽",
      "💾",
      "💿",
      "📀",
      "🧮",
      "📷",
      "📸",
      "📹",
      "🎥",
      "📞",
      "☎️",
      "📺",
      "📻",
      "🎙️",
      "⏱️",
      "⏲️",
      "⏰",
      "🕰️",
      "🔮",
      "🧿",
      "🪬",
      "💎",
      "⚖️",
      "🔧",
      "🔨",
      "⚒️",
      "🛠️",
      "🗡️",
      "⚔️",
      "🔫",
      "🏹",
      "🛡️",
      "🪃",
      "🪚",
      "🔩",
      "🪝",
      "🧲",
      "💡",
      "🔦",
      "🕯️",
      "📔",
      "📕",
      "📖",
      "📗",
      "📘",
      "📙",
      "📚",
      "📓",
      "📒",
      "📃",
      "📜",
      "📄",
      "📰",
      "🗞️",
      "✂️",
      "📌",
      "📍",
      "🖊️",
      "🖋️",
      "✒️",
      "📝",
      "✏️",
      "🔎",
      "🔏",
      "🔐",
      "🔑",
      "🗝️",
    ],
  },
  {
    label: "Symbols",
    icon: "💯",
    emojis: [
      "❤️",
      "💯",
      "💢",
      "💥",
      "💫",
      "💦",
      "💨",
      "🕳️",
      "💣",
      "💬",
      "👁️‍🗨️",
      "🗨️",
      "🗯️",
      "💭",
      "💤",
      "🔥",
      "✨",
      "🌟",
      "💫",
      "⭐",
      "🌈",
      "☀️",
      "🌤️",
      "⛅",
      "🌥️",
      "☁️",
      "🌦️",
      "🌧️",
      "⛈️",
      "🌩️",
      "🌪️",
      "🌫️",
      "🌬️",
      "❄️",
      "☃️",
      "⛄",
      "💧",
      "💦",
      "🌊",
      "♠️",
      "♥️",
      "♦️",
      "♣️",
      "🎯",
      "🎵",
      "🎶",
      "🔴",
      "🟠",
      "🟡",
      "🟢",
      "🔵",
      "🟣",
      "⚫",
      "⚪",
      "🟤",
      "✅",
      "❌",
      "⭕",
      "❓",
      "❗",
      "‼️",
      "⁉️",
      "0️⃣",
      "1️⃣",
      "2️⃣",
      "3️⃣",
      "4️⃣",
      "5️⃣",
      "6️⃣",
      "7️⃣",
      "8️⃣",
      "9️⃣",
      "🔟",
      "🔢",
      "#️⃣",
      "*️⃣",
      "🔤",
      "🔡",
      "🔠",
      "🔣",
      "🅰️",
      "🅱️",
      "🆎",
      "🆑",
      "🆒",
      "🆓",
      "🆔",
      "🆕",
      "🆖",
      "🆗",
      "🆘",
      "🆙",
      "🆚",
      "🈁",
      "🈂️",
      "㊗️",
      "㊙️",
      "🈲",
      "🈳",
      "🈴",
      "🈵",
      "🈶",
      "🈷️",
      "🈸",
      "🈹",
      "🈺",
      "🉐",
      "🉑",
      "✔️",
      "☑️",
      "⬛",
      "⬜",
      "◼️",
      "◻️",
      "◾",
      "◽",
      "▪️",
      "▫️",
      "🔶",
      "🔷",
      "🔸",
      "🔹",
      "🔺",
      "🔻",
    ],
  },
] as const;

const CURATED_CATEGORY_LABELS: Readonly<Record<string, readonly string[]>> = {
  "Smileys & Emotion": ["Smileys", "Hearts"],
  "People & Body": ["Gestures", "People"],
  "Animals & Nature": ["Nature"],
  "Food & Drink": ["Food"],
  Objects: ["Objects"],
  Symbols: ["Symbols"],
};

const CATEGORY_LABEL_KEYS: Readonly<Record<string, string>> = {
  "Smileys & Emotion": "ui.ui.emojipicker.category.smileys",
  "People & Body": "ui.ui.emojipicker.category.people",
  "Animals & Nature": "ui.ui.emojipicker.category.nature",
  "Food & Drink": "ui.ui.emojipicker.category.food",
  "Travel & Places": "ui.ui.emojipicker.category.travel",
  Activities: "ui.ui.emojipicker.category.activities",
  Objects: "ui.ui.emojipicker.category.objects",
  Symbols: "ui.ui.emojipicker.category.symbols",
  Flags: "ui.ui.emojipicker.category.flags",
};

const CATEGORIES = EMOJI_CATEGORIES.map((category) => {
  const curated = CURATED_CATEGORY_LABELS[category.label] ?? [];
  const familiarEmoji = CURATED_CATEGORIES.filter((item) => curated.includes(item.label)).flatMap((item) => [
    ...item.emojis,
  ]);
  return {
    ...category,
    labelKey: CATEGORY_LABEL_KEYS[category.label] ?? category.label,
    emojis: Array.from(new Set([...familiarEmoji, ...category.emojis])),
  };
});

interface EmojiPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
  /** Position anchor — the button that triggered it (horizontal alignment) */
  anchorRef?: React.RefObject<HTMLElement | null>;
  /** Container (e.g. input bar) whose top edge determines vertical placement */
  containerRef?: React.RefObject<HTMLElement | null>;
  /** Optional extra tab (e.g. custom emojis) shown after the standard categories. */
  customTab?: {
    icon: React.ReactNode;
    label?: string;
    render: (query: string) => React.ReactNode;
    renderSearch?: (query: string) => React.ReactNode;
  };
  /** Render inline to fill a parent (no portal/positioning) — e.g. inside the mobile composer sheet. */
  embedded?: boolean;
  /** Styling for the standalone popup; embedded pickers use their parent's surface. */
  popupClassName?: string;
}

export function EmojiPicker({
  open,
  onClose,
  onSelect,
  anchorRef,
  containerRef,
  customTab,
  embedded,
  popupClassName,
}: EmojiPickerProps) {
  const { t: localizeUi } = useUiTranslation();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<number | "custom">(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const recentEmojis = useRecentMedia("emoji");

  const handleSelect = useCallback(
    (emoji: string) => {
      rememberRecentMedia("emoji", {
        value: emoji,
        label: EMOJI_SEARCH_NAMES[emoji] ?? EMOJI_KEYWORDS[emoji] ?? emoji,
      });
      onSelect(emoji);
    },
    [onSelect],
  );

  if (!open) return null;

  const searching = search.trim().length > 0;
  const filteredCategories = searching
    ? CATEGORIES.map((cat) => ({
        ...cat,
        emojis: cat.emojis.filter((emoji) => matchesEmojiQuery(search, emoji)),
      })).filter((cat) => cat.emojis.length > 0)
    : CATEGORIES;
  const visibleStandardCategories = searching
    ? filteredCategories
    : [CATEGORIES[typeof activeCategory === "number" ? activeCategory : 0]];

  const content = (
    <>
      {/* Search spans every standard category and custom emojis, regardless of the selected tab. */}
      <div className="border-b border-foreground/10 px-3 py-2">
        <div
          data-emoji-search-shell
          className="flex items-center gap-2 rounded-md bg-foreground/5 px-2.5 py-1.5 ring-1 ring-foreground/10 transition-shadow focus-within:ring-foreground/20"
        >
          <Search aria-hidden="true" size="0.875rem" className="shrink-0 text-foreground/45" />
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localizeUi("ui.ui.emojipicker.searchEmojis")}
            aria-label={localizeUi("ui.ui.emojipicker.searchEmojis_ecbfa28")}
            className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-foreground/35"
          />
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-0.5 border-b border-foreground/10 px-2 py-1">
        {CATEGORIES.map((cat, i) => (
          <button
            key={cat.label}
            type="button"
            onClick={() => setActiveCategory(i)}
            aria-label={localizeUi(cat.labelKey)}
            aria-pressed={activeCategory === i}
            className={cn(
              "rounded-md p-1.5 text-sm transition-colors",
              activeCategory === i
                ? "bg-foreground/10 text-foreground/80 ring-1 ring-foreground/15"
                : "text-foreground/45 hover:bg-foreground/10 hover:text-foreground/70",
            )}
            title={localizeUi(cat.labelKey)}
          >
            {cat.icon}
          </button>
        ))}
        {customTab && (
          <button
            type="button"
            onClick={() => setActiveCategory("custom")}
            aria-label={customTab.label ?? localizeUi("ui.noodle.media.customEmojis")}
            aria-pressed={activeCategory === "custom"}
            className={cn(
              "ml-auto flex items-center rounded-md p-1.5 text-sm transition-colors",
              activeCategory === "custom"
                ? "bg-foreground/10 text-foreground/80 ring-1 ring-foreground/15"
                : "text-foreground/45 hover:bg-foreground/10 hover:text-foreground/70",
            )}
            title={customTab.label ?? localizeUi("ui.noodle.media.customEmojis")}
          >
            {customTab.icon}
          </button>
        )}
      </div>

      {/* Emoji grid (or the custom-emoji tab content) */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {!searching && recentEmojis.length > 0 && (
          <section data-recent-media="emoji" className="mb-2 border-b border-foreground/10 pb-2">
            <p className="mb-1 px-1 text-[0.625rem] font-semibold uppercase tracking-wide text-foreground/45">
              {localizeUi("ui.mediaPicker.recentlyUsed")}
            </p>
            <div className="grid grid-cols-8 gap-0.5">
              {recentEmojis.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => handleSelect(item.value)}
                  aria-label={item.label ?? item.value}
                  title={item.label ?? item.value}
                  className="min-w-0 truncate rounded-md p-1 text-xl transition-transform hover:scale-125 hover:bg-foreground/10 active:scale-100"
                >
                  {item.value}
                </button>
              ))}
            </div>
          </section>
        )}
        {!searching && activeCategory === "custom" && customTab ? (
          customTab.render(search)
        ) : (
          <>
            {visibleStandardCategories.map((cat) => (
              <div key={cat.label}>
                <p className="mb-1 px-1 text-[0.625rem] font-semibold uppercase tracking-wide text-foreground/45">
                  {localizeUi(cat.labelKey)}
                </p>
                <div className="grid grid-cols-8 gap-0.5">
                  {cat.emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleSelect(emoji)}
                      aria-label={EMOJI_SEARCH_NAMES[emoji] ?? EMOJI_KEYWORDS[emoji] ?? emoji}
                      title={EMOJI_SEARCH_NAMES[emoji] ?? EMOJI_KEYWORDS[emoji] ?? emoji}
                      className="rounded-md p-1 text-xl transition-transform hover:scale-125 hover:bg-foreground/10 active:scale-100"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {searching && customTab && (customTab.renderSearch?.(search) ?? customTab.render(search))}
          </>
        )}
      </div>
    </>
  );

  if (embedded) {
    return <div className="flex h-full min-h-0 flex-col overflow-hidden">{content}</div>;
  }

  if (!anchorRef) return null;
  return (
    <Popover
      open
      onClose={onClose}
      anchorRef={anchorRef}
      // In a composer it sits above the whole input bar; elsewhere below its button, or above when there is no room.
      verticalAnchorRef={containerRef}
      side={containerRef ? "top" : "bottom"}
      align="end"
      gap={8}
      // Below a modal (z 10000).
      zIndex="var(--mari-layer-popup)"
      // The back button does not close it.
      dismiss={{ back: false }}
      initialFocusRef={searchRef}
      panelAttributes={{ "data-emoji-picker": true }}
      // Without the shared fade-in.
      className={cn("flex h-[22rem] max-h-[352px] w-[21rem] flex-col overflow-hidden animate-none!", popupClassName)}
    >
      {content}
    </Popover>
  );
}
