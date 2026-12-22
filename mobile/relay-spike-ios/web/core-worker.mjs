// @ts-check
// MEASUREMENT ONLY (#11270, not for merge). The stand-in core page's dedicated worker: it answers a request the page
// passes into it (to measure the crossing) and keeps busy on its own thread (to measure what that does to the
// interface).
const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () => performance.timeOrigin + performance.now();

self.addEventListener("message", async ({ data }) => {
  if (data.kind === "hello") {
    self.postMessage({ seq: data.seq, hello: true });
  } else if (data.kind === "answer") {
    const head = JSON.parse(new TextDecoder().decode(data.body));
    const body = new TextEncoder().encode(JSON.stringify({ ok: true, from: "worker", head, at: now() })).buffer;
    self.postMessage({ seq: data.seq, body }, { transfer: [body] });
  } else if (data.kind === "busy") {
    await sleep(data.delay);
    const windows = [];
    for (let index = 0; index < data.times; index += 1) {
      if (index > 0) await sleep(data.gap);
      const startedAt = now();
      const end = performance.now() + data.ms;
      while (performance.now() < end) {
        // spin
      }
      windows.push([startedAt, now()]);
    }
    self.postMessage({ seq: data.seq, windows });
  }
});
