import { api } from "../api.js";
import {
  countLabel,
  el,
  emptyState,
  formatDate,
  renderPager,
  safely,
} from "../dom.js";

export function initAllNotes() {
  const filter = document.getElementById("owner-filter");

  filter.addEventListener("submit", (event) => {
    event.preventDefault();
    const owner = filter.elements.owner.value.trim();
    location.hash = owner ? `#/admin/notes?owner=${owner}` : "#/admin/notes";
  });

  document.getElementById("owner-clear").addEventListener("click", () => {
    location.hash = "#/admin/notes";
  });
}

export async function showAllNotes(params = {}) {
  document.getElementById("owner-id").value = params.owner || "";
  await loadPage(params.owner, 1);
}

async function loadPage(owner, page) {
  const { data, meta } = await api("/admin/notes", {
    query: { owner, page, limit: 10 },
  });

  // When filtering, the owner's name comes back with each note.
  const ownerName = owner && data[0]?.owner?.name;
  document.getElementById("owner-chip").hidden = !owner;
  document.getElementById("owner-filter").hidden = Boolean(owner);
  document.getElementById("owner-chip-text").textContent = ownerName
    ? `Notes by ${ownerName}`
    : "Notes by one person";

  document.getElementById("all-note-count").textContent = countLabel(
    meta.total,
    "note",
    "notes",
  );

  const rows = document.getElementById("all-note-rows");
  if (!data.length) {
    rows.replaceChildren(
      el(
        "tr",
        {},
        el(
          "td",
          { colSpan: 3 },
          emptyState(
            "No notes",
            "Nobody matching this filter has written one.",
          ),
        ),
      ),
    );
  } else {
    rows.replaceChildren(...data.map(noteRow));
  }

  renderPager(
    document.querySelector("#view-admin-notes .pager"),
    meta,
    safely((next) => loadPage(owner, next)),
  );
}

function noteRow(note) {
  return el(
    "tr",
    {},
    el(
      "td",
      { className: "note-cell" },
      el("div", { className: "note-cell-title" }, note.title),
      note.content && el("div", { className: "note-cell-text" }, note.content),
    ),
    el(
      "td",
      { dataset: { label: "Owner" } },
      note.owner
        ? el(
            "button",
            {
              type: "button",
              className: "link",
              title: `Show only ${note.owner.name}'s notes`,
              onclick: () =>
                (location.hash = `#/admin/notes?owner=${note.owner._id}`),
            },
            note.owner.name,
          )
        : el("span", { className: "muted" }, "Deleted user"),
    ),
    el("td", { dataset: { label: "Created" } }, formatDate(note.createdAt)),
  );
}
