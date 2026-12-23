// The test bed's relay (#11270): what an app's native relay does, in Node. It passes the interface's HTTP requests to
// the core's page over the protocol in mobile/core/relay-protocol.mjs and streams the answers back, both bodies piece
// by piece as the other side asks for them. Never ships; the Android and iPhone relays are their own slices.
import type { IncomingMessage, ServerResponse } from "node:http";
import type { WebSocketLink } from "./web-socket.ts";

export const PROTOCOL_VERSION = 1;
/** Answer pieces asked for at first; one more is asked for each time the interface's socket takes one. */
const ANSWER_WINDOW = 16;
/** The most bytes of an answer the page sends in one piece. */
const ANSWER_PIECE = 64 * 1024;
/** Headers about this one connection, which the core has no use for. */
const HOP_BY_HOP = new Set(["connection", "keep-alive", "transfer-encoding", "upgrade", "proxy-connection", "te"]);

type Message = Record<string, any>;
type Exchange = { onMessage(message: Message): void; onPiece(bytes: Uint8Array): void; pageGone(): void };
type PageLink = {
  link: WebSocketLink;
  exchanges: Map<number, Exchange>;
  /** The flushes and stats asked of the page and not answered yet. */
  answers: Map<number, { done(message: Message): void; fail(error: Error): void }>;
  mismatch: string | null;
  state: Message | null;
};

export type Relay = ReturnType<typeof createRelay>;

/** One exchange as the relay saw it, for the checks and the numbers. */
export type Traced = {
  method: string;
  path: string;
  startedAt: number;
  headAt: number | null;
  status: number | null;
  /** Bytes of the request's body sent to the page. */
  sent: number;
  /** When each piece of the answer arrived from the page, and its bytes. */
  pieces: Array<[at: number, bytes: number]>;
  endedAt: number | null;
  ended: "end" | "error" | "cancel" | "gone" | null;
};
/** Exchanges kept for the checks, newest last. */
const TRACED = 2_000;
/** The bed's clock (bed.ts): ms since 1970 with a fraction, so a piece's few ms show. */
const now = () => performance.timeOrigin + performance.now();

