import { createAdapter } from "./bai.js";

const $ = selector => document.querySelector(selector);
const adapter = createAdapter($("#site"));
const run = $("#run"), reset = $("#reset"), status = $("#status");
const names = new Map([...adapter.byId].filter(([id]) => id !== "footer")
  .map(([id, section]) => [id, section.ariaLabel]));
const bars = new Map();
const delay = ms => new Promise(done => setTimeout(done, ms));
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let config, request, result, running = false, original = false;
let history = [];

for (const [id, name] of names) {
  const row = document.createElement("div");
  row.className = "score";
  row.innerHTML = '<span></span><span class="track"><i></i></span><output></output>';
  row.firstChild.textContent = name;
  $("#scores").append(row);
  bars.set(id, row);
}

// A decorative waveform for the sample site, drawn locally at any resolution.
for (let i = 0; i < 76; i++) {
  const t = i / 75;
  const curve = document.createElementNS("http://www.w3.org/2000/svg", "path");
  curve.setAttribute("d", `M 0 ${130+20*t} C 82 ${179-37*t}, 96 ${-104+266*t}, 207 ${105+60*t}
    S 326 ${280-405*t}, 445 ${31+67*t}`);
  curve.setAttribute("stroke-width", ".95");
  $("#wave g").append(curve);
}

function message(text, error = false) {
  status.classList.toggle("error", error);
  status.textContent = text;
}
function compare(showOriginal) {
  original = showOriginal;
  $("#original").setAttribute("aria-pressed", String(original));
  $("#adaptive").setAttribute("aria-pressed", String(!original));
  adapter.display(original || running ? adapter.initial : result?.layout_order);
}
// Distribute leftover percentage points to the largest fractional remainders.
function percentages(interest) {
  if (!interest) return {};
  const ids = Object.keys(interest);
  const rounded = Object.fromEntries(ids.map(id => [id, Math.floor(interest[id] * 100)]));
  const left = 100 - Object.values(rounded).reduce((sum, n) => sum + n, 0);
  const fraction = id => interest[id] * 100 - rounded[id];
  ids.sort((a, b) => fraction(b) - fraction(a));
  for (const id of ids.slice(0, left)) rounded[id]++;
  return rounded;
}
function render() {
  const count = history.length;
  const scores = percentages(result?.interest);
  $("#count").textContent = count + (count === 1 ? " click" : " clicks");
  for (const [id, row] of bars) {
    const width = scores[id] || 0;
    row.querySelector("i").style.width = width + "%";
    row.lastChild.textContent = width + "%";
  }
  if (!count) message("Scores appear after the first click.");
  else if (running) message("Visiting " + names.get(history.at(-1)) + "…");
  else message("Most interest in " + names.get(result.layout_order[0]) + ".");
}
function setRunning(value) {
  running = value;
  run.classList.toggle("running", value);
  run.querySelector("span").textContent = value ? "Stop simulation" : "Run simulation";
  $("#profiles").disabled = value;
  $("#original").disabled = $("#adaptive").disabled = value;
  $("#site").inert = value;
}
function clearVisit() {
  request?.abort();
  history = [];
  result = null;
  setRunning(false);
  compare(false);
  render();
  $(".hit")?.classList.remove("hit");
}
function highlight(id) {
  $(".hit")?.classList.remove("hit");
  const section = adapter.byId.get(id);
  section.classList.add("hit");
  if (reduced.matches) return;
  const pulse = document.createElement("i");
  pulse.className = "pulse";
  section.append(pulse);
  pulse.animate([{ transform: "scale(.4)", opacity: 1 }, { transform: "scale(2)", opacity: 0 }],
    { duration: 420, easing: "ease-out" }).finished.finally(() => pulse.remove());
}

// A newer click replaces an in-flight request with the full, updated history.
async function visit(id, signal) {
  history.push(id);
  history = history.slice(-config.limit);
  highlight(id);
  const value = await adapter.score(history, signal);
  signal.throwIfAborted();
  result = value;
  render();
}
function failed(signal) {
  if (signal.aborted) return;
  clearVisit();
  message("The local server did not respond. Try again.", true);
}
adapter.listen(async id => {
  if (!config || running) return;
  request?.abort();
  request = new AbortController();
  const { signal } = request;
  try {
    await visit(id, signal);
    await delay(220);
    if (signal.aborted) return;
    $(".hit")?.classList.remove("hit");
    compare(original);
  } catch { failed(signal); }
});

run.onclick = async () => {
  if (!config) return load();
  if (running) return clearVisit();
  clearVisit();
  setRunning(true);
  const profile = $("input:checked").value;
  request = new AbortController();
  const { signal } = request;
  try {
    await delay(reduced.matches ? 0 : 380);
    for (const id of config.profiles[profile]) {
      signal.throwIfAborted();
      await visit(id, signal);
      await delay(reduced.matches ? 110 : 430);
    }
    signal.throwIfAborted();
    $(".hit")?.classList.remove("hit");
    setRunning(false);
    compare(false);
    render();
  } catch { failed(signal); }
};
reset.onclick = () => {
  $("input").checked = true;
  clearVisit();
};
$("#original").onclick = () => compare(true);
$("#adaptive").onclick = () => compare(false);
$("#help").onclick = () => $("dialog").showModal();

async function load() {
  run.disabled = true;
  try {
    const response = await fetch("/api/layout");
    if (!response.ok) throw Error();
    config = await response.json();
    reset.disabled = false;
    clearVisit();
  } catch {
    message("Unable to load the local model.", true);
    run.querySelector("span").textContent = "Retry";
  } finally { run.disabled = false; }
}
load();
