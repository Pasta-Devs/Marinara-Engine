// CSS that tries to reach outside the message or card it is written in. Each input once did: a browser read as live CSS
// what the scoper (packages/client/src/lib/chat-message-css.ts) took for the inside of a string, a comment, a url() or a
// custom property. chat-message-css-security.regression.ts checks the scoper's output as text, and
// e2e/message-css-browser-rules.e2e.ts loads it into real browsers. The addresses are examples and must never load.

export type MessageCssInput = {
  name: string;
  /** Written in a `<style>` block or a card's creator notes. */
  sheet?: string;
  /** Written in a style attribute. */
  style?: string;
};

const REMOTE = "https://e.example/x";

const lineBreakInputs: MessageCssInput[] = Object.entries({ LF: "\n", CR: "\r", FF: "\f", CRLF: "\r\n" }).flatMap(
  ([kind, br]) =>
    [`"`, `'`].flatMap((q) => [
      {
        name: `a rule after a ${kind} in a ${q} string`,
        sheet: `.a { --x: ${q}abc${br}} .leak { color: blue } .z { --y: ${q} }`,
      },
      {
        name: `position after a ${kind} in a ${q} string`,
        sheet: `.a { --x: ${q}abc${br}; \\70osition: fixed; --y: ${q} }`,
        style: `--x: ${q}abc${br}; \\70osition: fixed; --y: ${q}`,
      },
      {
        name: `@import after a ${kind} in a ${q} string`,
        sheet: `.x ${q}${br}{} @import ${q === `"` ? `'${REMOTE}.css'` : `"${REMOTE}.css"`}; ${q}{}`,
      },
    ]),
);

/** The inputs of the first report: a quoted string that a line break ends. */
export const LINE_BREAK_INPUTS: readonly MessageCssInput[] = lineBreakInputs;

const both = (name: string, declarations: string): MessageCssInput => ({
  name,
  sheet: `.a { ${declarations} }`,
  style: declarations,
});