export function createRelay({ holdMs = 30_000 } = {}) {
  let page: PageLink | null = null;
  const waiting = new Set<() => void>();
  let lastId = 0;
  const nextId = () => (lastId = lastId >= 0xffffffff ? 1 : lastId + 1);
  /** What the page said of itself: its states and the saves it made on its own, with when. */
  const events: Array<{ at: number; message: Message }> = [];
  const traced: Traced[] = [];

  const sendJson = (response: ServerResponse, status: number, json: unknown) => {
    if (response.headersSent) return void response.destroy();
    const body = JSON.stringify(json);
    response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    response.end(body);
  };

  /** A page went away or another said hello in its place: what it was asked and has not answered fails. */
  function gone(own: PageLink) {
    for (const exchange of [...own.exchanges.values()]) exchange.pageGone();
    for (const asked of own.answers.values())
      asked.fail(new Error("The Engine's core page went away before it answered"));
    own.answers.clear();
  }

  /** A core page's link: it says hello, and the relay answers with its own version. */
  function attach(link: WebSocketLink) {
    const own: PageLink = { link, exchanges: new Map(), answers: new Map(), mismatch: null, state: null };
    link.onMessage((data) => {
      if (typeof data !== "string") {
        const id = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true);
        own.exchanges.get(id)?.onPiece(data.subarray(4));
        return;
      }
      const message = JSON.parse(data) as Message;
      switch (message.t) {
        case "hello":
          link.send(JSON.stringify({ t: "hello", version: PROTOCOL_VERSION }));
          own.mismatch =
            message.version === PROTOCOL_VERSION
              ? null
              : `The Engine's core page speaks version ${message.version} of the relay protocol and this relay ` +
                `speaks ${PROTOCOL_VERSION}: the app and its core page come from different builds`;
          if (page && page !== own) gone(page);
          page = own;
          for (const release of [...waiting]) release();
          return;
        case "state":
          own.state = message;
          events.push({ at: now(), message });
          return;
        case "flushed":
        case "stats":
          if (message.id !== undefined) own.answers.get(message.id)?.done(message);
          else events.push({ at: now(), message });
          return;
        case "piece":
          own.exchanges.get(message.id)?.onPiece(Buffer.from(String(message.data), "base64"));
          return;
        default:
          own.exchanges.get(message.id)?.onMessage(message);
      }
    });
    link.onClose(() => {
      gone(own);
      if (page === own) page = null;
    });
  }

  /** The core page that said hello last, once there is one; null after `holdMs`. */
  function whenPage(): Promise<PageLink | null> {
    if (page) return Promise.resolve(page);
    return new Promise((resolve) => {
      const release = () => {
        clearTimeout(timer);
        waiting.delete(release);
        resolve(page);
      };
      const timer = setTimeout(release, holdMs);
      waiting.add(release);
    });
  }

  /** Asks the page and waits for its answer. */
  async function ask(t: string): Promise<Message> {
    const own = await whenPage();
    // A page that said hello and closed in the same read has gone by the time this resumes.
    if (!own || own !== page) throw new Error("No core page is open");
    // A page of another version reads nothing after its hello.
    if (own.mismatch) throw new Error(own.mismatch);
    const id = nextId();
    return new Promise((resolve, reject) => {
      own.answers.set(id, {
        done(message) {
          own.answers.delete(id);
          resolve(message);
        },
        fail: reject,
      });
      own.link.send(JSON.stringify({ t, id }));
    });
  }

  /** One request of the interface, to the core's page and back. */
  async function forward(request: IncomingMessage, response: ServerResponse) {
    const own = await whenPage();
    // The interface left while the relay waited for a page: there is no one to answer, and its close has passed.
    if (response.destroyed) return;
    if (!own || own !== page) return sendJson(response, 503, { error: "The Engine's core page is not open" });
    if (own.mismatch) return sendJson(response, 502, { error: own.mismatch });
    const id = nextId();
    const send = (message: Message) => own.link.send(JSON.stringify({ ...message, id }));
    const trace: Traced = {
      method: request.method ?? "",
      path: request.url ?? "",
      startedAt: now(),
      headAt: null,
      status: null,
      sent: 0,
      pieces: [],
      endedAt: null,
      ended: null,
    };
    traced.push(trace);
    if (traced.length > TRACED) traced.shift();
    const headers: Array<[string, string]> = [];
    for (let at = 0; at < request.rawHeaders.length; at += 2) {
      const name = request.rawHeaders[at]!.toLowerCase();
      if (!HOP_BY_HOP.has(name)) headers.push([name, request.rawHeaders[at + 1]!]);
    }
    const length = request.headers["content-length"];
    const hasBody = length !== undefined ? Number(length) > 0 : request.headers["transfer-encoding"] !== undefined;
    const upload = request[Symbol.asyncIterator]();
    let finished = false;
    let headSent = false;
    let bodyCredits = 0;
    let bodyReading = false;
    let bodyDone = !hasBody;
    /** Answer pieces the interface's connection has taken since it was last full, to ask the page for once it drains. */
    let owed = 0;
    /** Answer pieces asked of the page and not received yet. */
    let answerCredits = 0;

    const done = (ended: NonNullable<Traced["ended"]>) => {
      finished = true;
      own.exchanges.delete(id);
      trace.endedAt = now();
      trace.ended = ended;
    };
    /** Breaks the answer off as a dropped connection does, or answers 502 before its head. */
    const breakOff = (why: string) => {
      if (headSent) response.destroy(new Error(why));
      else sendJson(response, 502, { error: why });
    };
    const askAnswer = (n: number) => {
      answerCredits += n;
      send({ t: "pull", n });
    };
    /** Sends the request's body as the page asks for it, as Node reads it from the interface. */
    const pumpBody = async () => {
      if (bodyReading || bodyDone) return;
      bodyReading = true;
      try {
        while (bodyCredits > 0 && !finished && !bodyDone) {
          const next = await upload.next();
          if (finished) return;
          if (next.done) {
            bodyDone = true;
            send({ t: "end" });
            return;
          }
          const bytes = next.value as Buffer;
          // Node reads at most 64 KiB at a time, under the protocol's 1 MiB.
          const frame = new Uint8Array(4 + bytes.byteLength);
          new DataView(frame.buffer).setUint32(0, id, true);
          frame.set(bytes, 4);
          own.link.send(frame);
          trace.sent += bytes.byteLength;
          bodyCredits -= 1;
        }
      } catch {
        // The interface's upload broke off.
        if (!finished) {
          send({ t: "cancel" });
          done("cancel");
          response.destroy();
        }
      } finally {
        bodyReading = false;
      }
    };
    const exchange: Exchange = {
      onMessage(message) {
        if (finished) return;
        switch (message.t) {
          case "pull":
            // As the page reads a pull: a count that is not a whole number above 0 asks for nothing.
            if (Number.isInteger(message.n) && message.n > 0) bodyCredits += message.n;
            void pumpBody();
            return;
          case "head": {
            headSent = true;
            trace.headAt = now();
            trace.status = message.status;
            const pairs = (message.headers as Array<[string, string]>).flat();
            if (message.statusText) response.writeHead(message.status, message.statusText, pairs);
            else response.writeHead(message.status, pairs);
            if (message.body) askAnswer(ANSWER_WINDOW);
            return;
          }
          case "end":
            done("end");
            response.end();
            return;
          case "error":
            done("error");
            breakOff(String(message.message));
            return;
          default:
        }
      },
      onPiece(bytes) {
        if (finished) return;
        // The page sends only the pieces the relay asked for, each at most 64 KiB; any other ends the exchange.
        if (answerCredits <= 0 || bytes.byteLength > ANSWER_PIECE) {
          send({ t: "cancel" });
          done("error");
          return breakOff(`The Engine's core page sent a piece of ${bytes.byteLength} bytes the relay did not ask for`);
        }
        answerCredits -= 1;
        trace.pieces.push([now(), bytes.byteLength]);
        // One more piece for each the interface's connection took; while it is full, the pieces owed wait for it.
        if (response.write(bytes) && owed === 0) return askAnswer(1);
        owed += 1;
        if (owed > 1) return;
        response.once("drain", () => {
          if (!finished) askAnswer(owed);
          owed = 0;
        });
      },
      pageGone() {
        if (finished) return;
        done("gone");
        breakOff(headSent ? "The Engine's core page went away" : "The Engine's core page went away before it answered");
      },
    };
    own.exchanges.set(id, exchange);
    // The interface left before the answer ended: Stop, a closed tab, a dropped connection.
    response.on("close", () => {
      if (finished) return;
      send({ t: "cancel" });
      done("cancel");
    });
    send({ t: "request", method: request.method, path: request.url, headers, body: hasBody });
  }

  return {
    attach,
    forward,
    events,
    traced,
    /** The page's last state message. */
    state: () => page?.state ?? null,
    /** Asks the page to write every pending save, as an app does when it pauses. */
    flush: () => ask("flush"),
    /** What the page holds now. */
    stats: () => ask("stats") as Promise<{ open: number; heldBytes: number; peakHeldBytes: number }>,
  };
}
