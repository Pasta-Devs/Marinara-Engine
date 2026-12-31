// The introduction to AI roleplay (#11696): its cards, and the way through them
//
// Data and plain functions only: no React, no page, no store. Only whether the app runs on a phone's own core is read
// here, once. The component (AiIntroduction.tsx) takes a snapshot of the
// app and asks here what to show and whether a card's action is done. The words are an approved script, in
// en.json under `onboarding.introduction`; a name in bold is the app's own label, filled in from the control's own key.
import { RUNS_ON_PHONE } from "./build-flags";
import type { MariPose } from "./mari-work-animations";
import {
  FIRST_INTRODUCTION_CARD_ID,
  freshIntroduction,
  MAX_TRAIL,
  type IntroductionChoices,
  type IntroductionMade,
  type IntroductionState,
} from "./ai-introduction-state";

export type IntroductionPanel = "characters" | "personas" | "connections" | "chats";
/**
 * A screen "Take me there" can open: a panel, the browser of shared cards, or the editor or chat of what the person
 * made. All but the panels take a moment to open.
 */
export type IntroductionPlace = IntroductionPanel | "browser" | "character" | "persona" | "chat";

export function isIntroductionPanel(place: IntroductionPlace): place is IntroductionPanel {
  return place === "characters" || place === "personas" || place === "connections" || place === "chats";
}

/** What the cards look at. Taken from the stores, the query cache and the card's own field on the page. */
export interface IntroductionSnapshot {
  /** The panels on screen, in the sidebar or floating (`chats` is the chat list). */
  panels: readonly string[];
  /** The open window of `ui.store`'s modal. */
  modal: string | null;
  /** The browser of shared character cards is open. */
  cardBrowser: boolean;
  /** The open character or persona editor has changes that are not saved. */
  editorDirty: boolean;
  /** The saved connections, or undefined until the app has loaded them. */
  connections: readonly { id: string; account: string; ready: boolean }[] | undefined;
  /** The Connections panel has anything to list, for text or not. */
  anyAccount: boolean;
  /** How many characters there are to pick from, or undefined until a list of them is loaded. */
  characters: number | undefined;
  /** There are Conversations in the chat list already. */
  conversations: boolean;
  /** The open chat. */
  chat: IntroductionChat | null;
  /** The card's field has text in it. */
  typed: boolean;
  /** The window the card waits for (`IntroductionCard.sees`) is on screen. */
  seen: boolean;
  /** What the card needs failed to load (`IntroductionCard.fails`). */
  failed: boolean;
}

export interface IntroductionChat {
  id: string;
  mode: string | null;
  /** Its setup is still open. */
  settingUp: boolean;
  hasCharacter: boolean;
  hasPersona: boolean;
  /** The person has sent a message in it. */
  said: boolean;
  /** The reply is being written, or the app is still finding out whether it is. */
  answering: boolean;
  /** A reply came after the person's message. */
  answered: boolean;
}

/** A control of the app that a card points at. The first of a card's targets that is on screen gets the ring. */
export interface IntroductionTarget {
  /** Its selector. */
  at: string | ((state: IntroductionState) => string);
  /**
   * The app's own label for it (see `IntroductionCard.labels`), for a line under the card's text that names it: the
   * card's own control, when the text does not name it.
   */
  press?: string;
  /** The same for a control on the way there: the card's own is not on screen. */
  first?: string;
  /** On the way there, and nameless. */
  away?: boolean;
  /** Only while this holds. */
  when?: (snapshot: IntroductionSnapshot, state: IntroductionState) => boolean;
  /** Point at the window around it instead. */
  window?: boolean;
  /** Only stand beside it, without a ring: there is nothing to press. */
  quiet?: boolean;
}

export type IntroductionSection = "what" | "character" | "you" | "ai" | "chat" | "goodbye";

interface IntroductionChoice {
  textKey: string;
  choose: IntroductionChoices;
}