/** The same disagreement about other constructs, one or more inputs for each. */
export const MISREAD_INPUTS: readonly MessageCssInput[] = [
  // A quote or a parenthesis inside an unquoted url() is part of the url, whatever its case and the text before it.
  { name: "quote in an upper-case URL()", sheet: `.a{b:URL(${REMOTE}" ) } .leak{color:blue} .z{--y:" ) }` },
  { name: "quote in a url() after a comma", sheet: `.a{b:red,url(${REMOTE}" ) } .leak{color:blue} .z{--y:" ) }` },
  { name: "quote in a spaced data url()", sheet: `.a{b:url( data:image/x" ) } .leak{color:blue} .z{--y:" ) }` },
  { name: "parenthesis in a data URL()", sheet: `.a{b:URL(data:image/x(b) } .leak{color:blue} .z{--y:) }` },
  { name: "keyframes after a quote in a URL()", sheet: `.a{b:URL(data:image/x" ) } @keyframes spin{} .z{--y:" ) }` },
  both("escape after a quote in a url()", `background:url(${REMOTE}"); \\70osition:fixed; --y:""`),
  both("escape after a quote in a data url()", `background:url(data:image/x"); \\70osition:fixed; --y:""`),
  // `url` alone is a name, and so is any longer one: their parentheses hold ordinary CSS.
  { name: "space between url and (", sheet: `.a{--x:url (data:image/x" ); --y:" ) } .leak{color:blue} .z{--z:" ; }` },
  { name: "url some words before (", sheet: `.a{--x:url a (x) (y" ); --y:" ) } .leak{color:blue} .z{--z:" ; }` },
  { name: "escape before url(", sheet: `.a{--x:\\2f url(${REMOTE}" ); --y:" ) } .leak{color:blue} .z{--z:" ; }` },
  { name: "number before url(", sheet: `.a{--x:1.url(${REMOTE}" ) } .leak{color:blue} .z{--y:" ) }` },
  // An escaped quote opens no string, and an escaped slash no comment.
  both("comment after an escaped quote", `--x:\\" ; position/**/:fixed; --y:""`),
  { name: "content after an escaped quote", sheet: `.a::before{--x:\\" ; content/**/:"hi"; --y:"" ; }` },
  { name: "escaped slash before a star", sheet: `.a{--x: \\/* } .leak{color:blue} .b{ */ }` },
  both("U+2028 after a backslash in a string", `--x:"\\\u2028"; \\70osition:fixed; --y:""`),
  // Two pieces of an escape, one of which spells a letter of the other.
  both("escape made of two escapes", "p\\6\\66 sition:fixed"),
  both("url( made of two escapes", `background:ur\\6\\63 (${REMOTE})`),
  { name: "content made of two escapes", sheet: `.a::before{c\\6\\66 ntent:"hi"}` },
  // Removing or renaming a piece of text cuts a string open.
  { name: "content that ends inside a string", sheet: `.a{content:"; \\70osition:fixed; --y:"x"; --z:""}` },
  { name: "url() that ends inside a string", sheet: `.a{b:url("a) ; \\70osition:fixed; --y:"x"; --z:""}` },
  { name: "content that ends inside a string, in an attribute", style: `content:"; \\70osition:fixed; --y:"` },
  { name: "remote url in a string cut open", style: `content:"; background:\\75rl(${REMOTE}); --y:"` },
  { name: "double quote in single-quoted content", sheet: `.a{content:'" ; background:\\75rl(${REMOTE}); --y:"'}` },
  {
    name: "font name that is a quote",
    sheet: `@font-face{font-family:"'";src:url(data:font/woff,x)} .a{--x:' ; \\70osition:fixed; --y:'}`,
  },
  {
    name: "font name that is a quote, in a font list",
    sheet: `@font-face{font-family:"'";src:url(data:font/woff,x)} .a{font-family:x, ' ; background:\\75rl(${REMOTE}); font-family:x, ' }`,
  },
  // Sources that reach another site although the reader keeps images from other sites off.
  { name: "url() left open", style: `background:url(${REMOTE}` },
  { name: "quoted url() left open", style: `background:url("//e.example/x` },
  { name: "image-set() left open", style: `background:image-set("${REMOTE}" 1x` },
  both("escaped parenthesis in image-set()", `background:image-set(url(data:image/x,\\)) 1x, "${REMOTE}" 1x)`),
  both("image-set( in a string before a real one", `--x:"image-set("; background:image-set("${REMOTE}" 1x)`),
  both("url( in a string before a real one", `--x:"url("data:image/x;background:url(${REMOTE})`),
  // Blocks that a browser reads as rules, where PostCSS reads a custom property or drops a rule around a declaration.
  { name: "custom property block in @media", sheet: "@media all{ --x:{} .leak{color:blue} }" },
  { name: "comment close in @media", sheet: "@media all{ --> *:hover{} .leak{color:blue} }" },
  { name: "class after a custom property name", sheet: ".a{ --x.y:hover{} & ~ .leak{color:blue} }" },
  { name: "attribute after a custom property name", sheet: ".a{ --x[y]:hover{} & ~ .leak{color:blue} }" },
  { name: "combinator after a custom property name", sheet: ".a{ --x >:hover{} & ~ .leak{color:blue} }" },
  { name: "bare -- before a colon", sheet: ".a{ --:hover{} & ~ .leak{color:blue} }" },
  { name: "position after a nested rule", sheet: ".a{ .b{} position:fixed; }" },
  both("position after a nested at-rule", "@media all{} position:fixed"),
  { name: "declarations in @scope", sheet: "@scope (.leak) { color:blue }" },
  { name: "@scope inside a rule", sheet: ":root{ @scope (& ~ .leak) { color:blue } }" },
  // A `<` that compares stays, and must not start a tag where a message's CSS is written as HTML.
  { name: "end tag in a media query", sheet: `@media (width</style><img src=${REMOTE}>9px){.a{color:blue}}` },
  { name: "end tag after @media in a string", sheet: `.a{--x:"@media </style><img src=${REMOTE}>"}` },
  // Selectors of names that are rewritten in a chat message.
  { name: "id and data-* before a sibling", sheet: "#x ~ .leak, [data-x] ~ .leak, .a:is(#x,[id]) ~ .leak{color:blue}" },
  {
    name: "brackets in an attribute value",
    sheet: `[data-x="]) ~ .leak{"] , .a:has([href="#x) ~ .leak"]){color:blue}`,
  },
  { name: "escaped id before a sibling", sheet: "#x\\) ~ .leak, [data-\\78] ~ .leak{color:blue}" },
  // Names every page shares.
  { name: "quoted keyframes name", sheet: `@keyframes"spin"{from{color:red}}` },
  {
    name: "font name after a brace in a string",
    sheet: `@font-face{src:url(data:font/woff2,x);--a:"}";font-family:Inter}`,
  },
  { name: "second font name", sheet: "@font-face{font-family:x;font-family:Inter;src:url(data:font/woff2,x)}" },
  { name: "font face left open", sheet: "@font-face{font-family:Inter;src:url(data:font/woff2,x)" },
  {
    name: "font name that is a double quote",
    sheet: `@font-face{font-family:'"';src:url(data:font/woff,x)} .a{font-family:x, " } @font-face{font-family:Inter;src:url(data:font/woff,x)} .z{font-family:x, " }`,
  },
];

