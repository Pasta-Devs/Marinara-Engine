// MEASUREMENT ONLY (relay spike, #11270; not for merge). The stand-in core page's dedicated worker: it answers a
// small request whose bytes were transferred to it, and keeps itself busy on request, to compare with the page's
// main thread.
const encoder = new TextEncoder();

self.addEventListener("message", ({ data }) => {
  if (data.kind === "answer") {
    const asked = JSON.parse(new TextDecoder().decode(data.body));
    const body = encoder.encode(JSON.stringify({ ok: true, from: "worker", asked, at: Date.now() }));
    self.postMessage({ seq: data.seq, body: body.buffer }, [body.buffer]);
    return;
  }
  if (data.kind === "busy") {
    setTimeout(() => {
      const startedAt = performance.timeOrigin + performance.now();
      const end = performance.now() + data.ms;
      while (performance.now() < end) {
        // busy
      }
      self.postMessage({ seq: data.seq, startedAt, endedAt: performance.timeOrigin + performance.now() });
    }, data.delay);
  }
});
