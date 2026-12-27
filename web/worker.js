const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";

// With ?local the tests can run without the CDN. Pyodide then comes from this site.
const local = new URL(self.location).searchParams.has("local");
const base = local ? new URL("/pyodide/", self.location).href : PYODIDE;

async function get(name) {
  const response = await fetch(name);
  if (!response.ok) throw new Error(`could not load ${name}`);
  return response;
}

async function start() {
  const { loadPyodide } = await import(`${base}pyodide.mjs`);
  const [pyodide, code, returns] = await Promise.all([
    loadPyodide({ indexURL: base }),
    get("./risk_lab.zip").then((response) => response.arrayBuffer()),
    get("./returns.json").then((response) => response.text()),
  ]);
  await pyodide.loadPackage(["numpy", "scipy"]);
  pyodide.unpackArchive(code, "zip");
  const run = pyodide.pyimport("risk").run;
  return (request) => JSON.parse(run(returns, JSON.stringify(request)));
}

const ready = start();

self.onmessage = async ({ data }) => {
  try {
    const run = await ready;
    self.postMessage({ id: data.id, result: run(data.request) });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error?.message || error) });
  }
};