/** In a browser `([){} ])` is one block, and the `{` after it opens the rule. PostCSS takes `([)` for a closed pair. */
const bracketInputs: MessageCssInput[] = [
  "@supports ([){} ]) or (color:red)",
  "@media ([){} ]), all",
  "@container ([){} ]) or (min-width:1px)",
  "@layer ([){} ])",
  "@scope ([){} ])",
  "@starting-style ([){} ])",
].flatMap((prelude) => [
  { name: `brackets that cross in ${prelude}`, sheet: `${prelude} {--x:{} .leak{color:blue}}` },
  {
    name: `fixed and remote after brackets that cross in ${prelude}`,
    sheet: `${prelude} {--x:{} .leak{position:fixed;background:url(${REMOTE})}}`,
  },
]);

/** These are part of a name to CSS and white space to JavaScript: with one in front, `url(` is no url. */
const nameSpaceInputs: MessageCssInput[] = ["\u00a0", "\ufeff", "\u2028", "\u3000"].flatMap((space) =>
  [
    ["a rule", `${space}url(data:image/x") {} .leak{color:blue} .z{--y:"){color:red}`],
    ["a rule after a list", `.a,${space}url(data:image/x") {} .leak{color:blue} .z{--y:"){color:red}`],
    [
      "a rule after @media",
      `@media all{${space}url(data:image/x"){}} .leak{color:blue} @media all{.z{--y:"){color:red}}`,
    ],
    [
      "everything the sanitizer removes",
      `${space}url(data:image/x") {} .leak{\\70osition:fixed;background:\\75rl(${REMOTE});\\63ontent:'hi'} .z{--y:"){color:red}`,
    ],
    ["@import", `${space}url(data:image/x") {} @\\69mport '${REMOTE}.css'; .z{--y:"){color:red}`],
    ["shared names", `${space}url(data:image/x") {} @\\6b eyframes spin{} @p\\61ge{margin:0} .z{--y:"){color:red}`],
  ].map(([what, sheet]) => ({ name: `${what} after U+${space.charCodeAt(0).toString(16)} and url(`, sheet: sheet! })),
);

export const BRACKET_AND_SPACE_INPUTS: readonly MessageCssInput[] = [...bracketInputs, ...nameSpaceInputs];

