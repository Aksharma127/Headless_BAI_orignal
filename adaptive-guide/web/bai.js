// Bind once to a container. Its direct children keep their own content and listeners.
export function createAdapter(container, endpoint = "/api/layout") {
  const blocks = [...container.children].filter(node => node.hasAttribute("data-section"));
  const byId = new Map(blocks.map(node => [node.dataset.section, node]));
  const initial = [...byId.keys()];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (blocks.length !== byId.size) throw Error("Section IDs must be unique");

  function display(order = initial, { animate = true } = {}) {
    const nodes = order.map(id => byId.get(id)).filter(Boolean);
    if (nodes.length !== blocks.length || new Set(nodes).size !== blocks.length)
      throw Error("Layout does not match this page");
    if (nodes.every((node, i) => node === container.children[i])) return;

    const focused = document.activeElement;
    const tops = nodes.map(node => node.getBoundingClientRect().top);
    for (const node of nodes) {
      if (container.moveBefore) container.moveBefore(node, null);
      else container.append(node);
    }
    if (container.contains(focused) && focused !== document.activeElement)
      focused.focus({ preventScroll: true });
    if (reduced.matches || !animate) return;

    const offsets = nodes.map((node, i) => tops[i] - node.getBoundingClientRect().top);
    nodes.forEach((node, i) => {
      if (offsets[i]) node.animate(
        [{ transform: "translateY(" + offsets[i] + "px)" }, { transform: "none" }],
        { duration: 400, easing: "cubic-bezier(.2,.8,.25,1)" }
      );
    });
  }

  async function score(events, signal) {
    const response = await fetch(endpoint, {
      method: "POST", signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events })
    });
    if (!response.ok) throw Error("Scoring failed");
    return response.json();
  }

  // A caller can disable this listener, e.g. while playing a recorded visit.
  function listen(onClick) {
    function detect(event) {
      const block = event.target.closest("[data-section]");
      if (block?.parentElement === container && block.dataset.section !== "footer")
        onClick(block.dataset.section);
    }
    container.addEventListener("click", detect);
    return () => container.removeEventListener("click", detect);
  }
  return { display, score, listen, initial, byId };
}
