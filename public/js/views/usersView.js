import { api } from "../api.js";
import {
  confirmAction,
  countLabel,
  el,
  formatDate,
  initials,
  leave,
  renderPager,
  safely,
  showMessage,
} from "../dom.js";
import { interestInput } from "../interestInput.js";
import { getUser } from "../session.js";

const dialog = () => document.getElementById("user-dialog");
const form = () => document.getElementById("user-form");
let currentPage = 1;
let interests;

export function initUsers() {
  const userForm = form();
  interests = interestInput(userForm.querySelector("[data-interests]"));

  document
    .getElementById("add-user")
    .addEventListener("click", () => openForm());
  userForm
    .querySelector("[data-close]")
    .addEventListener("click", () => dialog().close());

  userForm.addEventListener(
    "submit",
    safely(async (event) => {
      event.preventDefault();
      const fields = Object.fromEntries(new FormData(userForm));
      const body = {
        name: fields.name,
        email: fields.email,
        role: fields.role,
        interests: interests.get(),
      };
      if (fields.password) body.password = fields.password;

      if (fields.id) {
        await api(`/users/${fields.id}`, { method: "PATCH", body });
        showMessage(`${body.name} updated`);
      } else {
        await api("/users", { method: "POST", body });
        showMessage(`${body.name} added`);
        currentPage = 1;
      }
      dialog().close();
      await showUsers();
    }),
  );
}

function openForm(user) {
  const userForm = form();
  userForm.reset();
  userForm.elements.id.value = user?._id || "";
  userForm.elements.name.value = user?.name || "";
  userForm.elements.email.value = user?.email || "";
  userForm.elements.role.value = user?.role || "user";
  userForm.elements.password.required = !user;
  document.getElementById("user-password-hint").textContent = user
    ? "Leave empty to keep the current password."
    : "At least 8 characters.";
  document.getElementById("user-dialog-title").textContent = user
    ? `Edit ${user.name}`
    : "Add user";
  interests.set(user?.interests || []);
  dialog().showModal();
}

export async function showUsers(page = currentPage) {
  const { data, meta } = await api("/users", { query: { page, limit: 10 } });
  if (!data.length && page > 1) return showUsers(page - 1);
  currentPage = page;

  document.getElementById("user-count").textContent = countLabel(
    meta.total,
    "person",
    "people",
  );
  document.getElementById("user-rows").replaceChildren(...data.map(userRow));
  renderPager(
    document.querySelector("#view-admin-users .pager"),
    meta,
    safely(showUsers),
  );
}

function userRow(user) {
  const isSelf = user._id === getUser()._id;
  let row;
  const remove = safely(async () => {
    const confirmed = await confirmAction({
      title: `Delete ${user.name}?`,
      text: "Their notes and posts are deleted too. This can't be undone.",
      confirmLabel: "Delete user",
    });
    if (!confirmed) return;
    await api(`/users/${user._id}`, { method: "DELETE" });
    await leave(row);
    showMessage(`${user.name} deleted`);
    await showUsers();
  });

  const shown = user.interests.slice(0, 3);
  const extra = user.interests.length - shown.length;

  row = el(
    "tr",
    {},
    el(
      "td",
      { className: "person" },
      el(
        "span",
        { className: "avatar", "aria-hidden": "true" },
        initials(user.name),
      ),
      el(
        "span",
        { className: "person-text" },
        el("span", { className: "person-name" }, user.name, isSelf && " (you)"),
        el("span", { className: "person-email" }, user.email),
      ),
    ),
    el(
      "td",
      { dataset: { label: "Role" } },
      el(
        "span",
        { className: user.role === "admin" ? "role admin" : "role" },
        user.role === "admin" ? "Admin" : "User",
      ),
    ),
    el(
      "td",
      { dataset: { label: "Interests" } },
      user.interests.length
        ? el(
            "ul",
            { className: "tags" },
            shown.map((interest) => el("li", { className: "tag" }, interest)),
            extra > 0 && el("li", { className: "muted" }, `+${extra}`),
          )
        : el("span", { className: "muted" }, "None"),
    ),
    el("td", { dataset: { label: "Joined" } }, formatDate(user.createdAt)),
    el(
      "td",
      { className: "row-actions" },
      el(
        "button",
        {
          type: "button",
          className: "quiet small",
          onclick: () => openForm(user),
        },
        "Edit",
      ),
      el(
        "button",
        {
          type: "button",
          className: "quiet small",
          onclick: () => (location.hash = `#/posts?user=${user._id}`),
        },
        "Posts",
      ),
      el(
        "button",
        {
          type: "button",
          className: "quiet small",
          onclick: () => (location.hash = `#/admin/notes?owner=${user._id}`),
        },
        "Notes",
      ),
      !isSelf &&
        el(
          "button",
          { type: "button", className: "quiet small danger", onclick: remove },
          "Delete",
        ),
    ),
  );
  return row;
}