export interface IntroductionCard {
  /** Saved with the person's place, so it never changes. */
  id: string;
  section: IntroductionSection;
  /** `explain` has Next, `action` waits until it is done, `choice` offers buttons. */
  kind: "explain" | "action" | "choice";
  textKey: string | ((state: IntroductionState, snapshot: IntroductionSnapshot) => string);
  /**
   * The app's labels named in the text, by the name they have there: a catalog key, or the English text the app looks
   * up itself, so a name follows the language and any later rename.
   */
  labels?: Record<string, string> | ((snapshot: IntroductionSnapshot) => Record<string, string>);
  /** Mari, while the card points at nothing. */
  pose: MariPose;
  choices?: readonly IntroductionChoice[];
  /** Websites to visit. They open in the browser, and the card stays. */
  links?: readonly { name: string; address: string }[];
  targets?: readonly IntroductionTarget[];
  /** More controls to put the ring around, with the first target. */
  alsoRing?: readonly string[];
  /** The screen its control is on: what "Take me there" opens. */
  place?: IntroductionPlace;
  /** An explaining card about a screen opens it by itself, as the tour does. */
  opensPlace?: boolean;
  /** Selector of the field the person types in. Such a card has Next, once the field has text. */
  field?: string | ((state: IntroductionState) => string);
  /** Selector of a window only the page knows about. */
  sees?: string;
  /** Selector that is on screen when what the card needs could not load. */
  fails?: string;
  /** An action: whether it is done, or undefined while that is not known yet. */
  done?: (snapshot: IntroductionSnapshot, state: IntroductionState) => boolean | undefined;
  /** On the person's way at all, by the answers they gave. */
  when?: (state: IntroductionState, snapshot: IntroductionSnapshot) => boolean;
  /** Skipping a step that would have made this also skips the cards about it. */
  needs?: keyof IntroductionMade;
}

const LABELS = {
  characters: "Characters",
  personas: "Personas",
  connections: "Connections",
  chats: "Chats",
  library: "Library",
  add: "New",
  next: "onboarding.actions.next",
  save: "ui.noodle.noodlehome.save",
} as const;

/**
 * The page's row in the Library, or on a phone the row on the Library page; else the way there: the sidebar's Library
 * tab, or the top bar's Library button. The chat list is the sidebar's other tab.
 */
function toPanel(panel: IntroductionPanel, say: "press" | "first" = "first"): IntroductionTarget[] {
  // The buttons close a panel that is open.
  const when = (snapshot: IntroductionSnapshot) => !snapshot.panels.includes(panel);
  const rows: IntroductionTarget[] =
    panel === "chats"
      ? [{ at: '[data-tour="sidebar-toggle"]', [say]: LABELS.chats, when }]
      : [
          { at: `[data-tour="panel-${panel}"]`, [say]: LABELS[panel], when },
          { at: `[data-tour="library-row-${panel}"]`, [say]: LABELS[panel], when },
          { at: '[data-tour="library-switch"]', first: LABELS.library, when },
        ];
  return [...rows, { at: '[data-tour="panel-buttons"]', first: LABELS.library, when }];
}

/** The element with this id. The id comes from the saved place, which can be damaged, so it is escaped. */
const withId = (attribute: string, id: string | undefined) => `[${attribute}="${CSS.escape(String(id))}"]`;
/** In the open editor of the character or persona the person made. */
const inEditor = (made: "character" | "persona", selector: string) => (state: IntroductionState) =>
  `${withId("data-card-editor", state.made[made])} ${selector}`;
const prose = (field: string) => `[data-mari-field="${field}"] textarea`;
const DESCRIPTION = inEditor("character", prose("description"));
const PERSONALITY = inEditor("character", prose("personality"));
const GREETING = inEditor("character", prose("first_mes"));
const PERSONA_DESCRIPTION = inEditor("persona", prose("description"));

/** New opens a draft of the character or persona on its page; Save there makes it and opens its editor. */
const ADD_CHARACTER = '[data-tour="add-characters"]';
const CHARACTER_DRAFT = '[data-draft-kind="character"]';
const CREATE_CHARACTER = `${CHARACTER_DRAFT} .ov-savebtn`;
const ADD_PERSONA = '[data-tour="add-personas"]';
const CREATE_PERSONA = '[data-draft-kind="persona"] .ov-savebtn';
const DOWNLOAD_CHARACTERS = '[data-tour="download-characters"]';
const DOWNLOAD_LABEL = "ui.overhaul.text.browseOnline";

const noCharacterYet = (_snapshot: IntroductionSnapshot, state: IntroductionState) => !state.made.character;
const noPersonaYet = (_snapshot: IntroductionSnapshot, state: IntroductionState) => !state.made.persona;

/** The way to a field of the person's character: the window that creates it, then its row in the panel. */
const toCharacterEditor: IntroductionTarget[] = [
  { at: CREATE_CHARACTER, first: LABELS.save, when: noCharacterYet },
  { at: ADD_CHARACTER, first: LABELS.add, when: noCharacterYet },
  { at: (state) => withId("data-card-library-card", state.made.character), away: true },
  ...toPanel("characters"),
];
const toPersonaEditor: IntroductionTarget[] = [
  { at: '[data-tour="persona-name"]:placeholder-shown', when: noPersonaYet },
  { at: CREATE_PERSONA, press: LABELS.save, when: noPersonaYet },
  { at: ADD_PERSONA, first: LABELS.add, when: noPersonaYet },
  ...toPanel("personas"),
];
const toCardBrowser: IntroductionTarget[] = [
  { at: DOWNLOAD_CHARACTERS, first: DOWNLOAD_LABEL },
  ...toPanel("characters"),
];
const saveOf = (made: "character" | "persona"): IntroductionTarget => ({
  at: inEditor(made, ".ov-savebtn"),
  press: LABELS.save,
});

