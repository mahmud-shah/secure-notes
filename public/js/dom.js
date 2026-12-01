// Every piece of user content goes in as a text node, never as HTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key.startsWith("aria-")) node.setAttribute(key, value);
    else node[key] = value;
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(
      child instanceof Node ? child : document.createTextNode(String(child)),
    );
  }
  return node;
}

const region = () => document.getElementById("status");
let hideTimer;

function showToast(content, { error = false } = {}) {
  clearTimeout(hideTimer);
  const box = region();
  box.setAttribute("role", error ? "alert" : "status");
  box.replaceChildren(
    el(
      "div",
      { className: error ? "toast error" : "toast" },
      el("div", { className: "toast-body" }, content),
      el("button", { type: "button", onclick: () => clearStatus() }, "Dismiss"),
    ),
  );
  reveal(box);
  if (!error) hideTimer = setTimeout(() => clearStatus(), 4000);
}

// The region is a popover so it renders in the top layer. Re-opening it puts
// it above any modal dialog, so an error from a dialog form isn't hidden
// behind the dialog's backdrop.
function reveal(box) {
  box.hidden = false;
  if (!box.showPopover) return;
  if (box.matches(":popover-open")) box.hidePopover();
  box.showPopover();
}

function conceal(box) {
  if (box.hidePopover && box.matches(":popover-open")) box.hidePopover();
  box.hidden = true;
}

export function showError(error) {
  const details = error.details?.length
    ? el(
        "ul",
        {},
        error.details.map((d) => el("li", {}, d.message)),
      )
    : null;
  showToast([error.message, details], { error: true });
}

export function showMessage(message) {
  showToast(message);
}

// Navigating clears errors from the previous screen but lets a fresh
// confirmation like "Post published" stay visible.
export function clearStatus({ keepMessages = false } = {}) {
  const box = region();
  if (keepMessages && box.querySelector(".toast:not(.error)")) return;
  conceal(box);
  box.replaceChildren();
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function timeAgo(value) {
  const seconds = (new Date(value) - Date.now()) / 1000;
  const steps = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
  ];
  let amount = seconds;
  for (const [size, unit] of steps) {
    if (Math.abs(amount) < size) {
      return unit === "second"
        ? "just now"
        : relative.format(Math.round(amount), unit);
    }
    amount /= size;
  }
  return formatDate(value);
}

export function initials(name = "") {
  const parts = name.trim().split(/\s+/);
  const letters = parts.length > 1 ? parts[0][0] + parts.at(-1)[0] : name[0];
  return (letters || "?").toUpperCase();
}

export function countLabel(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

// Errors from api() are already on screen, so handlers only need to stop.
export function safely(handler) {
  return async (event) => {
    try {
      await handler(event);
    } catch (error) {
      if (error.name !== "ApiError") {
        showError({ message: "Something went wrong. Try again." });
        console.error(error);
      }
    }
  };
}

export function renderPager(
  container,
  { page, totalPages, hasNextPage },
  goTo,
) {
  const hasNext = hasNextPage ?? page < totalPages;
  if (page === 1 && !hasNext) {
    container.replaceChildren();
    return;
  }
  const label = totalPages ? `Page ${page} of ${totalPages}` : `Page ${page}`;
  container.replaceChildren(
    el(
      "button",
      {
        type: "button",
        className: "small",
        disabled: page <= 1,
        onclick: () => goTo(page - 1),
      },
      "Previous",
    ),
    el("span", { className: "muted" }, label),
    el(
      "button",
      {
        type: "button",
        className: "small",
        disabled: !hasNext,
        onclick: () => goTo(page + 1),
      },
      "Next",
    ),
  );
}

export function emptyState(title, text) {
  return el("div", { className: "empty-state" }, el("strong", {}, title), text);
}

// Resolves true when the person confirms, false when they cancel or press Esc.
export function confirmAction({ title, text, confirmLabel }) {
  const dialog = document.getElementById("confirm-dialog");
  document.getElementById("confirm-title").textContent = title;
  document.getElementById("confirm-text").textContent = text;
  document.getElementById("confirm-ok").textContent = confirmLabel;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => resolve(dialog.returnValue === "confirm"),
      { once: true },
    );
  });
}

// Plays the "crumple" exit on an element and resolves when it has finished.
// The timeout covers browsers that skip the animation entirely.
export function leave(node) {
  if (!node) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, 400);
    node.addEventListener("animationend", done, { once: true });
    node.classList.add("is-leaving");
  });
}

// Restarts a CSS animation class on an element that may already have it.
export function replay(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}
