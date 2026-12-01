// Loaded as a plain blocking script in <head> so the saved day/night choice is
// applied before the first paint and the page doesn't flash the wrong theme.
try {
  const saved = localStorage.getItem("notes.theme");
  if (saved === "light" || saved === "dark") {
    document.documentElement.dataset.theme = saved;
  }
} catch {
  // Storage can be blocked; the system setting still applies through CSS.
}