const HORDE = '[data-add-connection-service="aihorde"]';
const CONNECT = "[data-add-connection-connect]";
const CONNECT_LABEL = "connections.add.connect";
const CONNECTION_DONE: IntroductionTarget = { at: "[data-add-connection-done]", press: "connections.add.done" };
const ADD_CONNECTION = "[data-ov-add-account]";
const addConnectionLabels = { connections: LABELS.connections, add: LABELS.add };
const toConnectionWindow: IntroductionTarget[] = [{ at: ADD_CONNECTION, first: LABELS.add }, ...toPanel("connections")];

/** The chat was left: open it again. Its setup was closed: make another. */
const toChat = (setup: boolean): IntroductionTarget[] => [
  {
    at: (state) => `${withId("data-chat-id", state.made.chat)}:not(textarea)`,
    away: true,
    when: (snapshot, state) => !setup || snapshot.chat?.id !== state.made.chat,
  },
  { at: '[data-tour="new-chat-empty"]', first: "navigation.chatSidebar.new.conversation" },
  { at: '[data-tour="new-chat"]', first: LABELS.add },
  ...toPanel("chats"),
];

const wrote = (state: IntroductionState) => state.choices.character === "write";
const picks = (state: IntroductionState) => state.choices.character === "pick";
const personaMade = (state: IntroductionState) => state.choices.persona === "make";

/** A chat can be answered: there is a connection with a model. Before the list is loaded, by what the person chose. */
export function isConnected(state: IntroductionState, snapshot: IntroductionSnapshot): boolean {
  if (snapshot.connections) return snapshot.connections.some((connection) => connection.ready);
  return state.choices.connection !== "none";
}

function madeConnection(snapshot: IntroductionSnapshot, state: IntroductionState) {
  const made = snapshot.connections?.find((connection) => connection.id === state.made.connection);
  if (!made) return null;
  return { ...made, ready: snapshot.connections!.some((row) => row.account === made.account && row.ready) };
}

/** The chat the cards made, if it is still the open one. */
function madeChat(snapshot: IntroductionSnapshot, state: IntroductionState): IntroductionChat | null {
  return snapshot.chat && snapshot.chat.id === state.made.chat ? snapshot.chat : null;
}

/** What was said in a chat, its oldest message first. A greeting before the person's own message is not a reply to it. */
export function readTalk(messages: readonly { role: string }[]): Pick<IntroductionChat, "said" | "answered"> {
  const first = messages.findIndex(({ role }) => role === "user");
  return { said: first >= 0, answered: first >= 0 && messages.slice(first).some(({ role }) => role === "assistant") };
}

/** Their first message waits for its reply. */
function replyComing(snapshot: IntroductionSnapshot, state: IntroductionState): boolean {
  const chat = madeChat(snapshot, state);
  return !!chat?.said && !chat.answered && chat.answering;
}

/** Their first message got no reply, and none is on its way. */
function replyFailed(snapshot: IntroductionSnapshot, state: IntroductionState): boolean {
  const chat = madeChat(snapshot, state);
  return !!chat?.said && !chat.answered && !chat.answering;
}

/** Where the person writes in the chat they made. */
const composer = (state: IntroductionState) =>
  `textarea[data-chat-composer="true"]${withId("data-chat-id", state.made.chat)}`;

/**
 * Where people share their characters. Each address shows characters to anyone and lets them download a card without an
 * account.
 */
const CARD_WEBSITES = [
  { name: "Character Tavern", address: "https://character-tavern.com/search/cards" },
  { name: "AI Character Cards", address: "https://aicharactercards.com/" },
];

/**
 * A phone's own core has no browser of shared cards. There, whoever does not write a character downloads a card from a
 * website and imports the file: these two cards stand in for the browser's.
 */
const WEBSITES_CARD: IntroductionCard = {
  id: "pick-websites",
  section: "character",
  kind: "explain",
  when: picks,
  textKey: "onboarding.introduction.cards.pickWebsites",
  labels: { next: LABELS.next },
  pose: "explaining",
  links: CARD_WEBSITES,
};
const FILE_CARD: IntroductionCard = {
  id: "pick-file",
  section: "character",
  kind: "action",
  when: picks,
  textKey: "onboarding.introduction.cards.pickFile",
  labels: { importExport: "ui.librarytoolbar.importExport", import: "ui.librarytoolbar.import" },
  pose: "explaining",
  place: "characters",
  targets: [
    // What the window asks about a file comes above the place for files, where the person is not looking.
    { at: '[data-tour="import-question"]' },
    { at: '[data-tour="character-files"]' },
    { at: '[data-tour="import-choice"]' },
    { at: '[data-tour="import-characters"]' },
    ...toPanel("characters"),
  ],
  // A window that stays open has something to say about the file.
  done: (snapshot, state) => !!state.made.character && snapshot.modal !== "import-character",
};

