(() => {
  const root = document.documentElement;
  root.classList.add("js");
  try {
    if (localStorage.getItem("bai-theme") === "dark") root.dataset.theme = "dark";
  } catch {}
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector("#theme");
    function label() {
      button.title = root.dataset.theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
      button.setAttribute("aria-label", button.title);
    }
    label();
    button.onclick = () => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("bai-theme", root.dataset.theme); } catch {}
      label();
    };
  });
})();
