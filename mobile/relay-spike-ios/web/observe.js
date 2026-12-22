// MEASUREMENT ONLY (#11270, not for merge). Added to the interface's page at its start when the relay spike is
// launched with MARINARA_SPIKE_OBSERVE=1 (ios/App/App/RelaySpike.swift), so the driver (../run.mjs) can tell when the
// Engine's client drew Home and what failed on the way, without Web Inspector. It wraps fetch to count the requests
// that carry a body.
(() => {
  if (window.top !== window || window.__observe) return;
  try {
    performance.setResourceTimingBufferSize(10000);
  } catch {
    // older engines
  }
  const seen = { errors: [], fetches: 0, withBody: 0, failed: [], home: null, timeOrigin: performance.timeOrigin };
  window.__observe = seen;
  const keep = (list, entry) => {
    if (list.length < 60) list.push(entry);
  };
  addEventListener(
    "error",
    (event) => {
      const target = event.target;
      const source = target && target !== window ? target.src || target.href || target.tagName : "";
      keep(seen.errors, `${event.message || "load error"} ${event.filename || source || ""}`.slice(0, 300));
    },
    true,
  );
  addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    keep(seen.errors, `rejection: ${String((reason && (reason.stack || reason.message)) || reason)}`.slice(0, 300));
  });
  const consoleError = console.error;
  console.error = function (...args) {
    keep(
      seen.errors,
      `console: ${args.map((arg) => String(arg && arg.message ? arg.message : arg)).join(" ")}`.slice(0, 300),
    );
    return consoleError.apply(this, args);
  };
  const original = window.fetch;
  window.fetch = function (input, init) {
    seen.fetches += 1;
    const request = input instanceof Request ? input : null;
    const method = (init && init.method) || (request ? request.method : "GET");
    if ((init && init.body !== undefined && init.body !== null) || (request && request.body)) seen.withBody += 1;
    const url = String(request ? request.url : input).slice(0, 140);
    return original.apply(this, arguments).then(
      (response) => {
        if (response.status >= 400) keep(seen.failed, { url, method, status: response.status });
        return response;
      },
      (error) => {
        keep(seen.failed, { url, method, error: String(error) });
        throw error;
      },
    );
  };
  const check = () => {
    const root = document.getElementById("root");
    if (document.querySelector('[aria-label="Home"]') && root && root.innerText.trim().length > 20) {
      seen.home = { ms: performance.now(), at: performance.timeOrigin + performance.now(), href: location.href };
      return true;
    }
    return false;
  };
  const timer = setInterval(() => {
    if (check()) clearInterval(timer);
  }, 50);
})();