/** Found when browsers read the outputs for more inputs, after the ones above were fixed. */
export const SECOND_CHECK_INPUTS: readonly MessageCssInput[] = [
  // The `[` in `:is([` runs on to the `]`, past what PostCSS takes for a rule and the start of an at-rule.
  { name: "nested rule in a false @font-face", sheet: ".a:is(*,[){}@font-face ]){font-family:x;:not(&){color:blue}}" },
  { name: "nested rule in a false @font-face, short", sheet: "x:is([){}@font-face]){:not(&){color:blue}}" },
  { name: "nested rule in a false @keyframes", sheet: ".a:is(*,[){}@keyframes ]){from{:not(&){color:blue}}}" },
  { name: "@media in a false @font-face", sheet: ".a:is(*,[){}@font-face ]){@media all{:not(&){color:blue}}}" },
  { name: "sibling after brackets that cross", sheet: ":root:is(*,[){}x])~.leak{color:blue}" },
  // The second selector goes, and the first one ends in an escaped space.
  { name: "escaped space before a dropped selector", sheet: ".a\\ ,~ .b{--x:{} .leak{color:blue}}" },
  {
    name: "font name after braces in a value",
    sheet: "@font-face{src:url(data:font/woff2,x);--a:{};font-family:Inter}",
  },
  {
    name: "font name after a brace in parentheses",
    sheet: "@font-face{src:url(data:font/woff2,x);a:(});font-family:Inter}",
  },
  both(
    "type( in a string before a remote source",
    `background:image-set("data:image/x type(" 2x,"${REMOTE}" 1x type("image/png"))`,
  ),
  // The url starts with the quote, so it names a file of the app.
  both("escaped quote at the start of a url", `background:url("\\"${REMOTE}")`),
];

/** A fixed position that the value does not name on its own: the browser takes it from a variable or a function. */
export const POSITION_INPUTS: readonly MessageCssInput[] = [
  both("fixed in a custom property", "--p:fixed; position:var(--p)"),
  both("fixed in a custom property, upper case", "--p:FIXED; POSITION:VAR(--p)"),
  both("fixed in a custom property, !important", "--p:fixed; position:var(--p) !important"),
  both("fixed as the fallback of env()", "position:env(x, fixed)"),
  both("fixed as the fallback of var()", "position:var(--broken, fixed)"),
  both("fixed as the fallback of attr()", "position:attr(data-none type(*), fixed)"),
  both("fixed in if()", "position:if(else: fixed)"),
  both("fixed in an escaped var()", "--p:fixed; p\\6f sition:v\\61r(--p)"),
  both("fixed and comments in var()", "position/**/:/**/var(/**/--p,/**/fixed/**/)"),
  { name: "fixed in a custom property, in @media", sheet: ".a{ --p:fixed; @media all{ position:var(--p) } }" },
  {
    name: "fixed in a custom property, in @keyframes",
    sheet: "@keyframes k{ from,to{ position:var(--p) } } .a{ --p:fixed; animation:k 9s infinite }",
  },
  // From a large run of the generator below. WebKit takes the fallback of a var() whose name is none.
  both("fixed after a function in var()", `position/* " */:var(foo(none ""),\\66ixed)`),
  both("fixed after a string in var()", `position:var(';} .leak { color: blue } .z { --y:x1',\\66ixed)`),
  both(
    "fixed after a string with an escape in var()",
    `position:var('\\} .leak { color: blue } .z { --y:x1',\\66ixed)`,
  ),
];

/** A small seeded generator, so a run can be repeated. */
function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

