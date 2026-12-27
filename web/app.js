const $ = (id) => document.getElementById(id);

const MODELS = {
  historical: { label: "Historical", color: "#ffe08a", note: "quantile of the window" },
  normal: { label: "Normal", color: "#7db4ff", note: "mean and volatility of the window" },
  ewma: { label: "EWMA", color: "#5eead4", note: "volatility that follows recent days" },
};
const NAMES = { SPY: "US stocks", TLT: "US long-term bonds", GLD: "Gold" };
const DEFAULT = [50, 35, 15];
const MISS = "#ff8d72";
const PAD = { left: 46, right: 8, top: 10, bottom: 24 };

const percent = (value, digits = 2) => `${(value * 100).toFixed(digits)}%`;

const local = new URLSearchParams(window.location.search).has("local");
let worker = null;
let requestId = 0;
let busy = false;
let queued = false;

let dates = [];
let result = null;
let model = "historical";
let year = "All";
let hover = null;

async function json(name) {
  const response = await fetch(name);
  if (!response.ok) throw new Error(`could not load ${name}`);
  return response.json();
}

function shares() {
  const parts = [...document.querySelectorAll("#weights input")].map((input) => Number(input.value));
  const total = parts.reduce((sum, part) => sum + part, 0);
  return total ? parts.map((part) => part / total) : null;
}

function level() {
  return Number(document.querySelector("[name=level]:checked").value);
}

function showControls() {
  const current = shares();
  document.querySelectorAll("#weights output").forEach((output, i) => {
    output.textContent = current ? percent(current[i], 0) : "-";
  });
  $("rarely").textContent = level() === 0.95 ? "at 95%, one day in twenty" : "at 99%, one day in a hundred";
}

function request() {
  showControls();
  const weights = shares();
  if (!weights) {
    $("status").textContent = "Give at least one fund some weight.";
    return;
  }
  if (busy) {
    queued = true;
    return;
  }
  if (!worker) {
    $("status").textContent = "Loading Python for the first change, about 25 MB";
    worker = new Worker(`./worker.js${local ? "?local" : ""}`, { type: "module" });
    worker.onmessage = receive;
    worker.onerror = (event) => fail(event.message || "the worker failed");
  } else {
    $("status").textContent = "Calculating";
  }
  busy = true;
  requestId += 1;
  worker.postMessage({ id: requestId, request: { weights, level: level(), window: Number($("window").value) } });
}

function fail(message) {
  // Start over on the next change, for example after a lost connection.
  worker?.terminate();
  worker = null;
  busy = false;
  queued = false;
  $("status").textContent = `Python could not run: ${message}`;
}

function receive({ data }) {
  if (data.error) {
    fail(data.error);
    return;
  }
  busy = false;
  if (queued) {
    queued = false;
    request();
    return;
  }
  $("status").textContent = "";
  result = data.result;
  show();
}

// Positions inside the result of the days in the chosen year.
function visible() {
  const all = result.returns.map((_, i) => i);
  return year === "All" ? all : all.filter((i) => dates[result.first + i].startsWith(year));
}

const missed = (name, i) => -result.returns[i] > result.models[name].var[i];

function prepare(canvas) {
  const ratio = window.devicePixelRatio || 1;
  const { clientWidth: width, clientHeight: height } = canvas;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  return { context, width, height };
}

