// Asks the worker for runs. Results are cached; precomputed runs answer at once.
const cache = new Map();
const waiting = new Map();
export let state = "loading"; // loading, ready, failed or preview
let worker, nextId = 1, listener = () => {};

const sorted = v => Array.isArray(v) ? v.map(sorted)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const keyOf = config => JSON.stringify(sorted(config));

export function start(precomputed, live, onState) {
  listener = onState;
  for (const run of precomputed) cache.set(keyOf(run.config), run);
  if (!live) { state = "preview"; return; }
  const fail = message => {
    state = "failed";
    console.error("model worker:", message?.message ?? message);
    for (const { reject } of waiting.values()) reject(new Error("The model could not start in this browser. Ready-made scenarios still work."));
    waiting.clear();
    listener();
  };
  try {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  } catch (e) { return fail(e.message); }
  worker.onerror = e => fail(e.message);
  worker.onmessage = ({ data }) => {
    if (data.ready) { state = "ready"; return listener(); }
    if (data.failed) return fail(data.failed);
    const job = waiting.get(data.id);
    if (!job) return;
    waiting.delete(data.id);
    if (data.error) return job.reject(new Error(data.error));
    cache.set(job.key, data.run);
    if (cache.size > 60) cache.delete(cache.keys().next().value);
    job.resolve(data.run);
  };
}

export function run(config) {
  const key = keyOf(config);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (state === "preview") return Promise.reject(new Error("This preview plays ready-made scenarios only."));
  if (state === "failed") return Promise.reject(new Error("The model could not start in this browser. Ready-made scenarios still work."));
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { key, resolve, reject });
    worker.postMessage({ id, config });
  });
}