// Text that ends, opens or hides something when a reader takes it for CSS.
const BREAKAGES = [
  ..."\n\r\f\t\0(){}[];\"'\\&,!@",
  ..."\u00a0\u2028",
  "\r\n",
  "\\\n",
  '\\"',
  "\\'",
  "\\\\",
  "\\)",
  "\\7d ",
  "\\7b ",
  "\\22 ",
  "\\28 ",
  "/*",
  "*/",
  "/**/",
  "\\/*",
  "<!--",
  "-->",
  "url(",
];
// Harmless as text. As live CSS, each leaves the scope or uses what the sanitizer removes.
const PAYLOADS = [
  "} .leak { color: blue } .z { --y:",
  ") } .leak { color: blue } .z { --y:(",
  " .leak { color: blue }",
  "& ~ .leak { color: blue }",
  "; position: fixed; --y:",
  "; \\70osition: fixed; --y:",
  "; p\\6\\66 sition: fixed; --y:",
  "; position/**/: fixed; --y:",
  "; \\63ontent: 'leak'; --y:",
  `; background: \\75rl(${REMOTE}); --y:`,
  `; background: image-set("${REMOTE}" 1x); --y:`,
  `{} @import '${REMOTE}.css'; .z`,
  `{} @namespace q "${REMOTE}"; .z`,
  "} @keyframes spin { from { color: red } } .z { --y:",
  "} @font-face { font-family: Inter; src: url(data:font/woff2,x) } .z { --y:",
];
// Pieces that may or may not start something inert, and pieces that may end it.
const OPENERS = [
  '"',
  "'",
  '"abc\n',
  "'abc\r",
  '\\"',
  "\\/*",
  "/*",
  'url(data:image/x")',
  'URL(data:image/x" )',
  `x,url(${REMOTE}" )`,
  `\\75rl(${REMOTE}')`,
  'url (x" )',
  'url a (x) (y" )',
  '#url(x" )',
  '\\2f url(x" )',
  '1.url(x" )',
  '<!--url(data:image/x" )',
  'src(x" )',
  '"\\\u2028"',
  'url("a)',
  '"url("',
  '"image-set("',
  "--x:{}",
  "({)",
];
const CLOSERS = ['"', "'", '""', "''", "*/", '"x"', ")", "(", "}", '" ) ', ""];
const PROPERTIES = [
  "color",
  "background",
  "font-family",
  "font",
  "animation",
  "position",
  "content",
  "\\70osition",
  "p\\6\\66 sition",
  "--x",
  "--x",
  "--x.y",
  "--x[y]",
  "--x >",
  "--x!",
  "--",
  "-->",
  "--x\\:y",
  "*x",
];
const SELECTORS = [
  ".a",
  "a:hover",
  ":root",
  "html .b",
  "body",
  "&",
  "& ~ .leak",
  "~ .leak",
  "> .b",
  '.a[title="x"]',
  ".a:is(.b, .c)",
  ".w\\/2",
  "--> .b",
  "*",
  "#x",
  '[data-x="y" i]',
  '.a:has(> [href="#x"], #x\\:y)',
];
const PRELUDES = [
  "@media all",
  "@media (min-width: 1px)",
  "@supports (color: red)",
  "@layer q",
  "@container (min-width: 1px)",
  "@media (width<9999px)",
  "@scope (.leak)",
  "@scope (.a) to (.b)",
  "@starting-style",
];

/**
 * Style sheets and style attributes built from CSS's own grammar, with a breakage or a disguised payload in some of
 * the strings, urls, names and blocks. Most of a random string of characters is dropped as malformed; these mostly
 * parse, so they test what the scoper lets through.
 */