function drawChart() {
  const { context: c, width, height } = prepare($("chart"));
  const days = visible();
  if (!days.length) return;
  const { var: limits } = result.models[model];
  const high = Math.max(...days.map((i) => result.returns[i]), 0.005) * 1.05;
  const low = Math.min(...days.map((i) => Math.min(result.returns[i], -limits[i]))) * 1.05;
  const step = (width - PAD.left - PAD.right) / days.length;
  const x = (k) => PAD.left + (k + 0.5) * step;
  const y = (value) => PAD.top + ((high - value) / (high - low)) * (height - PAD.top - PAD.bottom);

  c.font = '12px "Cascadia Mono", Consolas, monospace';
  c.textBaseline = "middle";
  const gap = [0.005, 0.01, 0.02, 0.05].find((size) => (high - low) / size < 9) ?? 0.1;
  for (let tick = Math.ceil(low / gap); tick * gap <= high; tick += 1) {
    const at = y(tick * gap);
    c.fillStyle = tick === 0 ? "#51657a" : "#1a2531";
    c.fillRect(PAD.left, at, width - PAD.left - PAD.right, 1);
    c.fillStyle = "#9aabbc";
    c.textAlign = "right";
    c.fillText(`${(tick * gap * 100).toFixed(gap < 0.01 ? 1 : 0)}%`, PAD.left - 7, at);
  }

  const bar = Math.max(step * 0.75, 0.7);
  c.fillStyle = "#4b6078";
  days.forEach((i, k) => {
    if (!missed(model, i)) c.fillRect(x(k) - bar / 2, Math.min(y(0), y(result.returns[i])), bar, Math.abs(y(result.returns[i]) - y(0)));
  });
  c.fillStyle = MISS;
  const wide = Math.max(bar, 1.6);
  days.forEach((i, k) => {
    if (missed(model, i)) c.fillRect(x(k) - wide / 2, y(0), wide, y(result.returns[i]) - y(0));
  });

  c.strokeStyle = MODELS[model].color;
  c.lineWidth = 1.7;
  c.lineJoin = "round";
  c.beginPath();
  days.forEach((i, k) => c.lineTo(x(k), y(-limits[i])));
  c.stroke();

  // Labels where the year changes, or the month inside one year.
  c.fillStyle = "#9aabbc";
  c.textAlign = "left";
  const starts = [];
  days.forEach((i, k) => {
    const date = dates[result.first + i];
    const period = year === "All" ? date.slice(0, 4) : date.slice(0, 7);
    if (period !== starts.at(-1)?.period) starts.push({ period, date, at: x(k) });
  });
  // The first period can be too short for its own label.
  if (starts.length > 1 && starts[1].at - starts[0].at < 40) starts.shift();
  let free = 0;
  for (const { period, date, at } of starts) {
    if (at < free || at > width - 34) continue;
    const label = year === "All" ? period : new Date(`${date}T00:00Z`).toLocaleString("en", { month: "short", timeZone: "UTC" });
    c.fillText(label, at, height - 9);
    free = at + 46;
  }

  if (hover !== null && hover < days.length) {
    c.fillStyle = "rgba(255, 255, 255, 0.55)";
    c.fillRect(x(hover) - 0.5, PAD.top, 1, height - PAD.top - PAD.bottom);
  }
}

function drawStrip(canvas, name) {
  const { context: c, width, height } = prepare(canvas);
  const step = width / result.returns.length;
  if (year !== "All") {
    const days = visible();
    if (days.length) {
      c.fillStyle = "rgba(255, 255, 255, 0.09)";
      c.fillRect(days[0] * step, 0, days.length * step, height);
    }
  }
  c.fillStyle = MISS;
  result.returns.forEach((_, i) => {
    if (missed(name, i)) c.fillRect(i * step, 3, Math.max(step, 1.3), height - 6);
  });
}

function showReadout() {
  const days = visible();
  const { label } = MODELS[model];
  if (hover !== null && hover < days.length) {
    const i = days[hover];
    const value = result.returns[i];
    const limit = result.models[model].var[i];
    const move = value < 0 ? `lost ${percent(-value)}` : `gained ${percent(value)}`;
    $("readout").textContent = `${dates[result.first + i]}: ${move}, VaR ${percent(limit)}${missed(model, i) ? ". Miss" : ""}`;
    return;
  }
  const count = days.filter((i) => missed(model, i)).length;
  const expected = (days.length * result.expected) / result.days;
  const period = year === "All" ? "" : ` in ${year}`;
  $("readout").textContent = days.length
    ? `${label}: ${count} misses${period}, ${expected.toFixed(1)} expected in ${days.length.toLocaleString("en")} days`
    : `No forecasts${period}`;
}

function tests({ misses, kupiec, independence }) {
  const p = (value) => (value === null ? "" : value < 0.0001 ? "p < 0.0001" : `p = ${value.toFixed(4)}`);
  const amount = kupiec >= 0.05 ? "about right" : misses > result.expected ? "too many" : "too few";
  const spread = independence === null ? "not enough misses" : independence >= 0.05 ? "no pattern found" : "not independent";
  return [
    { name: "How many", verdict: amount, p: p(kupiec), good: kupiec >= 0.05 },
    { name: "One after another", verdict: spread, p: p(independence), good: independence === null || independence >= 0.05 },
  ];
}

