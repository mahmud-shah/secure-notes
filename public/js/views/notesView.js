import { api } from "../api.js";
import {
  confirmAction,
  countLabel,
  el,
  emptyState,
  leave,
  renderPager,
  replay,
  safely,
  showMessage,
  timeAgo,
} from "../dom.js";
import { icon } from "../icons.js";

const layout = () => document.getElementById("notes-layout");
const editor = () => document.getElementById("note-editor");

let currentPage = 1;
let notes = [];
let selectedId = null;

export function initNotes() {
  const form = editor();

  form.addEventListener(
    "submit",
    safely(async (event) => {
      event.preventDefault();
      await save();
    }),
  );

  // Ctrl+S / Cmd+S saves instead of opening the browser's "save page" dialog.
  // It listens on the window so it works even when focus is in the note list.
  window.addEventListener(
    "keydown",
    safely(async (event) => {
      const onNotes = !document.getElementById("view-notes").hidden;
      if (!onNotes || !(event.ctrlKey || event.metaKey) || event.key !== "s") {
        return;
      }
      event.preventDefault();
      if (form.reportValidity()) await save();
    }),
  );

  document.getElementById("new-note").addEventListener("click", () => {
    openDraft();
    form.elements.title.focus();
  });

  form.querySelector("[data-back]").addEventListener("click", () => {
    layout().classList.remove("is-editing");
    document.getElementById("new-note").focus();
  });

  form.querySelector("[data-delete]").addEventListener(
    "click",
    safely(async () => {
      const note = notes.find((n) => n._id === selectedId);
      const confirmed = await confirmAction({
        title: "Delete this note?",
        text: `"${note?.title || "Untitled"}" will be gone for good.`,
        confirmLabel: "Delete note",
      });
      if (!confirmed) return;
      await api(`/notes/${selectedId}`, { method: "DELETE" });
      await leave(
        document.querySelector(`.note-item[data-id="${selectedId}"]`)
          ?.parentElement,
      );
      showMessage("Note deleted");
      openDraft();
      layout().classList.remove("is-editing");
      await showNotes();
    }),
  );
}

async function save() {
  const form = editor();
  const body = {
    title: form.elements.title.value,
    content: form.elements.content.value,
  };

  const { data } = selectedId
    ? await api(`/notes/${selectedId}`, { method: "PATCH", body })
    : await api("/notes", { method: "POST", body });

  await showNotes(selectedId ? currentPage : 1, data._id);
  setSavedState("Saved", { justSaved: true });
  showMessage("Note saved");
}

function setSavedState(text, { justSaved = false, tick = true } = {}) {
  const state = editor().querySelector("[data-saved]");
  state.replaceChildren(...(tick ? [icon("check")] : []), text);
  if (justSaved) replay(state, "just-saved");
  else state.classList.remove("just-saved");
}

function openDraft() {
  selectedId = null;
  const form = editor();
  form.reset();
  setSavedState("New note", { tick: false });
  form.querySelector("[data-delete]").hidden = true;
  layout().classList.add("is-editing");
  replay(form, "sheet-in");
  markSelected();
}

// `fresh` is false when the same note is only being redrawn after a save,
// so the sheet animation doesn't replay under the person's cursor.
function openNote(note, { fresh = true } = {}) {
  const form = editor();
  const switching = selectedId !== note._id;
  selectedId = note._id;
  form.elements.title.value = note.title;
  form.elements.content.value = note.content;
  setSavedState(`Edited ${timeAgo(note.updatedAt)}`);
  form.querySelector("[data-delete]").hidden = false;
  layout().classList.add("is-editing");
  if (fresh && switching) replay(form, "sheet-in");
  markSelected();
}

function markSelected() {
  for (const item of document.querySelectorAll("#note-list .note-item")) {
    item.setAttribute("aria-current", String(item.dataset.id === selectedId));
  }
}

export async function showNotes(page = currentPage, focusId = selectedId) {
  const { data, meta } = await api("/notes", { query: { page, limit: 10 } });

  // Deleting the last note on a page leaves it empty; step back one.
  if (!data.length && page > 1) return showNotes(page - 1, focusId);
  currentPage = page;
  notes = data;

  document.getElementById("note-count").textContent = meta.total
    ? countLabel(meta.total, "note", "notes")
    : "";

  const list = document.getElementById("note-list");
  list.replaceChildren(
    ...(data.length
      ? data.map((note) => el("li", {}, noteItem(note)))
      : [
          el(
            "li",
            {},
            emptyState(
              "Nothing written yet",
              "Use New note to start your first one.",
            ),
          ),
        ]),
  );
  renderPager(
    document.querySelector("#view-notes .pager"),
    meta,
    safely((next) => showNotes(next)),
  );

  const focused = data.find((n) => n._id === focusId);
  if (focused) {
    const wasEditing = layout().classList.contains("is-editing");
    openNote(focused, { fresh: false });
    if (!wasEditing) layout().classList.remove("is-editing");
  } else if (!selectedId) {
    openDraft();
    layout().classList.remove("is-editing");
  }
}

function noteItem(note) {
  return el(
    "button",
    {
      type: "button",
      className: "note-item",
      dataset: { id: note._id },
      "aria-current": String(note._id === selectedId),
      onclick: () => openNote(note),
    },
    el("span", { className: "note-item-title" }, note.title),
    note.content &&
      el("span", { className: "note-item-excerpt" }, note.content),
    el("span", { className: "note-item-date" }, timeAgo(note.updatedAt)),
  );
}
