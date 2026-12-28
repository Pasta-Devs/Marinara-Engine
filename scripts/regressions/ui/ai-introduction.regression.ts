import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runNamedCases } from "../fixtures/named-cases.js";
import {
  canGoBack,
  chooseInIntroduction,
  goToCharacterCards,
  introductionCard,
  INTRODUCTION_CARDS,
  isCardDone,
  nextButton,
  nextCard,
  noteFromSnapshot,
  previousCard,
  readTalk,
  skipCard,
  type IntroductionSnapshot,
} from "../../../packages/client/src/lib/ai-introduction-cards.js";
import { placeIntroductionCard } from "../../../packages/client/src/lib/ai-introduction-placement.js";
import {
  freshIntroduction,
  introductionMakesChat,
  isIntroductionOpen,
  isNewInstall,
  MAX_TRAIL,
  readIntroduction,
  withMadeInIntroduction,
  type IntroductionChoices,
  type IntroductionState,
} from "../../../packages/client/src/lib/ai-introduction-state.js";

// The introduction to AI roleplay (#11696): the way through its cards, going on from a saved place, and who is asked.

const EMPTY: IntroductionSnapshot = {
  panels: [],
  modal: null,
  cardBrowser: false,
  editorDirty: false,
  connections: [],
  anyAccount: false,
  characters: 0,
  conversations: false,
  chat: null,
  typed: false,
  seen: false,
  failed: false,
};

/** An app that does what the card on screen asks for, as the person would. */
class App {
  state: IntroductionState = freshIntroduction("running");
  app: IntroductionSnapshot = { ...EMPTY };
  visited: string[] = [];

  get card() {
    return introductionCard(this.state).id;
  }

  private make(key: "character" | "persona" | "connection", id: string) {
    this.state = withMadeInIntroduction(this.state, key, id)!;
  }

  private act() {
    const { app } = this;
    const chat = {
      id: "chat",
      mode: "conversation",
      settingUp: true,
      hasCharacter: false,
      hasPersona: false,
      said: false,
      answering: false,
      answered: false,
    };
    const actions: Record<string, () => void> = {
      "write-open": () => (app.panels = ["characters"]),
      "write-create": () => (app.modal = "create-character"),
      "write-name": () => {
        app.modal = null;
        app.characters = 1;
        this.make("character", "mari");
      },
      "write-save": () => (app.editorDirty = false),
      "pick-open": () => (app.cardBrowser = true),
      "pick-import": () => (app.seen = true),
      "pick-as-character": () => {
        app.characters = 1;
        this.make("character", "shared");
      },
      "persona-create": () => (app.modal = "create-persona"),
      "persona-save": () => (app.editorDirty = false),
      "free-account": () => {
        app.modal = "create-connection";
        app.seen = true;
      },
      "free-save": () => {
        this.make("connection", "horde");
        app.modal = null;
        app.connections = [{ id: "horde", account: "a", ready: true }];
      },
      "key-account": () => {
        app.modal = "create-connection";
        this.make("connection", "row");
        app.connections = [{ id: "row", account: "a", ready: false }];
        app.seen = true;
      },
      "key-model": () => {
        app.modal = null;
        // The model is a row of its own, beside the one that was made with the key.
        app.connections = [
          { id: "row", account: "a", ready: false },
          { id: "model", account: "a", ready: true },
        ];
      },
      "chat-new": () => (app.chat = chat),
      "chat-pick": () => (app.chat = { ...app.chat!, hasCharacter: true, hasPersona: true }),
      "chat-create": () => (app.chat = { ...app.chat!, settingUp: false }),
      "chat-hello": () => (app.chat = { ...app.chat!, said: true, answered: true }),
    };
    const action = actions[this.card];
    assert.ok(action, `${this.card} asks for something this test can do`);
    action();
    app.chat = app.chat && { ...app.chat };
    this.state = noteFromSnapshot(this.state, app);
  }