function showModels() {
  $("models").replaceChildren(
    ...Object.entries(MODELS).map(([name, { label, color, note }]) => {
      const values = result.models[name];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "model";
      button.dataset.model = name;
      button.setAttribute("aria-pressed", name === model);
      button.style.setProperty("--color", color);
      button.innerHTML = `
        <span class="model-name"><b></b><small></small></span>
        <span class="count"><b></b><small></small></span>
        <span class="tests"></span>
        <canvas aria-hidden="true"></canvas>`;
      button.querySelector(".model-name b").textContent = label;
      button.querySelector(".model-name small").textContent = note;
      button.querySelector(".count b").textContent = `${values.misses} misses`;
      button.querySelector(".count small").textContent = `${result.expected.toFixed(1)} expected`;
      for (const test of tests(values)) {
        const item = document.createElement("span");
        item.className = test.good ? "test" : "test bad";
        const title = document.createElement("small");
        title.textContent = test.name;
        const verdict = document.createElement("b");
        verdict.textContent = test.verdict;
        const value = document.createElement("small");
        value.textContent = test.p;
        item.append(title, " ", verdict, " ", value);
        button.querySelector(".tests").append(item);
      }
      return button;
    }),
  );
  drawStrips();
}

function drawStrips() {
  document.querySelectorAll(".model").forEach((button) => drawStrip(button.querySelector("canvas"), button.dataset.model));
}

function showYears() {
  const years = ["All", ...new Set(result.returns.map((_, i) => dates[result.first + i].slice(0, 4)))];
  if (!years.includes(year)) year = "All";
  $("years").replaceChildren(
    ...years.map((name) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      button.setAttribute("aria-pressed", name === year);
      return button;
    }),
  );
}

function showChart() {
  drawChart();
  showReadout();
  const { misses } = result.models[model];
  $("chart").setAttribute("aria-label", `Daily returns and the ${MODELS[model].label} VaR. ${misses} misses in ${result.days} days. Use the left and right arrow keys to read each day`);
}

function show() {
  hover = null;
  showYears();
  showModels();
  showChart();
}

function buildWeights(tickers) {
  tickers.forEach((ticker, i) => {
    const label = document.createElement("label");
    const name = document.createElement("span");
    name.innerHTML = "<b></b> <small></small>";
    name.querySelector("b").textContent = ticker;
    name.querySelector("small").textContent = NAMES[ticker];
    const input = Object.assign(document.createElement("input"), { type: "range", min: 0, max: 100, value: DEFAULT[i] });
    input.setAttribute("aria-label", `Weight of ${ticker}, ${NAMES[ticker]}`);
    input.addEventListener("input", showControls);
    input.addEventListener("change", request);
    label.append(name, document.createElement("output"), input);
    $("weights").append(label);
  });
}

function move(position) {
  const days = visible();
  hover = position === null ? null : Math.min(days.length - 1, Math.max(0, position));
  drawChart();
  showReadout();
}

async function start() {
  const [data, first] = await Promise.all([json("./returns.json"), json("./first.json")]);
  dates = data.dates;
  result = first;
  buildWeights(data.tickers);
  showControls();
  show();

  document.querySelectorAll("[name=level], #window").forEach((input) => input.addEventListener("change", request));
  $("reset").addEventListener("click", () => {
    document.querySelectorAll("#weights input").forEach((input, i) => { input.value = DEFAULT[i]; });
    document.querySelector("[name=level][value='0.95']").checked = true;
    $("window").value = "500";
    showControls();
    // The first result is already here, so Python is not needed.
    queued = busy;
    if (!busy) {
      result = first;
      $("status").textContent = "";
      show();
    }
  });
  $("years").addEventListener("click", ({ target }) => {
    if (target.tagName !== "BUTTON") return;
    year = target.textContent;
    hover = null;
    for (const button of $("years").children) button.setAttribute("aria-pressed", button === target);
    drawStrips();
    showChart();
  });
  $("models").addEventListener("click", ({ target }) => {
    const button = target.closest(".model");
    if (!button) return;
    model = button.dataset.model;
    for (const other of $("models").children) other.setAttribute("aria-pressed", other === button);
    showChart();
  });
  $("chart").addEventListener("pointermove", (event) => {
    const width = $("chart").clientWidth - PAD.left - PAD.right;
    move(Math.floor(((event.offsetX - PAD.left) / width) * visible().length));
  });
  $("chart").addEventListener("pointerleave", () => move(null));
  $("chart").addEventListener("blur", () => move(null));
  $("chart").addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    move((hover ?? (step > 0 ? -1 : visible().length)) + step);
  });
  new ResizeObserver(() => {
    drawChart();
    drawStrips();
  }).observe($("chart"));
}

start().catch((error) => { $("status").textContent = String(error?.message || error); });
