// Runs the Python model in a background thread. Messages in: {id, config}.
// Messages out: {ready} | {id, run} | {id, error} | {failed}.
import { loadPyodide } from "./vendor/pyodide.mjs";

const boot = (async () => {
  const [py, files] = await Promise.all([
    loadPyodide({ indexURL: new URL("./vendor/", import.meta.url).href }),
    fetch(new URL("./model.json", import.meta.url)).then(r => r.json()),
  ]);
  for (const [path, text] of Object.entries(files)) {
    const full = "/model/" + path;
    py.FS.mkdirTree(full.slice(0, full.lastIndexOf("/")));
    py.FS.writeFile(full, text);
  }
  py.runPython(`
import sys, json
sys.path.insert(0, "/model/src")
from knee_as_software.export import run
def run_json(text):
    return json.dumps(run(json.loads(text)))
`);
  return py.globals.get("run_json");
})();

boot.then(() => postMessage({ ready: true }), e => postMessage({ failed: String(e?.message ?? e) }));

onmessage = async ({ data: { id, config } }) => {
  try {
    const run = await boot;
    postMessage({ id, run: JSON.parse(run(JSON.stringify(config))) });
  } catch (e) {
    postMessage({ id, error: String(e.message || e).trim().split("\n").pop() });
  }
};