const ALL_CARDS: readonly IntroductionCard[] = [
  // What this is
  {
    id: FIRST_INTRODUCTION_CARD_ID,
    section: "what",
    kind: "explain",
    textKey: "onboarding.introduction.cards.whatIsIt",
    pose: "explaining",
  },
  {
    id: "anyone",
    section: "what",
    kind: "explain",
    textKey: "onboarding.introduction.cards.anyone",
    pose: "greet",
  },
  {
    id: "three-things",
    section: "what",
    kind: "explain",
    textKey: "onboarding.introduction.cards.threeThings",
    pose: "explaining",
  },

  // Your first character
  {
    id: "character-choice",
    section: "character",
    kind: "choice",
    textKey: "onboarding.introduction.cards.characterChoice",
    pose: "thinking",
    choices: [
      { textKey: "onboarding.introduction.choices.write", choose: { character: "write" } },
      { textKey: "onboarding.introduction.choices.pick", choose: { character: "pick" } },
    ],
  },
  {
    id: "write-open",
    section: "character",
    kind: "action",
    when: wrote,
    textKey: "onboarding.introduction.cards.writeOpen",
    pose: "explaining",
    targets: toPanel("characters", "press"),
    done: (snapshot) => snapshot.panels.includes("characters"),
  },
  {
    id: "write-create",
    section: "character",
    kind: "action",
    when: wrote,
    textKey: "onboarding.introduction.cards.writeCreate",
    labels: { create: LABELS.add },
    pose: "explaining",
    place: "characters",
    targets: [{ at: ADD_CHARACTER }, ...toPanel("characters")],
    done: (snapshot, state) => snapshot.modal === "create-character" || !!state.made.character,
  },
  {
    id: "write-card",
    section: "character",
    kind: "explain",
    when: wrote,
    needs: "character",
    textKey: "onboarding.introduction.cards.writeCard",
    pose: "explaining",
    targets: [{ at: `${CHARACTER_DRAFT} [data-draft-fields]` }],
  },
  {
    id: "write-name",
    section: "character",
    kind: "action",
    when: wrote,
    needs: "character",
    textKey: "onboarding.introduction.cards.writeName",
    pose: "explaining",
    place: "characters",
    field: '[data-tour="character-name"]',
    targets: [
      { at: CREATE_CHARACTER, press: LABELS.save, when: (snapshot) => snapshot.typed },
      { at: '[data-tour="character-name"]' },
      { at: ADD_CHARACTER, first: LABELS.add },
      ...toPanel("characters"),
    ],
    done: (_snapshot, state) => !!state.made.character,
  },
  {
    id: "write-description",
    section: "character",
    kind: "action",
    when: wrote,
    needs: "character",
    textKey: "onboarding.introduction.cards.writeDescription",
    pose: "explaining",
    place: "character",
    field: DESCRIPTION,
    targets: [{ at: DESCRIPTION }, ...toCharacterEditor],
  },
  {
    id: "write-personality",
    section: "character",
    kind: "action",
    when: wrote,
    needs: "character",
    textKey: "onboarding.introduction.cards.writePersonality",
    pose: "explaining",
    place: "character",
    field: PERSONALITY,
    targets: [
      { at: PERSONALITY },
      // The editor starts with the fields most cards use; the others are added.
      { at: inEditor("character", '[data-add-field="personality"]'), press: "Personality" },
      ...toCharacterEditor,
    ],
  },
  {
    id: "write-greeting",
    section: "character",
    kind: "action",
    when: wrote,
    needs: "character",
    textKey: "onboarding.introduction.cards.writeGreeting",
    labels: { roleplay: "settings.modes.roleplay" },
    pose: "greet",
    place: "character",
    field: GREETING,
    targets: [{ at: GREETING }, ...toCharacterEditor],
  },
  {
    id: "write-save",
    section: "character",
    kind: "action",
    when: wrote,
    needs: "character",
    textKey: "onboarding.introduction.cards.writeSave",
    pose: "wave",
    place: "character",
    targets: [saveOf("character"), ...toCharacterEditor],
    done: (snapshot, state) => !!state.made.character && !snapshot.editorDirty,
  },
  {
    id: "pick-open",
    section: "character",
    kind: "action",
    when: picks,
    textKey: "onboarding.introduction.cards.pickOpen",
    labels: { browse: DOWNLOAD_LABEL },
    pose: "explaining",
    place: "characters",
    targets: [{ at: DOWNLOAD_CHARACTERS }, ...toPanel("characters")],
    done: (snapshot) => snapshot.cardBrowser,
  },
  {
    id: "pick-search",
    section: "character",
    kind: "explain",
    when: picks,
    needs: "character",
    textKey: "onboarding.introduction.cards.pickSearch",
    pose: "explaining",
    place: "browser",
    fails: '[data-tour="card-browser-error"]',
    targets: [{ at: '[data-tour="card-search"]' }, ...toCardBrowser],
  },
  {
    id: "pick-import",
    section: "character",
    kind: "action",
    when: picks,
    needs: "character",
    textKey: "onboarding.introduction.cards.pickImport",
    labels: { import: "ui.chat.chatbranchselector.import" },
    pose: "explaining",
    place: "browser",
    fails: '[data-tour="card-browser-error"]',
    sees: '[data-component="BotBrowserImportDialog"]',
    targets: [{ at: '[data-tour="card-import"]' }, { at: '[data-tour="card-results"]' }, ...toCardBrowser],
    done: (snapshot, state) => snapshot.seen || !!state.made.character,
  },
  {
    id: "pick-as-character",
    section: "character",
    kind: "action",
    when: picks,
    needs: "character",
    textKey: "onboarding.introduction.cards.pickAsCharacter",
    labels: { asCharacter: "ui.botBrowser.importDialog.importAsCharacter" },
    pose: "explaining",
    place: "browser",
    targets: [
      { at: '[data-import-target="character"]' },
      // A card that brings a lorebook, or one that is here already, has a question of its own next.
      { at: '[data-component="BotBrowserImportDialog"]', window: true },
      { at: '[data-tour="card-import"]', first: "ui.chat.chatbranchselector.import" },
      { at: '[data-tour="card-results"]', away: true },
      ...toCardBrowser,
    ],
    done: (_snapshot, state) => !!state.made.character,
  },
  {
    id: "pick-done",
    section: "character",
    kind: "explain",
    when: picks,
    needs: "character",
    textKey: "onboarding.introduction.cards.pickDone",
    labels: { characters: LABELS.characters },
    pose: "wave",
    place: "characters",
    opensPlace: true,
    targets: [{ at: (state) => withId("data-card-library-card", state.made.character) }],
  },

  // You
  {
    id: "persona-choice",
    section: "you",
    kind: "choice",
    textKey: "onboarding.introduction.cards.personaChoice",
    pose: "thinking",
    choices: [
      { textKey: "onboarding.introduction.choices.makePersona", choose: { persona: "make" } },
      { textKey: "onboarding.introduction.choices.skipPersona", choose: { persona: "none" } },
    ],
  },
  {
    id: "persona-create",
    section: "you",
    kind: "action",
    when: personaMade,
    textKey: "onboarding.introduction.cards.personaCreate",
    labels: { personas: LABELS.personas, create: LABELS.add },
    pose: "explaining",
    place: "personas",
    targets: [{ at: ADD_PERSONA }, ...toPanel("personas")],
    done: (snapshot, state) => snapshot.modal === "create-persona" || !!state.made.persona,
  },
  {
    id: "persona-describe",
    section: "you",
    kind: "action",
    when: personaMade,
    needs: "persona",
    textKey: "onboarding.introduction.cards.personaDescribe",
    pose: "explaining",
    place: "persona",
    field: PERSONA_DESCRIPTION,
    targets: [{ at: PERSONA_DESCRIPTION }, ...toPersonaEditor],
  },
  {
    id: "persona-save",
    section: "you",
    kind: "action",
    when: personaMade,
    needs: "persona",
    textKey: "onboarding.introduction.cards.personaSave",
    pose: "wave",
    place: "persona",
    targets: [saveOf("persona"), ...toPersonaEditor],
    done: (snapshot, state) => !!state.made.persona && !snapshot.editorDirty,
  },

  // The AI
  {
    id: "ai",
    section: "ai",
    kind: "explain",
    textKey: "onboarding.introduction.cards.ai",
    pose: "explaining",
  },
  {
    id: "ai-choice",
    section: "ai",
    kind: "choice",
    textKey: "onboarding.introduction.cards.aiChoice",
    pose: "thinking",
    choices: [
      { textKey: "onboarding.introduction.choices.free", choose: { connection: "free" } },
      { textKey: "onboarding.introduction.choices.key", choose: { connection: "key" } },
      { textKey: "onboarding.introduction.choices.noConnection", choose: { connection: "none" } },
    ],
  },
  {
    id: "free-account",
    section: "ai",
    kind: "action",
    when: (state) => state.choices.connection === "free",
    textKey: "onboarding.introduction.cards.freeAccount",
    labels: { ...addConnectionLabels, horde: "AI Horde" },
    pose: "explaining",
    place: "connections",
    sees: '[data-add-connection-step="2"][data-add-connection-for="aihorde"]',
    targets: [{ at: HORDE }, { at: ADD_CONNECTION }, ...toPanel("connections")],
    done: (snapshot, state) => snapshot.seen || madeConnection(snapshot, state) !== null,
  },
  {
    id: "free-save",
    section: "ai",
    kind: "action",
    when: (state) => state.choices.connection === "free",
    needs: "connection",
    textKey: "onboarding.introduction.cards.freeSave",
    pose: "greet",
    place: "connections",
    targets: [
      CONNECTION_DONE,
      { at: CONNECT, press: CONNECT_LABEL },
      { at: HORDE, first: "AI Horde" },
      ...toConnectionWindow,
    ],
    done: (snapshot, state) =>
      snapshot.connections && snapshot.modal !== "create-connection" && madeConnection(snapshot, state) !== null,
  },
  {
    id: "key-account",
    section: "ai",
    kind: "action",
    when: (state) => state.choices.connection === "key",
    textKey: "onboarding.introduction.cards.keyAccount",
    labels: addConnectionLabels,
    pose: "explaining",
    place: "connections",
    // The service is saved and its models are listed.
    sees: '[data-add-connection-step="3"]',
    field: "#add-connection-key",
    targets: [
      { at: CONNECT, press: CONNECT_LABEL, when: (snapshot) => snapshot.typed },
      { at: "#add-connection-key" },
      { at: CONNECT, press: CONNECT_LABEL },
      { at: "[data-add-connection-step]", window: true },
      { at: ADD_CONNECTION },
      ...toPanel("connections"),
    ],
    done: (snapshot, state) => snapshot.seen || madeConnection(snapshot, state)?.ready === true,
  },
  {
    id: "key-model",
    section: "ai",
    kind: "action",
    when: (state) => state.choices.connection === "key",
    needs: "connection",
    textKey: "onboarding.introduction.cards.keyModel",
    pose: "thinking",
    place: "connections",
    targets: [
      // Off until a model is picked, in a window that lists them.
      { ...CONNECTION_DONE, at: "[data-add-connection-done]:not([disabled])" },
      { at: '[data-add-connection-step="3"]', window: true },
      { at: CONNECT, first: CONNECT_LABEL },
      ...toConnectionWindow,
    ],
    // The model the window found by itself.
    alsoRing: ["[data-add-connection-use]"],
    done: (snapshot, state) =>
      snapshot.connections && snapshot.modal !== "create-connection" && madeConnection(snapshot, state)?.ready === true,
  },
  {
    id: "no-connection",
    section: "ai",
    kind: "explain",
    when: (state) => state.choices.connection === "none",
    textKey: "onboarding.introduction.cards.noConnection",
    labels: { connections: LABELS.connections },
    pose: "greet",
  },

  // Your first chat
  {
    id: "chat-kinds",
    section: "chat",
    kind: "explain",
    textKey: "onboarding.introduction.cards.chatKinds",
    labels: {
      conversation: "settings.modes.conversation",
      roleplay: "settings.modes.roleplay",
      game: "settings.modes.game",
    },
    pose: "explaining",
    place: "chats",
    opensPlace: true,
    targets: [{ at: '[data-tour="chat-mode-conversation"]' }],
    alsoRing: ['[data-tour="chat-mode-roleplay"]', '[data-tour="chat-mode-game"]'],
  },
  {
    id: "chat-new",
    section: "chat",
    kind: "action",
    textKey: "onboarding.introduction.cards.chatNew",
    // The button with this name is in the empty list. With chats there, the short one above them is left.
    labels: (snapshot) => ({
      newChat: snapshot.conversations ? LABELS.add : "navigation.chatSidebar.new.conversation",
    }),
    pose: "explaining",
    place: "chats",
    targets: [{ at: '[data-tour="new-chat-empty"]' }, { at: '[data-tour="new-chat"]' }, ...toPanel("chats")],
    done: (snapshot) => snapshot.chat !== null && snapshot.chat.settingUp && snapshot.chat.mode === "conversation",
  },
  {
    id: "chat-pick",
    section: "chat",
    kind: "action",
    needs: "chat",
    textKey: (state, snapshot) => {
      if (snapshot.characters === 0) return "onboarding.introduction.cards.chatPickNobody";
      // A persona of their own is often picked for the chat already.
      return state.made.persona && !snapshot.chat?.hasPersona
        ? "onboarding.introduction.cards.chatPickBoth"
        : "onboarding.introduction.cards.chatPick";
    },
    pose: "thinking",
    place: "chat",
    targets: [
      { at: "[data-pick-row]", window: true },
      {
        at: '[data-tour="chat-setup-characters"] button[aria-haspopup="dialog"]',
        when: (snapshot) => !snapshot.chat?.hasCharacter,
      },
      {
        at: '[data-tour="chat-setup-persona"] button[aria-haspopup="dialog"]',
        when: (snapshot, state) => !!state.made.persona && !snapshot.chat?.hasPersona,
      },
      { at: '[data-tour="chat-setup-next"]', first: LABELS.next },
      ...toChat(true),
    ],
    done: (snapshot, state) => {
      const chat = madeChat(snapshot, state);
      return !!chat?.hasCharacter && (!state.made.persona || chat.hasPersona);
    },
  },
  {
    id: "chat-create",
    section: "chat",
    kind: "action",
    needs: "chat",
    textKey: "onboarding.introduction.cards.chatCreate",
    labels: { start: "chat.setupPage.start" },
    pose: "explaining",
    place: "chat",
    targets: [
      // The list of characters stays open for a second pick, and on a phone it covers Start.
      { at: '[data-tour="character-select-done"]', first: "ui.characterselect.done" },
      { at: '[data-tour="chat-setup-start"]' },
      { at: '[data-tour="chat-setup-next"]', first: LABELS.next },
      ...toChat(true),
    ],
    done: (snapshot, state) => {
      const chat = madeChat(snapshot, state);
      return chat !== null && !chat.settingUp;
    },
  },
  {
    id: "chat-hello",
    section: "chat",
    kind: "action",
    needs: "chat",
    when: isConnected,
    textKey: (state, snapshot) => {
      if (replyFailed(snapshot, state)) return "onboarding.introduction.cards.chatFailed";
      return replyComing(snapshot, state)
        ? "onboarding.introduction.cards.chatWaiting"
        : "onboarding.introduction.cards.chatHello";
    },
    pose: "wave",
    place: "chat",
    targets: [
      {
        at: '[data-tour="failed-reply-retry"]',
        press: "ui.chat.conversationmessage.retryFailedReply",
        when: replyFailed,
      },
      // After a restart of the app the message no longer says that it failed: the empty composer asks again.
      { at: '[data-tour="chat-retry"]', press: "chat.input.retryGeneration", when: replyFailed },
      { at: composer, quiet: true, when: replyComing },
      { at: composer },
      // Chat Settings opens with a new chat, and on a phone covers it.
      { at: '[data-window-control="close"]', first: "ui.chat.chatsettingsdrawer.closeChatSettings" },
      ...toChat(false),
    ],
    done: (snapshot, state) => madeChat(snapshot, state)?.answered === true,
  },
  {
    id: "chat-answers",
    section: "chat",
    kind: "explain",
    when: (state, snapshot) => madeChat(snapshot, state)?.answered === true,
    textKey: "onboarding.introduction.cards.chatAnswers",
    pose: "greet",
    // The reply stays in view.
    targets: [{ at: composer, quiet: true }],
  },
  {
    id: "chat-memory",
    section: "chat",
    kind: "explain",
    textKey: "onboarding.introduction.cards.chatMemory",
    pose: "thinking",
  },

  // Goodbye
  {
    id: "agents",
    section: "goodbye",
    kind: "explain",
    textKey: "onboarding.introduction.cards.agents",
    pose: "explaining",
  },
  {
    id: "goodbye",
    section: "goodbye",
    kind: "explain",
    textKey: (state, snapshot) =>
      isConnected(state, snapshot)
        ? "onboarding.introduction.cards.goodbye"
        : "onboarding.introduction.cards.goodbyeNoConnection",
    labels: { home: "navigation.topbar.home" },
    pose: "wave",
  },
];

