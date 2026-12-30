import { createAdapter } from "./bai.js";
import { liveClient } from "./learning.js";

const $ = selector => document.querySelector(selector);
const topics = $("#topics");
const page = createAdapter(topics);
const client = liveClient();
const dialog = $("#prefs");
const reader = $("#reader");
const learningIntro = $("#explanation").textContent;
const headings = new Map([...topics.querySelectorAll("article")].map(el =>
  [el.dataset.section, el.querySelector(".name").textContent]));
let state;
let busy = false;
let queue = Promise.resolve();
let applyTimer;
let firstLayout = true;

// Serialize writes so a slow response can never undo a later opt-out.
function enqueue(task) {
  queue = queue.then(task).catch(() => {
    $("#detail").textContent = "Browse normally and reopen settings to reconnect.";
    $("#problem").textContent = "Could not reach the server. Please try again.";
  });
  return queue;
}

function render(next) {
  state = next;
  const { enabled, actions, minimum, layout_order, community_ready } = state;
  $("#preferences span").textContent = enabled ? "My layout" : "Personalize";
  $("#privacy").textContent = enabled ? "Learning on" : "Learning off";
  $("#privacy").classList.toggle("on", enabled);
  const left = minimum - actions;
  $("#detail").textContent = !enabled ? "BAI learns which topics you return to and moves them up the page."
    : left > 0 ? "Open " + left + (actions ? " more" : "") + (left === 1 ? " topic" : " topics") + " to personalize the order."
    : "Your guide puts “" + headings.get(layout_order[0]) + "” first based on your reading.";
  $("#profile").textContent = enabled
    ? "Learning is on. " + actions + (actions === 1 ? " topic opening saved." : " topic openings saved.")
    : "Learning is off for this browser.";
  $("#explanation").textContent = !enabled ? learningIntro
    : left > 0 ? $("#detail").textContent
    : "“" + headings.get(layout_order[0]) + "” is first. Topics you opened recently carry more weight. The guide updates when you close the reader.";
  $("#shared").textContent = community_ready
    ? "The starting order for new readers reflects shared preferences from browsers with learning enabled."
    : "The starting order for new readers changes once three browsers with learning enabled have each opened three topics.";
  $("#consent").textContent = enabled ? "Forget me" : "Enable learning";
  $("#consent").classList.toggle("forget", enabled);
  $("#cancel").textContent = enabled ? "Done" : "Keep learning off";
  $("#problem").textContent = "";
  applyWhenSafe();
}

function applyWhenSafe() {
  clearTimeout(applyTimer);
  if (!state) return;
  const open = reader.open;
  const changed = state.layout_order.some((id, i) => topics.children[i]?.dataset.section !== id);
  if (changed && open) {
    $("#order").textContent = "New order on close";
    return;
  }
  applyTimer = setTimeout(() => {
    if (reader.open && changed) return;
    page.display(state.layout_order, { animate: !firstLayout });
    firstLayout = false;
    $("#order").textContent = {personal:"Personal order", community:"Community order",
      original:"Original order"}[state.source];
  }, changed && !firstLayout ? 250 : 0);
}

function refresh() {
  return enqueue(async () => render(await client.read()));
}
function settings() {
  dialog.showModal();
  $("#consent").disabled = true;
  refresh().then(() => { $("#consent").disabled = !state || busy || Boolean($("#problem").textContent); });
}
for (const id of ["settings", "preferences", "privacy", "ordering"]) $("#" + id).onclick = settings;
$("#close").onclick = $("#cancel").onclick = () => dialog.close();

$("#consent").onclick = event => {
  if (!event.isTrusted || !state || busy) return;
  busy = true;
  const forget = state.enabled;
  $("#consent").disabled = true;
  enqueue(async () => {
    if (forget) {
      render(await client.forget());
    } else {
      await client.enable();
      const current = await client.read();
      if (!current.enabled) {
        $("#problem").textContent = "Cookies are blocked. Learning remains off.";
        return;
      }
      render(current);
    }
    dialog.close();
  }).finally(() => {
    busy = false;
    $("#consent").disabled = false;
  });
};

function saveInterest(section) {
  if (!state?.enabled || busy) return;
  enqueue(async () => {
    if (!state?.enabled) return;
    try {
      render(await client.record(section));
    } catch {
      const current = await client.read();
      render(current);
      if (current.enabled) $("#detail").textContent = "This action could not be confirmed.";
    }
  });
}

let currentTopic;
function rows() {
  return [...topics.querySelectorAll("article")];
}
function openTopic(topic, event) {
  currentTopic = topic;
  const items = rows();
  const index = items.indexOf(topic);
  $("#chapter").textContent = headings.get(topic.dataset.section);
  $("#illustration").replaceChildren(topic.querySelector("svg").cloneNode(true));
  $("#content").replaceChildren(...Array.from(topic.querySelector(".body").children,
    element => element.cloneNode(true)));
  $("#position").textContent = (index + 1) + " / " + items.length;
  $("#previous").disabled = index === 0;
  $("#next").disabled = index === items.length - 1;
  if (!reader.open) reader.showModal();
  $(".reader-content").scrollTop = 0;
  if (event.isTrusted) saveInterest(topic.dataset.section);
}
for (const topic of rows()) {
  topic.querySelector("button").onclick = event => openTopic(topic, event);
}
for (const [id, step] of [["previous", -1], ["next", 1]]) {
  $("#" + id).onclick = event => {
    const items = rows();
    const target = items[items.indexOf(currentTopic) + step];
    if (target) openTopic(target, event);
  };
}
$("#dismiss").onclick = () => reader.close();
reader.addEventListener("close", applyWhenSafe);
$("#content").addEventListener("click", event => {
  if (event.target.closest("[data-settings]")) settings();
});
for (const modal of [reader, dialog]) {
  modal.addEventListener("click", event => {
    if (event.target !== modal) return;
    const bounds = modal.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) modal.close();
  });
}
window.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !dialog.open) refresh();
});
refresh();
