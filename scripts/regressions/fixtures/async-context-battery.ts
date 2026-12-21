// One battery of async context scenarios (#11270), run by scripts/regressions/server/web-core-async-context.regression.ts
// on Node's AsyncLocalStorage and, bundled through the phone build's switch, on the stand-in. Each case returns what each
// of its steps read, by step name, so the two runs compare step by step whatever order the steps ran in. Everything here
// runs as it is written in both: no case may depend on how many ticks an await takes.
import { createAsyncContext } from "../../../packages/server/src/platform/async-context.js";

type Steps = Record<string, unknown[]>;
type Case = (read: (step: string) => void, record: (step: string, value: unknown) => void) => Promise<void> | void;
/** zod's parseAsync and safeParseAsync, given by the caller: zod is the server's package, out of reach from here. */
type Zod = typeof import("zod");

const ctx = createAsyncContext<string>();
const other = createAsyncContext<string>();
const pause = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const thenable = (read: (step: string) => void, step: string) => ({
  then(resolve: (value: string) => void) {
    read(step);
    resolve(step);
  },
});

function cases(z: Zod["z"]): Record<string, Case> {
  return {
    "await of a promise, of a plain value and of a thenable": async (read) => {
      await ctx.run("await", async () => {
        await pause(1);
        read("after a promise");
        await 7;
        read("after a plain value");
        await thenable(read, "inside the thenable's then");
        read("after a thenable");
      });
      read("after run returned");
    },
    "a thenable that an async function, a then() callback, a timer or Promise.all resolves with": async (read) => {
      await ctx.run("thenables", async () => {
        const returning = async () => {
          await pause();
          return thenable(read, "then() of a thenable an async function returned");
        };
        await returning();
        await Promise.resolve().then(() => thenable(read, "then() of a thenable a then() callback returned"));
        await new Promise((resolve) =>
          setTimeout(() => resolve(thenable(read, "then() of one resolved in a timer")), 1),
        );
        await Promise.all([thenable(read, "then() of a thenable in Promise.all")]);
        await Promise.resolve(thenable(read, "then() of a thenable given to Promise.resolve"));
      });
    },
    "Promise.all, allSettled, race and any": async (read) => {
      await ctx.run("combinators", async () => {
        await Promise.all([pause(2).then(() => read("all: a member's then()")), 2]);
        read("after all");
        await Promise.allSettled([Promise.reject(new Error("refused")), pause(1)]);
        read("after allSettled");
        await Promise.race([pause(1).then(() => read("race: a member's then()")), new Promise(() => undefined)]);
        read("after race");
        await Promise.any([Promise.reject(new Error("refused")), pause(1)]);
        read("after any");
        await Promise.all([]).then(() => read("then() of an empty all"));
      });
    },
    "then, catch and finally chains": async (read) => {
      await ctx.run("chain", () =>
        Promise.resolve(1)
          .then(() => {
            read("then");
            throw new Error("refused");
          })
          .then(() => read("a then() the throw skips"))
          .catch(() => {
            read("catch");
            return pause(1);
          })
          .finally(() => {
            read("finally");
            return pause(1);
          })
          .then(() => read("then after finally")),
      );
    },
    "a promise made outside run and awaited inside, and the reverse": async (read) => {
      const outside = pause(2);
      const outsideToo = pause(1);
      await ctx.run("inside", async () => {
        await outside;
        read("awaited inside, made outside");
        await outsideToo.then(() => read("then() inside on a promise made outside"));
      });
      let inside!: Promise<void>;
      ctx.run("made here", () => {
        inside = pause(1);
      });
      await inside;
      read("awaited outside, made inside");
      await inside.then(() => read("then() outside on a promise made inside"));
    },
    "setTimeout, setInterval, setImmediate and queueMicrotask": async (read) => {
      await ctx.run("timers", async () => {
        await new Promise<void>((done) => {
          setTimeout(() => {
            read("setTimeout");
            setTimeout(() => read("a setTimeout set in a setTimeout"), 1);
          }, 1);
          let ticks = 0;
          const interval = setInterval(() => {
            ticks += 1;
            read(`setInterval tick ${ticks}`);
            if (ticks === 3) {
              clearInterval(interval);
              done();
            }
          }, 1);
          setImmediate(() => read("setImmediate"));
          queueMicrotask(() => read("queueMicrotask"));
          setTimeout(() => read("a refreshed, unreferenced setTimeout"), 2)
            .unref()
            .refresh();
        });
        await pause(5);
      });
      setTimeout(() => read("setTimeout set outside every run"), 1);
      await pause(3);
    },
    // Node keeps the run a timeout was set in while it waits, also when another run refreshes it, and gives a timeout
    // that already ran the run that refreshes it.
    "a timeout refreshed by other runs, while it waits and once it ran": async (read) => {
      let fired!: () => void;
      const firing = () => new Promise<void>((resolve) => (fired = resolve));
      let times = 0;
      let next = firing();
      let timeout!: ReturnType<typeof setTimeout>;
      ctx.run("the setter's run", () => {
        timeout = setTimeout(() => {
          times += 1;
          read(`the timeout, time ${times}`);
          if (times === 1) ctx.run("a run in its callback", () => timeout.refresh());
          fired();
        }, 1);
      });
      ctx.run("a run while it waits", () => timeout.refresh());
      await next;
      next = firing();
      ctx.run("a run while its callback's refresh waits", () => timeout.refresh());
      await next;
      next = firing();
      ctx.run("a run once it ran", () => timeout.refresh());
      await next;
      next = firing();
      timeout.refresh();
      await next;
    },
    "async generators and for await, with the generator and its consumer in different runs": async (read) => {
      let made!: AsyncGenerator<number>;
      ctx.run("the generator's maker", () => {
        made = (async function* () {
          read("generator: first step");
          await pause(1);
          read("generator: after its await");
          yield 1;
          read("generator: after the first yield");
          yield 2;
          read("generator: after the second yield");
          yield 3;
          read("generator: after the third yield");
        })();
      });
      await ctx.run("first consumer", async () => {
        await made.next();
        read("first consumer after next()");
      });
      await ctx.run("second consumer", async () => {
        await made.next();
      });
      await ctx.run("for await's run", async () => {
        for await (const value of made) read(`for await body ${value}`);
        read("after for await");
      });
      await ctx.run("for await over promises", async () => {
        for await (const value of [pause(1).then(() => "a"), "b"]) read(`for await over promises: ${value}`);
      });
      let early!: AsyncGenerator<number>;
      ctx.run("the second generator's maker", () => {
        early = (async function* () {
          try {
            yield 1;
            yield 2;
          } finally {
            read("the generator's finally on break");
          }
        })();
      });
      await ctx.run("the breaking loop", async () => {
        for await (const value of early) {
          read(`before the break, at ${value}`);
          break;
        }
      });
      await ctx.run("yield*", async () => {
        async function* inner() {
          await pause(1);
          read("the delegated generator");
          yield "inner";
        }
        async function* outer() {
          yield* inner();
          read("after yield*");
        }
        for await (const value of outer()) read(`yield* body ${value}`);
      });
    },
    "nested run and exit": async (read, record) => {
      const readBoth = (step: string) => record(step, [ctx.getStore(), other.getStore()]);
      await ctx.run("outer", async () => {
        read("outer start");
        await ctx.run("inner", async () => {
          await pause(1);
          read("inner after an await");
          await ctx.exit(async () => {
            read("exit start");
            await pause(1);
            read("exit after an await");
            setTimeout(() => read("a timer set in exit"), 1);
            queueMicrotask(() => read("a microtask queued in exit"));
            await pause(3);
          });
          read("inner after exit");
        });
        read("outer after inner");
        await other.run("other", async () => {
          await pause(1);
          readBoth("two contexts nested");
          await ctx.exit(async () => {
            await pause(1);
            readBoth("exit hides its own context only");
          });
          readBoth("both again after exit");
        });
        read("outer end");
      });
    },
    "two interleaved runs that make many awaits and timer hops": async (_read, record) => {
      const path = (name: string) =>
        ctx.run(name, async () => {
          const seen = new Set<string | undefined>();
          for (let step = 0; step < 60; step += 1) {
            if (step % 3 === 0) await pause(step % 2);
            else if (step % 3 === 1) await new Promise((resolve) => setImmediate(resolve));
            else await Promise.resolve();
            seen.add(ctx.getStore());
            await new Promise<void>((resolve) => queueMicrotask(resolve));
            seen.add(ctx.getStore());
          }
          return [...seen];
        });
      const [first, second] = await Promise.all([path("path A"), path("path B")]);
      record("what path A read", first);
      record("what path B read", second);
    },
    "a throw inside run": async (read) => {
      try {
        ctx.run("throws", () => {
          read("before the throw");
          throw new Error("refused");
        });
      } catch {
        read("after a throw in run");
      }
      await ctx
        .run("rejects", async () => {
          await pause(1);
          throw new Error("refused");
        })
        .catch(() => read("a catch() set outside on a run that rejects"));
      try {
        await ctx.run("rejects", async () => {
          await pause(1);
          throw new Error("refused");
        });
      } catch {
        read("after awaiting a run that rejects");
      }
    },
    "a callback made inside run and called later outside it": async (read, record) => {
      let plain!: () => string | undefined;
      ctx.run("made here", () => {
        plain = () => ctx.getStore();
      });
      record("a plain function called outside", plain());
      const target = new EventTarget();
      ctx.run("made here", () =>
        target.addEventListener("ping", () => read("a listener added in run, called outside")),
      );
      target.dispatchEvent(new Event("ping"));
      let later!: () => void;
      ctx.run("made here", () => {
        later = () => setTimeout(() => read("a timer set by it, outside"), 1);
      });
      later();
      await pause(3);
    },
    "an event listener and an AbortSignal's abort": async (read) => {
      const target = new EventTarget();
      ctx.run("the listener's run", () => target.addEventListener("ping", () => read("event listener")));
      ctx.run("the dispatcher's run", () => target.dispatchEvent(new Event("ping")));
      const controller = new AbortController();
      const any = AbortSignal.any([controller.signal]);
      ctx.run("the listener's run", () => {
        controller.signal.addEventListener("abort", () => read("abort listener"));
        any.addEventListener("abort", () => read("AbortSignal.any's listener"));
      });
      await ctx.run("the aborter's run", async () => {
        await pause(1);
        controller.abort();
      });
    },
    "a class with async methods and getters": async (read, record) => {
      class Account {
        get owner() {
          return ctx.getStore();
        }
        async deposit() {
          await pause(1);
          read("an async method after an await");
          return this.#check();
        }
        async #check() {
          await Promise.resolve();
          read("a private async method");
          return this.owner;
        }
        static async open() {
          await pause(1);
          read("a static async method");
          return new Account();
        }
        async *history() {
          await pause(1);
          read("an async generator method");
          yield this.owner;
        }
      }
      await ctx.run("account", async () => {
        const account = await Account.open();
        record("a getter after awaits", account.owner);
        record("what a private async method returned", await account.deposit());
        for await (const owner of account.history()) record("what an async generator method yielded", owner);
      });
    },
    "an async arrow in zod's parseAsync, which awaits inside the package": async (read, record) => {
      const schema = z
        .object({
          name: z.string().refine(async (value) => {
            await pause(1);
            read("zod's refine after an await");
            return value.length > 0;
          }),
        })
        .transform(async (value) => {
          await pause(1);
          read("zod's transform after an await");
          return value;
        });
      await ctx.run("zod", () => schema.parseAsync({ name: "Mari" }));
      await ctx.run("zod refuses", async () => {
        record("safeParseAsync refused an empty name", (await schema.safeParseAsync({ name: "" })).success);
        read("after safeParseAsync");
      });
    },
    "promises the platform makes: awaited, given then(), and a stream iterated": async (read, record) => {
      await ctx.run("platform", async () => {
        const replies: { body?: ReadableStream | null }[] = [new Response("x"), {}];
        for (const [index, reply] of replies.entries()) {
          // The switch wraps the receiver of catch() and then() here inside an optional chain, which must still end early.
          const ended = await reply.body
            ?.cancel()
            .catch(() => "refused")
            .then(() => {
              read(`then() after an optional chain, reply ${index}`);
              return "cancelled";
            });
          record(`what the optional chain gave, reply ${index}`, ended);
        }
        await new Response("text").text();
        read("after awaiting a Response's text()");
        await new Blob(["x"]).arrayBuffer().then(() => read("then() on a Blob's arrayBuffer()"));
        await new Response("x")
          .text()
          .catch(() => undefined)
          .finally(() => read("finally() on a Response's text() chain"));
        await crypto.subtle.digest("SHA-256", new Uint8Array([1])).then(() => read("then() on crypto.subtle.digest()"));
        let chunk = 0;
        for await (const _bytes of new Response("one two").body!)
          read(`for await over a Response body, chunk ${chunk++}`);
        const reader = new Response("abc").body!.getReader();
        for (let result = await reader.read(); !result.done; result = await reader.read()) read("after reader.read()");
        read("after the reader is done");
      });
    },
    // Differs: the stand-in cannot see a then() that is not called on a member.
    "a then() taken off a platform promise and called": async (read) => {
      await ctx.run("taken", async () => {
        const promise = new Response("x").text();
        const then = promise.then;
        await new Promise<void>((resolve) =>
          then.call(promise, () => {
            read("then() taken off a platform promise");
            resolve();
          }),
        );
      });
    },
    // Differs: a browser fires AbortSignal.timeout() itself.
    "AbortSignal.timeout's abort": async (read) => {
      let signal!: AbortSignal;
      ctx.run("timeout's run", () => {
        signal = AbortSignal.timeout(1);
      });
      await new Promise<void>((resolve) =>
        signal.addEventListener("abort", () => {
          read("AbortSignal.timeout's listener");
          resolve();
        }),
      );
    },
    // Differs: a browser calls a stream source's pull() itself once start() is done, where Node carries the maker's
    // value to it. A pull() that a read() calls at once reads the reader's value on both.
    "a ReadableStream's pull, made in run and read outside": async (read) => {
      const source = (step: string) => ({
        pull(controller: ReadableStreamDefaultController<number>) {
          read(step);
          controller.enqueue(1);
          controller.close();
        },
      });
      let stream!: ReadableStream<number>;
      let unbuffered!: ReadableStream<number>;
      ctx.run("the stream's run", () => {
        stream = new ReadableStream(source("pull once start() is done"));
        unbuffered = new ReadableStream(source("pull that a read() calls"), { highWaterMark: 0 });
      });
      await stream.getReader().read();
      read("after the read");
      await pause(1);
      await ctx.run("the reader's run", () => unbuffered.getReader().read());
    },
  };
}

/** Every case's steps, by case name; a case that throws or takes over 3 seconds is marked so. */
export async function runBattery(z: Zod["z"]): Promise<Record<string, Steps | { failed: string }>> {
  const results: Record<string, Steps | { failed: string }> = {};
  for (const [name, run] of Object.entries(cases(z))) {
    const steps: Steps = {};
    const record = (step: string, value: unknown) => {
      (steps[step] ??= []).push(value);
    };
    const read = (step: string) => record(step, ctx.getStore());
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        Promise.resolve(run(read, record)),
        new Promise((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error("timed out")), 3_000);
        }),
      ]);
      results[name] = steps;
    } catch (error) {
      results[name] = { failed: error instanceof Error ? error.message : String(error) };
    } finally {
      clearTimeout(timer);
    }
    record("outside every run, once the case is done", ctx.getStore());
  }
  return results;
}