export const INTRODUCTION_CARDS = RUNS_ON_PHONE
  ? ALL_CARDS.flatMap((card) =>
      card.id === "pick-open" ? [WEBSITES_CARD, FILE_CARD] : card.place === "browser" ? [] : [card],
    )
  : ALL_CARDS;

const FIRST_CARD = INTRODUCTION_CARDS[0]!;
const CARDS_BY_ID = new Map(INTRODUCTION_CARDS.map((card) => [card.id, card]));
if (RUNS_ON_PHONE) {
  // A place saved at the browser of shared cards, which phones had once and a computer has, goes on at the websites.
  for (const { id, place } of ALL_CARDS) {
    if (id === "pick-open" || place === "browser") CARDS_BY_ID.set(id, WEBSITES_CARD);
  }
}

/** The card on screen. A card this version does not know (a damaged place) is the first one. */
export function introductionCard(state: IntroductionState): IntroductionCard {
  return CARDS_BY_ID.get(state.card ?? "") ?? FIRST_CARD;
}

function isOnPath(card: IntroductionCard, state: IntroductionState, snapshot: IntroductionSnapshot): boolean {
  return card.when?.(state, snapshot) ?? true;
}

/** Shows `card`, remembering the way back from it. */
function goTo(state: IntroductionState, card: IntroductionCard): IntroductionState {
  const from = introductionCard(state).id;
  return { ...state, card: card.id, trail: [...state.trail, from].slice(-MAX_TRAIL) };
}