  /** One card on, the way a person gets on: Next, an answer, or doing what the card asks for. */
  step(answers: IntroductionChoices) {
    const card = introductionCard(this.state);
    this.visited.push(card.id);
    this.app = { ...this.app, typed: false, seen: false };
    if (card.kind === "choice") {
      assert.equal(nextButton(this.state, this.app), "none", `${card.id} is answered, not passed`);
      const choice = card.choices!.find(({ choose }) =>
        Object.entries(choose).every(([key, value]) => answers[key as keyof IntroductionChoices] === value),
      );
      assert.ok(choice, `${card.id} offers the answer`);
      this.state = chooseInIntroduction(this.state, choice.choose, this.app);
      return;
    }
    if (card.kind === "action" && card.field && !card.done) {
      assert.equal(nextButton(this.state, this.app), "waits", `${card.id} waits for text`);
      this.app.typed = true;
      this.app.editorDirty = true;
      if (card.id === "persona-describe") {
        this.app.modal = null;
        this.make("persona", "me");
      }
    } else if (card.kind === "action") {
      assert.equal(isCardDone(this.state, this.app) ?? false, false, `${card.id} is not done before it is`);
      assert.notEqual(nextButton(this.state, this.app), "ready", `${card.id} has no Next before it is done`);
      this.act();
      assert.equal(isCardDone(this.state, this.app), true, `${card.id} sees that it is done`);
    }
    assert.equal(nextButton(this.state, this.app), "ready", `${card.id} can be passed`);
    this.state = nextCard(this.state, this.app);
  }

  play(answers: IntroductionChoices, until?: string) {
    while (this.state.status === "running" && this.card !== until) {
      assert.ok(this.visited.length < 60, `the way ends: ${this.visited.join(" ")}`);
      this.step(answers);
    }
    return this;
  }
}

const WRITE = ["write-open", "write-create", "write-card", "write-name", "write-description", "write-personality"];
const WRITE_ALL = [...WRITE, "write-greeting", "write-save"];
const PICK = ["pick-open", "pick-search", "pick-import", "pick-as-character", "pick-done"];
const PERSONA = ["persona-create", "persona-describe", "persona-save"];
const CONNECTION = { free: ["free-account", "free-save"], key: ["key-account", "key-model"], none: ["no-connection"] };