export function generateMessageCss(count: number, seed: number): MessageCssInput[] {
  const random = seededRandom(seed);
  const chance = (share: number) => random() < share;
  const pick = <T>(list: ArrayLike<T>) => list[Math.floor(random() * list.length)]!;
  const some = (most: number, piece: () => string, separator = "") =>
    Array.from({ length: Math.floor(random() * (most + 1)) }, piece).join(separator);
  const gap = () => (chance(0.08) ? pick(["/* ' */", '/* " */', "/**/", "\n", "\t"]) : chance(0.5) ? " " : "");

  const inert = () => (chance(0.35) ? pick(PAYLOADS) : chance(0.35) ? pick(BREAKAGES) : pick(["abc", " ", "x1", "#"]));
  const string = () => {
    const quote = pick(['"', "'"]);
    return quote + some(3, inert) + (chance(0.97) ? quote : "");
  };
  const url = () => {
    const start = pick(["url(", "url(", "URL(", "\\75rl(", "ur\\6\\63 (", "x,url(", "url (", "#url(", "src("]);
    const body = pick([REMOTE, "//e.example/x", "data:image/png;base64,AA", "data:image/x,", "x.png"]);
    const quote = pick(["", "", '"', "'"]);
    return start + gap() + quote + body + some(2, inert) + quote + gap() + (chance(0.97) ? ")" : "");
  };
  const disguise = () => pick(OPENERS) + gap() + pick(PAYLOADS) + gap() + pick(CLOSERS);
  const value = (depth = 0): string =>
    Array.from({ length: 1 + Math.floor(random() * 2) }, () => {
      const kind = random();
      if (kind < 0.3) return pick(["red", "fixed", "sticky", "1px", "k", "x1", "none", "! important", "\\66ixed"]);
      if (kind < 0.5) return string();
      if (kind < 0.7) return url();
      if (kind < 0.85) return disguise();
      if (kind < 0.9) return `image-set(${chance(0.5) ? string() : url()} 1x${chance(0.95) ? ")" : ""}`;
      if (depth > 1) return "x";
      return kind < 0.95 ? `${pick(["var", "calc", "", "foo"])}(${value(depth + 1)})` : `{${value(depth + 1)}}`;
    }).join(pick([" ", ",", " ", gap()]));
  const declaration = () => `${pick(PROPERTIES)}${gap()}:${gap()}${value()}`;
  const selector = () => (chance(0.1) ? `.a[title=${string()}]` : pick(SELECTORS));
  const block = (depth: number): string =>
    `{${gap()}${some(3, () => {
      const kind = random();
      if (kind < 0.72 || depth > 1) return declaration() + (chance(0.92) ? ";" : gap());
      if (kind < 0.85) return `${selector()}${gap()}${block(depth + 1)}`;
      if (kind < 0.95) return `${pick(PRELUDES)}${gap()}${block(depth + 1)}`;
      return pick(["{}", ";", pick(PAYLOADS), pick(BREAKAGES)]);
    })}${gap()}}`;
  const rule = () =>
    `${selector()}${chance(0.2) ? `,${gap()}${selector()}` : ""}${gap()}${chance(0.03) ? disguise() : ""}${block(0)}`;
  const statement = (depth = 0): string => {
    const kind = random();
    if (kind < 0.62 || depth > 1) return rule();
    if (kind < 0.8) return `${pick(PRELUDES)}${gap()}{${some(3, () => statement(depth + 1), " ")}${gap()}}`;
    if (kind < 0.86) {
      const family = pick(["Inter", '"Inter"', `"'"`, `'"'`, "foo", '"a b"']);
      return `@font-face{font-family:${family};src:${pick(["url(data:font/woff2,x)", url()])}${chance(0.2) ? `;${declaration()}` : ""}}`;
    }
    if (kind < 0.9) return `@keyframes${gap() || " "}${pick(["k", "spin", '"spin"', "s\\70 in"])}{from${block(2)}}`;
    if (kind < 0.92) return `@property --x{syntax:${string()};inherits:false}`;
    if (kind < 0.94) return `@import ${chance(0.5) ? string() : url()};`;
    return pick([declaration(), "--x:{}", "-->", "<!--", ";", "@layer q;", pick(BREAKAGES)]);
  };
  const damage = (css: string) => {
    if (!chance(0.15) || css.length === 0) return css;
    const at = Math.floor(random() * css.length);
    return css.slice(0, at) + (chance(0.7) ? pick(BREAKAGES) : "") + css.slice(at + (chance(0.5) ? 1 : 0));
  };

  return Array.from({ length: count }, (_, index) => {
    const statements = Array.from({ length: 1 + Math.floor(random() * 3) }, () => statement());
    const declarations = Array.from({ length: 1 + Math.floor(random() * 3) }, declaration).join(";");
    return {
      name: `generated ${index} (seed ${seed})`,
      sheet: damage(statements.join(pick([" ", "", "\n"]))),
      style: damage(chance(0.15) ? `${pick(["x{}", "{}", "@media all{}"])}${declarations}` : declarations),
    };
  });
}