/** Next, and what a done action does by itself. After the last card, the introduction is done. */
export function nextCard(state: IntroductionState, snapshot: IntroductionSnapshot): IntroductionState {
  const index = INTRODUCTION_CARDS.indexOf(introductionCard(state));
  const next = INTRODUCTION_CARDS.slice(index + 1).find((card) => isOnPath(card, state, snapshot));
  return next ? goTo(state, next) : freshIntroduction("done");
}

/**
 * Skip this step: like Next, but past the cards about what was not made. Someone who skips the connection is told that
 * nobody can answer until there is one.
 */
export function skipCard(state: IntroductionState, snapshot: IntroductionSnapshot): IntroductionState {
  const current = introductionCard(state);
  // No answer, also when an earlier one is being taken back.
  if (current.id === "character-choice") state = { ...state, choices: { ...state.choices, character: undefined } };
  const next = INTRODUCTION_CARDS.slice(INTRODUCTION_CARDS.indexOf(current) + 1).find(
    (card) => isOnPath(card, state, snapshot) && (!card.needs || !!state.made[card.needs]),
  );
  if (current.section === "ai" && next?.section !== "ai" && snapshot.connections && !isConnected(state, snapshot)) {
    return goTo(state, CARDS_BY_ID.get("no-connection")!);
  }
  return next ? goTo(state, next) : freshIntroduction("done");
}

