import { el } from "./dom.js";
import { icon } from "./icons.js";

const KEY = "notes.theme";
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

function currentTheme() {
  return (
    document.documentElement.dataset.theme ||
    (systemDark.matches ? "dark" : "light")
  );
}

function render() {
  const dark = currentTheme() === "dark";
  for (const button of document.querySelectorAll(".theme-toggle")) {
    button.replaceChildren(
      icon(dark ? "sun" : "moon"),
      el("span", { className: "label" }, dark ? "Day mode" : "Night mode"),
    );
    button.setAttribute(
      "aria-label",
      dark ? "Switch to day mode" : "Switch to night mode",
    );
  }
}

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Without storage the choice still lasts until the page is reloaded.
  }
  render();
}

export function initThemeToggle() {
  for (const button of document.querySelectorAll(".theme-toggle")) {
    button.addEventListener("click", () => {
      const next = currentTheme() === "dark" ? "light" : "dark";
      // Cross-fades the whole page where the browser supports it.
      if (document.startViewTransition) {
        document.startViewTransition(() => apply(next));
      } else {
        apply(next);
      }
    });
  }
  // Follow the system setting live until the person picks a theme here.
  systemDark.addEventListener("change", () => {
    if (!document.documentElement.dataset.theme) render();
  });
  render();
}