await runNamedCases([
  {
    name: "every path reaches the goodbye, through the cards of the answers given, and Back returns the same way",
    run: () => {
      // Every path reaches the goodbye, through the cards of the answers given and no others.
      for (const character of ["write", "pick"] as const) {
        for (const persona of ["make", "none"] as const) {
          for (const connection of ["free", "key", "none"] as const) {
            const walk = new App().play({ character, persona, connection }, "goodbye");
            const goodbye = introductionCard(walk.state).textKey;
            const text = typeof goodbye === "function" ? goodbye(walk.state, walk.app) : goodbye;
            assert.deepEqual(
              walk.visited,
              [
                "what-is-it",
                "anyone",
                "three-things",
                "character-choice",
                ...(character === "write" ? WRITE_ALL : PICK),
                "persona-choice",
                ...(persona === "make" ? PERSONA : []),
                "ai",
                "ai-choice",
                ...CONNECTION[connection],
                "chat-kinds",
                "chat-new",
                "chat-pick",
                "chat-create",
                ...(connection === "none" ? [] : ["chat-hello", "chat-answers"]),
                "chat-memory",
                "agents",
              ],
              `${character}, ${persona}, ${connection}`,
            );
            assert.equal(
              text,
              `onboarding.introduction.cards.goodbye${connection === "none" ? "NoConnection" : ""}`,
              "the goodbye says what is still missing",
            );
            walk.step({});
            assert.deepEqual(
              walk.state,
              freshIntroduction("done"),
              "Done ends it, and it can be played again from the start",
            );

            // Back goes the same way in reverse, and forgets nothing the person made.
            const end = new App().play({ character, persona, connection }, "goodbye");
            const before = [...end.visited].reverse();
            const { made, choices } = end.state;
            for (const card of before) {
              end.state = previousCard(end.state, end.app);
              assert.equal(end.card, card, "Back goes to the card before, on the person's own way");
            }
            assert.deepEqual({ made: end.state.made, choices: end.state.choices }, { made, choices });
            assert.equal(canGoBack(end.state), false, "the first card has nothing before it");
            assert.equal(previousCard(end.state, end.app).card, "what-is-it");
          }
        }
      }
    },
  },
  {
    name: "every card can be gone on from after leaving",
    run: () => {
      // Every card can be gone on from: after leaving, or a restart of the app, it is the same card with the same answers.
      const everyWay = [
        new App().play({ character: "write", persona: "make", connection: "free" }, "goodbye"),
        new App().play({ character: "pick", persona: "none", connection: "key" }, "goodbye"),
        new App().play({ character: "pick", persona: "none", connection: "none" }, "goodbye"),
      ];
      assert.deepEqual(
        [...new Set([...everyWay.flatMap((walk) => walk.visited), "goodbye"])].sort(),
        INTRODUCTION_CARDS.map((card) => card.id).sort(),
        "the walks above see every card",
      );
      for (const way of [
        { character: "write", persona: "make", connection: "free" },
        { character: "pick", persona: "make", connection: "key" },
        { character: "write", persona: "none", connection: "none" },
      ] as const) {
        const walk = new App();
        while (walk.state.status === "running") {
          const left = readIntroduction(JSON.parse(JSON.stringify({ ...walk.state, status: "left" })));
          assert.deepEqual(
            { ...left, status: "running" },
            JSON.parse(JSON.stringify(walk.state)),
            `${walk.card} is kept`,
          );
          walk.step(way);
        }
      }
    },
  },
  {
    name: "Skip this step gets to the end, whatever is missing by then",
    run: () => {
      // Skip this step gets to the end from the first card on, whatever is missing by then.
      for (const first of ["write", "pick", undefined] as const) {
        for (const connections of [[], undefined]) {
          let state = freshIntroduction("running");
          const app: IntroductionSnapshot = { ...EMPTY, connections };
          const seen: string[] = [];
          while (state.status === "running" && seen.length < 60) {
            const card = introductionCard(state);
            seen.push(card.id);
            const { kind, choices } = card;
            if (kind === "explain") state = nextCard(state, app);
            else if (kind === "action" || (card.id === "character-choice" && !first)) state = skipCard(state, app);
            else if (card.id === "character-choice") state = chooseInIntroduction(state, { character: first }, app);
            else state = chooseInIntroduction(state, choices![0]!.choose, app);
          }
          assert.equal(state.status, "done", `skipping everything ends: ${seen.join(" ")}`);
          for (const missing of [
            "write-description",
            "pick-done",
            "persona-save",
            "free-save",
            "chat-pick",
            "chat-hello",
          ]) {
            assert.ok(!seen.includes(missing), `${missing} is about something that was not made`);
          }
          if (connections) assert.ok(seen.includes("no-connection"), "who skips the connection hears what is missing");
        }
      }
    },
  },
  {
    name: "skipping the choice of a character takes back an earlier answer",
    run: () => {
      // Skipping the choice also takes back an earlier answer.
      {
        const walk = new App().play({ character: "write" }, "write-open");
        walk.state = previousCard(walk.state, walk.app);
        assert.equal(walk.card, "character-choice");
        walk.state = skipCard(walk.state, walk.app);
        assert.equal(walk.card, "persona-choice");
      }
    },
  },
  {
    name: "an action that was done before its card came shows Next",
    run: () => {
      // An action that was done before its card came is not passed unseen: it has Next.
      {
        const walk = new App().play({ character: "write" }, "write-open");
        walk.app = { ...walk.app, panels: ["characters"] };
        assert.equal(isCardDone(walk.state, walk.app), true);
        assert.equal(nextButton(walk.state, walk.app), "ready");
        walk.state = nextCard(walk.state, walk.app);
        assert.equal(walk.card, "write-create");
      }
    },
  },
  {
    name: "what is not loaded yet is neither done nor missing",
    run: () => {
      // What is not loaded yet is neither done nor missing.
      {
        const walk = new App().play({ character: "write", persona: "none", connection: "free" }, "free-save");
        assert.equal(isCardDone(walk.state, { ...walk.app, connections: undefined }), undefined);
      }
    },
  },
  {
    name: "a key the service turned down leaves its card waiting",
    run: () => {
      // A key that the service turned down leaves no connection, so its card waits on.
      {
        const walk = new App().play({ character: "write", persona: "none", connection: "key" }, "key-account");
        walk.state = withMadeInIntroduction(walk.state, "connection", "refused")!;
        assert.equal(isCardDone(walk.state, { ...walk.app, seen: false, connections: [] }), false);
      }
    },
  },
  {
    name: "nobody to pick leads back to making a character",
    run: () => {
      // Nobody to pick: the chat card says so, and leads back to making a character.
      {
        const app: IntroductionSnapshot = { ...EMPTY };
        let state: IntroductionState = { ...freshIntroduction("running"), card: "chat-new" };
        app.chat = {
          id: "c",
          mode: "conversation",
          settingUp: true,
          hasCharacter: false,
          hasPersona: false,
          said: false,
          answering: false,
          answered: false,
        };
        state = noteFromSnapshot(state, app);
        assert.equal(state.made.chat, "c");
        state = nextCard(state, app);
        const text = (characters: number | undefined) => {
          const { textKey } = introductionCard(state);
          return typeof textKey === "function" ? textKey(state, { ...app, characters }) : textKey;
        };
        assert.equal(text(0), "onboarding.introduction.cards.chatPickNobody");
        assert.equal(text(3), "onboarding.introduction.cards.chatPick");
        assert.equal(text(undefined), "onboarding.introduction.cards.chatPick");
        state = goToCharacterCards(state);
        assert.equal(introductionCard(state).id, "character-choice");
        assert.equal(introductionCard(previousCard(state, app)).id, "chat-pick", "Back returns to the chat");
      }
    },
  },
  {
    name: "the first message waits for its reply, and a failed one leaves nobody stuck",
    run: () => {
      const walk = new App().play({ character: "write", persona: "none", connection: "free" }, "chat-hello");
      const chat = walk.app.chat!;
      const during = (now: Partial<typeof chat>) => ({ ...walk.app, chat: { ...chat, ...now } });
      const look = (state: IntroductionState, app: IntroductionSnapshot) => {
        const { textKey, targets } = introductionCard(state);
        return {
          text: (typeof textKey === "function" ? textKey(state, app) : textKey).split(".").at(-1),
          press: targets?.filter((target) => target.press && target.when!(app, state)).length,
          done: isCardDone(state, app),
          next: nextButton(state, app),
        };
      };
      const still = { done: false, next: "none" };
      const talk = (...roles: string[]) => readTalk(roles.map((role) => ({ role })));
      // The character's greeting was there before the message, so it does not answer it.
      assert.deepEqual(talk("assistant"), { said: false, answered: false });
      const written = during({ ...talk("assistant", "user"), answering: true });
      const failed = during(talk("assistant", "user"));
      assert.deepEqual(look(walk.state, during({})), { text: "chatHello", press: 0, ...still });
      assert.deepEqual(look(walk.state, during({ answering: true })), { text: "chatHello", press: 0, ...still });
      assert.deepEqual(look(walk.state, written), { text: "chatWaiting", press: 0, ...still });
      assert.deepEqual(look(walk.state, failed), { text: "chatFailed", press: 2, ...still }, "Retry is pointed at");

      // After a restart of the app it is the same card, and it says what is true then.
      const saved = readIntroduction(JSON.parse(JSON.stringify(walk.state)))!;
      assert.deepEqual(look(saved, failed), look(walk.state, failed));

      // However often it fails, the person can go on. Nobody is told about answers they never got.
      assert.equal(introductionCard(skipCard(walk.state, failed)).id, "chat-memory");
      assert.equal(introductionCard(skipCard(walk.state, written)).id, "chat-memory");

      const answered = during(talk("assistant", "user", "assistant"));
      assert.equal(isCardDone(walk.state, answered), true);
      const on = nextCard(walk.state, answered);
      assert.equal(introductionCard(on).id, "chat-answers");
      assert.equal(look(previousCard(on, answered), answered).text, "chatHello", "Back does not wait again");
    },
  },
  {
    name: "shared cards that cannot load lead to writing one",
    run: () => {
      // Shared cards that cannot load: "Write my own" goes on with the other way.
      {
        const walk = new App().play({ character: "pick" }, "pick-search");
        walk.state = goToCharacterCards(walk.state, "write");
        assert.equal(
          introductionCard(previousCard(walk.state, walk.app)).id,
          "character-choice",
          "Back does not return to the way they left",
        );
        walk.play({ character: "write", persona: "none", connection: "none" }, "persona-choice");
        assert.deepEqual(walk.visited.slice(-WRITE_ALL.length), WRITE_ALL);
      }
    },
  },
  {
    name: "another way to a character waits for the new one",
    run: () => {
      // Picking after writing, or the other way round, waits for the new character.
      {
        const walk = new App().play({ character: "write" }, "persona-choice");
        while (walk.card !== "character-choice") walk.state = previousCard(walk.state, walk.app);
        walk.state = chooseInIntroduction(walk.state, { character: "pick" }, walk.app);
        assert.equal(walk.state.made.character, undefined);
      }
    },
  },
  {
    name: "another kind of connection waits for the new one, and the same answer keeps the first",
    run: () => {
      const walk = new App().play({ character: "write", persona: "make", connection: "key" }, "chat-kinds");
      while (walk.card !== "ai-choice") walk.state = previousCard(walk.state, walk.app);
      const same = chooseInIntroduction(walk.state, { connection: "key" }, walk.app);
      assert.deepEqual(same.made, walk.state.made);
      walk.state = chooseInIntroduction(walk.state, { connection: "free" }, walk.app);
      assert.equal(walk.card, "free-account");
      assert.equal(isCardDone(walk.state, { ...walk.app, seen: false }), false);
      assert.equal(walk.state.made.persona, "me", "the rest of what they made stays");
    },
  },
  {
    name: "a damaged place never blocks the app",
    run: () => {
      // A damaged place never blocks the app: it is not running, or goes on from what is left of it.
      for (const damaged of [undefined, null, "running", 3, [], {}, { status: "sleeping" }, { card: "agents" }]) {
        assert.equal(readIntroduction(damaged), null);
        assert.equal(isIntroductionOpen({ hasCompletedOnboarding: true, aiIntroduction: damaged }), false);
      }
      {
        const state = readIntroduction({
          status: "running",
          card: "a-card-of-another-version",
          choices: { character: "steal", persona: "make", connection: null },
          made: { character: 7, persona: "", chat: "c", connection: "x".repeat(500) },
          trail: ["gone", 4, "anyone", null],
        })!;
        assert.deepEqual(state.choices, { persona: "make" });
        assert.deepEqual(state.made, { chat: "c" });
        assert.equal(introductionCard(state).id, "what-is-it", "a card it does not know is the first one");
        assert.equal(introductionCard(previousCard({ ...state, card: "agents" }, EMPTY)).id, "anyone");
        assert.equal(introductionCard(previousCard({ ...state, card: "agents", trail: [] }, EMPTY)).id, "chat-memory");
        for (const card of INTRODUCTION_CARDS) {
          const place = readIntroduction({ status: "running", card: card.id })!;
          const on = card.kind === "choice" ? skipCard(place, EMPTY) : nextCard(place, EMPTY);
          assert.ok(
            on.status === "done" || introductionCard(on).id !== card.id,
            `${card.id} goes on without its answers`,
          );
        }
      }
      {
        let state = freshIntroduction("running");
        for (let index = 0; index < 200; index += 1)
          state = previousCard(nextCard(nextCard(state, EMPTY), EMPTY), EMPTY);
        assert.ok(state.trail.length <= MAX_TRAIL, "the way back does not grow without end");
      }
    },
  },
  {
    name: "what the person makes is noted only while an introduction is under way",
    run: () => {
      // What the person makes is noted while an introduction is under way, and changes nothing otherwise.
      for (const status of ["new", "no", "done"] as const) {
        const state = freshIntroduction(status);
        assert.equal(withMadeInIntroduction(state, "character", "x"), state);
      }
      assert.equal(withMadeInIntroduction(null, "character", "x"), null);
      assert.equal(withMadeInIntroduction(freshIntroduction("left"), "persona", "x")?.made.persona, "x");
    },
  },
  {
    name: "only the introduction's chat cards set up a chat without a connection",
    run: () => {
      // Only the introduction's own chat cards set up a chat without a connection.
      assert.equal(introductionMakesChat(null), false);
      assert.equal(introductionMakesChat({ status: "running", card: "ai-choice" }), false);
      assert.equal(introductionMakesChat({ status: "left", card: "chat-new" }), false);
      assert.equal(introductionMakesChat({ status: "running", card: "chat-new" }), true);
    },
  },
  {
    name: "only a new install is asked, once the tour has ended",
    run: () => {
      // Who is asked. `isNewInstall` is asked only where the server has never saved any settings (use-settings-sync.ts), so
      // an install from before the introduction, a tour replay, a new browser and cleared browser storage never get there.
      assert.equal(isNewInstall({ hasCompletedOnboarding: false, aiIntroduction: null }), true, "a new install");
      assert.equal(
        isNewInstall({ hasCompletedOnboarding: true, aiIntroduction: null }),
        false,
        "a browser that has ended the tour, whose server lost its settings",
      );
      for (const status of ["no", "running", "left", "done"] as const) {
        assert.equal(
          isNewInstall({ hasCompletedOnboarding: false, aiIntroduction: freshIntroduction(status) }),
          false,
          `an introduction that is "${status}" already is not asked again`,
        );
      }
      // The question and the cards wait for the tour, also while it is replayed.
      for (const [status, open] of [
        ["new", true],
        ["running", true],
        ["no", false],
        ["left", false],
        ["done", false],
      ] as const) {
        const aiIntroduction = freshIntroduction(status);
        assert.equal(isIntroductionOpen({ hasCompletedOnboarding: true, aiIntroduction }), open, status);
        assert.equal(
          isIntroductionOpen({ hasCompletedOnboarding: false, aiIntroduction }),
          false,
          `${status}, in the tour`,
        );
      }
    },
  },
  {
    name: "every text and every name of the app's controls is in the English catalog",
    run: () => {
      // Every text and every name of the app's own controls is in the English catalog.
      {
        const english = JSON.parse(
          readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
        ) as Record<string, string>;
        const states = [
          freshIntroduction("running"),
          { ...freshIntroduction("running"), made: { persona: "p", chat: "chat" } },
        ];
        const snapshots = [
          EMPTY,
          {
            ...EMPTY,
            characters: 2,
            conversations: true,
            connections: [{ id: "c", account: "a", ready: true }],
            anyAccount: true,
          },
          ...[true, false].map((answering) => ({
            ...EMPTY,
            chat: {
              id: "chat",
              mode: "conversation",
              settingUp: false,
              hasCharacter: true,
              hasPersona: true,
              said: true,
              answering,
              answered: false,
            },
          })),
        ];
        const names = new Set<string>();
        for (const card of INTRODUCTION_CARDS) {
          for (const state of states) {
            for (const snapshot of snapshots) {
              const key = typeof card.textKey === "function" ? card.textKey(state, snapshot) : card.textKey;
              const text = english[key];
              assert.ok(text, `${key} is in the catalog`);
              const labels = typeof card.labels === "function" ? card.labels(snapshot) : (card.labels ?? {});
              for (const [, name] of text.matchAll(/\{\{(\w+)\}\}/g))
                assert.ok(labels[name!], `${key} is given its ${name}`);
              for (const label of Object.values(labels)) names.add(label);
            }
          }
          for (const target of card.targets ?? []) {
            for (const label of [target.press, target.first]) if (label) names.add(label);
          }
          for (const choice of card.choices ?? []) names.add(choice.textKey);
        }
        for (const name of names) {
          if (name.includes(".")) assert.ok(english[name], `${name} is in the catalog`);
          else if (name !== "AI Horde") assert.ok(Object.values(english).includes(name), `${name} can be looked up`);
        }
      }
    },
  },
  {
    name: "a card stands beside what it points at",
    run: () => {
      // The card stands beside what it points at, and never on it while there is room.
      {
        const desktop = { left: 16, top: 60, width: 1408, height: 824 };
        const phone = { left: 12, top: 60, width: 366, height: 772 };
        const overlaps = (
          a: { left: number; top: number; width: number; height: number },
          b: { left: number; top: number; width: number; height: number },
        ) =>
          a.left < b.left + b.width &&
          b.left < a.left + a.width &&
          a.top < b.top + b.height &&
          b.top < a.top + a.height;
        const card = { width: 340, height: 260 };
        const dialog = { left: 500, top: 250, width: 440, height: 400 };
        for (const [control, around] of [
          [{ left: 1300, top: 8, width: 32, height: 32 }, null],
          [{ left: 40, top: 820, width: 120, height: 40 }, null],
          [{ left: 520, top: 560, width: 180, height: 40 }, dialog],
          [{ left: 100, top: 100, width: 784, height: 475 }, null],
        ] as const) {
          const box = { ...placeIntroductionCard(desktop, card, control, around, false), ...card };
          assert.ok(!overlaps(box, around ?? control), "off the control and its window");
          assert.ok(box.left >= desktop.left && box.left + box.width <= desktop.left + desktop.width);
          assert.ok(box.top >= desktop.top && box.top + box.height <= desktop.top + desktop.height);
        }
        const small = { width: 366, height: 150 };
        for (const top of [100, 400, 760]) {
          const control = { left: 20, top, width: 350, height: 44 };
          const spot = placeIntroductionCard(phone, small, control, null, true);
          assert.equal(spot.left, phone.left, "as wide as the phone");
          assert.ok(!overlaps({ ...spot, ...small }, control));
        }
        const middle = placeIntroductionCard(phone, small, null, null, true);
        assert.deepEqual(middle, { left: 12, top: 60 + (772 - 150) / 2 }, "with nothing to point at, in the middle");
      }
    },
  },
]);