/** The card before, on the person's own way. Nothing they made changes. */
export function previousCard(state: IntroductionState, snapshot: IntroductionSnapshot): IntroductionState {
  // Not to the card on screen, a card of a way they have left, or one this version does not know.
  const current = introductionCard(state);
  const last = state.trail.findLastIndex((id) => {
    const card = CARDS_BY_ID.get(id);
    return !!card && card !== current && isOnPath(card, state, snapshot);
  });
  if (last >= 0) return { ...state, card: state.trail[last]!, trail: state.trail.slice(0, last) };
  // The way was damaged: the card before in the script.
  const index = INTRODUCTION_CARDS.indexOf(current);
  const before = INTRODUCTION_CARDS.slice(0, index).findLast((card) => isOnPath(card, state, snapshot));
  return before ? { ...state, card: before.id, trail: [] } : state;
}

export function canGoBack(state: IntroductionState): boolean {
  return introductionCard(state) !== FIRST_CARD;
}

export function chooseInIntroduction(
  state: IntroductionState,
  choose: IntroductionChoices,
  snapshot: IntroductionSnapshot,
): IntroductionState {
  const made = { ...state.made };
  // Another way to a character or a connection makes another one: the cards wait for it.
  for (const key of ["character", "persona", "connection"] as const) {
    if (key in choose && choose[key] !== state.choices[key]) made[key] = undefined;
  }
  return nextCard({ ...state, choices: { ...state.choices, ...choose }, made }, snapshot);
}

/** From a chat with nobody to pick, or a shared-card browser that cannot load, to making a character after all. */
export function goToCharacterCards(state: IntroductionState, choice?: "write"): IntroductionState {
  const target = CARDS_BY_ID.get(choice ? "write-open" : "character-choice")!;
  return goTo(choice ? { ...state, choices: { ...state.choices, character: choice } } : state, target);
}

/** What the app shows of the person's own things that the state does not have yet: the chat they are setting up. */
export function noteFromSnapshot(state: IntroductionState, snapshot: IntroductionSnapshot): IntroductionState {
  const { chat } = snapshot;
  const isNew = introductionCard(state).section === "chat" && chat?.settingUp && chat.mode === "conversation";
  return isNew && state.made.chat !== chat.id ? { ...state, made: { ...state.made, chat: chat.id } } : state;
}

/**
 * Whether a card's action is done. `undefined` while the app has not loaded what says so, and for a card that only the
 * person can end.
 */
export function isCardDone(state: IntroductionState, snapshot: IntroductionSnapshot): boolean | undefined {
  return introductionCard(state).done?.(snapshot, state);
}

/** Whether Next is there, and works. A done action has it: a card is never skipped unseen. */
export function nextButton(state: IntroductionState, snapshot: IntroductionSnapshot): "none" | "waits" | "ready" {
  const card = introductionCard(state);
  if (card.kind === "choice") return "none";
  if (card.kind === "explain" || isCardDone(state, snapshot)) return "ready";
  // Typing is never seen done, so the person says so. A key is: the service answers to it.
  if (!card.field || card.sees) return "none";
  return snapshot.typed ? "ready" : "waits";
}
